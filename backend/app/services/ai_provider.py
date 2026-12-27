from __future__ import annotations

import asyncio
import json
import re
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Protocol

from app.config import Settings

DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"
_MODELS_CACHE_TTL_SECONDS = 300
_NON_CHAT_MODEL_TOKENS = (
    "embedding",
    "imagen",
    "-image",
    "image-",
    "nano-banana",
    "lyria",
    "tts",
    "audio",
    "veo",
    "deep-research",
    "antigravity-preview",
    "omni-",
    "computer-use",
    "robotics",
    "aqa",
)

# Lightweight in-memory cache of live discovered models + per-day request count & 429 status.
# Note: Google Gemini's models.list() API does NOT expose remaining free-tier quota numbers.
_MODELS_CACHE: dict[str, tuple[float, list[dict]]] = {}
_MODEL_USAGE: dict[str, dict[str, dict]] = {}


def _utc_day() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def record_model_outcome(
    model_id: str,
    *,
    ok: bool,
    rate_limited: bool = False,
) -> None:
    day = _utc_day()
    bucket = _MODEL_USAGE.setdefault(day, {})
    entry = bucket.setdefault(model_id, {"requests_used": 0, "rate_limited": False})
    if ok:
        entry["requests_used"] += 1
        entry["rate_limited"] = False
    elif rate_limited:
        entry["rate_limited"] = True


def _model_usage_snapshot(model_id: str) -> dict:
    entry = _MODEL_USAGE.get(_utc_day(), {}).get(model_id, {"requests_used": 0, "rate_limited": False})
    used = int(entry.get("requests_used", 0))
    limited = bool(entry.get("rate_limited", False))
    return {
        "available": not limited,
        "requests_used_today": used,
        "remaining_requests": None,  # Gemini API does not expose remaining quota via API
        "quota_exposed": False,
        "status_label": "Quota hit" if limited else f"{used} used · Limit N/A",
    }


def _is_chat_model(model_id: str, supported_actions: list[str]) -> bool:
    if "generateContent" not in supported_actions:
        return False
    low = model_id.lower()
    return not any(tok in low for tok in _NON_CHAT_MODEL_TOKENS)


def _model_capability_rank(model: dict) -> tuple:
    """Sort discovered models from most capable to least capable using real metadata & version."""
    mid = model["id"].lower()
    version_match = re.search(r"(\d+(?:\.\d+)?)", mid)
    version = float(version_match.group(1)) if version_match else 0.0

    # Family & tier priority (higher = more capable)
    if mid.startswith("gemma"):
        family = 0
        size_match = re.search(r"(\d+)b", mid)
        tier = int(size_match.group(1)) if size_match else 0
    else:
        family = 1
        if "argon" in mid or "carbon" in mid or "neon" in mid or "ultra" in mid:
            tier = 50
        elif "pro" in mid:
            tier = 45
        elif "helium" in mid or "hydrogen" in mid:
            tier = 40
        elif "flash-lite" in mid or "lite" in mid:
            tier = 20
        elif "flash" in mid:
            tier = 30
        else:
            tier = 25

    thinking_bonus = 1 if model.get("thinking") else 0
    ctx = int(model.get("input_token_limit") or 0)
    return (-family, -version, -tier, -thinking_bonus, -ctx, mid)


class AIProviderError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


@dataclass
class ProposedToolCall:
    name: str
    args: dict


@dataclass
class LLMResult:
    content: str
    tool_calls: list[ProposedToolCall] = field(default_factory=list)
    model: str = ""
    provider: str = "Google Gemini"


class LLMProvider(Protocol):
    name: str

    def status_info(self) -> dict: ...

    async def list_models(self, force_refresh: bool = False) -> dict: ...

    async def complete(
        self,
        messages: list[dict],
        tools: list[dict] | None = None,
        temperature: float = 0.3,
    ) -> LLMResult: ...

    async def check_connection(self) -> dict: ...


FENCED_ACTIONS_RE = re.compile(
    r"```(?:json|rise_actions)\s*(\{[\s\S]*?\}|\[[\s\S]*?\])\s*```",
    re.IGNORECASE,
)


def extract_fenced_actions(text: str) -> tuple[str, list[ProposedToolCall]]:
    """Fallback parser if a model emits fenced action proposals inside plain text."""
    calls: list[ProposedToolCall] = []
    match = FENCED_ACTIONS_RE.search(text or "")
    if not match:
        return text, calls
    try:
        parsed = json.loads(match.group(1))
    except json.JSONDecodeError:
        return text, calls

    items = parsed.get("actions", []) if isinstance(parsed, dict) else parsed
    if isinstance(items, list):
        for item in items:
            if isinstance(item, dict) and isinstance(item.get("name"), str):
                args = item.get("args") if isinstance(item.get("args"), dict) else {}
                calls.append(ProposedToolCall(name=item["name"], args=args))
    cleaned = FENCED_ACTIONS_RE.sub("", text).strip()
    return cleaned, calls


def _to_gemini_tool_declarations(tools: list[dict] | None) -> list[dict] | None:
    """Convert tool schemas into official Gemini Interactions API function declarations."""
    if not tools:
        return None
    out: list[dict] = []
    for t in tools:
        if t.get("type") == "function" and "function" in t:
            fn = t["function"]
            out.append(
                {
                    "type": "function",
                    "name": fn["name"],
                    "description": fn.get("description", ""),
                    "parameters": fn.get("parameters", {"type": "object", "properties": {}}),
                }
            )
        elif t.get("type") == "function" and "name" in t:
            out.append(t)
    return out or None


def _build_interaction_payload(messages: list[dict]) -> tuple[str | None, list[dict]]:
    """Split system prompt and format multi-turn history for stateless Interactions API."""
    system_parts: list[str] = []
    steps: list[dict] = []
    for msg in messages:
        role = msg.get("role", "user")
        text = str(msg.get("content") or "")
        if not text:
            continue
        if role == "system":
            system_parts.append(text)
        elif role == "assistant":
            steps.append({"type": "model_output", "content": [{"type": "text", "text": text}]})
        else:
            steps.append({"type": "user_input", "content": [{"type": "text", "text": text}]})
    return ("\n\n".join(system_parts) or None), steps


class GeminiProvider:
    """Official Google Gemini API provider using the google-genai Interactions API."""

    name = "Google Gemini"

    def __init__(self, settings: Settings) -> None:
        self.api_key = settings.gemini_api_key.strip()
        self.model = (settings.gemini_model or DEFAULT_GEMINI_MODEL).strip()
        self.timeout_ms = max(5000, int(float(settings.gemini_timeout_seconds) * 1000))

    @property
    def is_configured(self) -> bool:
        return bool(self.api_key and self.model)

    def status_info(self) -> dict:
        missing: list[str] = []
        if not self.api_key:
            missing.append("GEMINI_API_KEY")
        if not self.model:
            missing.append("GEMINI_MODEL")

        cached_ids = [m["id"] for m in _MODELS_CACHE.get(self.api_key[-8:] if self.api_key else "", (0, []))[1][:5]]

        if missing:
            return {
                "configured": False,
                "provider": self.name,
                "model": self.model or None,
                "key_set": bool(self.api_key),
                "missing_env": missing,
                "recommended_models": cached_ids or [self.model or DEFAULT_GEMINI_MODEL],
                "message": "Set GEMINI_API_KEY on the backend to connect MAX AI.",
            }

        return {
            "configured": True,
            "provider": self.name,
            "model": self.model,
            "key_set": True,
            "missing_env": [],
            "recommended_models": cached_ids or [self.model],
            "message": f"Connected to {self.name} ({self.model}).",
        }

    def _fetch_models_sync(self) -> list[dict]:
        from google import genai
        from google.genai import types

        client = genai.Client(
            api_key=self.api_key,
            http_options=types.HttpOptions(
                timeout=min(self.timeout_ms, 15000),
                retry_options=types.HttpRetryOptions(attempts=1),
            ),
        )
        discovered: list[dict] = []
        seen: set[str] = set()
        for m in client.models.list():
            raw_name = str(getattr(m, "name", "") or "")
            mid = raw_name.removeprefix("models/").strip()
            if not mid or mid in seen:
                continue
            actions = list(getattr(m, "supported_actions", None) or [])
            if not _is_chat_model(mid, actions):
                continue
            seen.add(mid)
            discovered.append(
                {
                    "id": mid,
                    "name": str(getattr(m, "display_name", None) or mid).strip(),
                    "input_token_limit": getattr(m, "input_token_limit", None),
                    "output_token_limit": getattr(m, "output_token_limit", None),
                    "thinking": bool(getattr(m, "thinking", False)),
                    "supported_actions": actions,
                }
            )
        discovered.sort(key=_model_capability_rank)
        return discovered

    async def list_models(self, force_refresh: bool = False) -> dict:
        """Dynamically list all chat-capable models exposed by the configured Gemini API key."""
        if not self.api_key:
            return {
                "configured": False,
                "provider": self.name,
                "default_model": self.model or None,
                "quota_exposed": False,
                "quota_note": "Gemini API does not report remaining request quota.",
                "models": [],
            }

        cache_key = self.api_key[-8:]
        now = time.monotonic()
        cached = _MODELS_CACHE.get(cache_key)
        if not force_refresh and cached and (now - cached[0]) < _MODELS_CACHE_TTL_SECONDS:
            base_models = cached[1]
        else:
            try:
                base_models = await asyncio.to_thread(self._fetch_models_sync)
                _MODELS_CACHE[cache_key] = (now, base_models)
            except Exception as exc:
                if cached:
                    base_models = cached[1]
                else:
                    raise AIProviderError(
                        code="models_fetch_failed",
                        message="Could not retrieve available Gemini models right now.",
                        status_code=502,
                    ) from exc

        models_out = []
        for m in base_models:
            usage = _model_usage_snapshot(m["id"])
            models_out.append({**m, **usage})

        return {
            "configured": True,
            "provider": self.name,
            "default_model": self.model,
            "quota_exposed": False,
            "quota_note": "Gemini API doesn't report remaining quota.",
            "models": models_out,
        }

    def _call_sync(self, messages: list[dict], tools: list[dict] | None, temperature: float):
        from google import genai
        from google.genai import types

        client = genai.Client(
            api_key=self.api_key,
            http_options=types.HttpOptions(
                timeout=self.timeout_ms,
                retry_options=types.HttpRetryOptions(attempts=1),
            ),
        )
        system_instruction, history_steps = _build_interaction_payload(messages)
        if not history_steps:
            raise AIProviderError("bad_request", "Cannot send an empty message.", status_code=400)

        kwargs: dict = {
            "model": self.model,
            "input": history_steps,
            "store": False,  # Privacy: keep conversation storage strictly in local SQLite
            "generation_config": {"temperature": temperature},
        }
        if system_instruction:
            kwargs["system_instruction"] = system_instruction
        declarations = _to_gemini_tool_declarations(tools)
        if declarations:
            kwargs["tools"] = declarations

        return client.interactions.create(**kwargs)

    async def complete(
        self,
        messages: list[dict],
        tools: list[dict] | None = None,
        temperature: float = 0.3,
    ) -> LLMResult:
        if not self.is_configured:
            raise AIProviderError(
                code="unconfigured",
                message=self.status_info()["message"],
                status_code=503,
            )

        try:
            interaction = await asyncio.to_thread(self._call_sync, messages, tools, temperature)
        except AIProviderError:
            raise
        except Exception as exc:
            err_str = str(exc)
            low = err_str.lower()
            exc_name = type(exc).__name__.lower()
            status_code = (
                getattr(exc, "code", None)
                or getattr(exc, "status_code", None)
                or getattr(exc, "status", None)
            )

            if (
                status_code in (401, 403)
                or "authentication" in exc_name
                or "permission" in exc_name
                or "api key not valid" in low
                or "permission" in low
                or "unauthorized" in low
            ):
                raise AIProviderError(
                    code="auth_error",
                    message="Google Gemini rejected the API key. Check GEMINI_API_KEY on the backend.",
                    status_code=502,
                ) from exc
            if (
                status_code == 429
                or "ratelimit" in exc_name
                or "resource_exhausted" in low
                or "too_many_requests" in low
                or "quota" in low
                or "rate limit" in low
            ):
                record_model_outcome(self.model, ok=False, rate_limited=True)
                raise AIProviderError(
                    code="rate_limited",
                    message=f"Quota or rate limit reached for '{self.model}'. Try another available model.",
                    status_code=429,
                ) from exc
            if "timeout" in exc_name or "timeout" in low or "timed out" in low or "deadline" in low:
                raise AIProviderError(
                    code="timeout",
                    message="Google Gemini request timed out. Please try again.",
                    status_code=504,
                ) from exc
            if status_code == 404 or "notfound" in exc_name or "not found" in low:
                raise AIProviderError(
                    code="model_not_found",
                    message=f"Model '{self.model}' is unavailable for this API key.",
                    status_code=502,
                ) from exc
            raise AIProviderError(
                code="upstream_error",
                message="Google Gemini could not complete the request right now. Please try again.",
                status_code=502,
            ) from exc

        record_model_outcome(self.model, ok=True)

        text = (getattr(interaction, "output_text", None) or "").strip()
        calls: list[ProposedToolCall] = []
        for step in getattr(interaction, "steps", None) or []:
            step_type = getattr(step, "type", None)
            if step_type == "function_call":
                name = getattr(step, "name", None)
                args = getattr(step, "arguments", None)
                if isinstance(name, str) and name:
                    calls.append(
                        ProposedToolCall(name=name, args=dict(args) if isinstance(args, dict) else {})
                    )

        if not calls and text:
            text, calls = extract_fenced_actions(text)

        return LLMResult(
            content=text,
            tool_calls=calls,
            model=getattr(interaction, "model", None) or self.model,
            provider=self.name,
        )

    async def check_connection(self) -> dict:
        """Send a minimal stateless probe to verify Gemini API connectivity without leaking the key."""
        import time

        if not self.is_configured:
            st = self.status_info()
            return {
                "ok": False,
                "configured": False,
                "connected": False,
                "provider": self.name,
                "model": st["model"],
                "latency_ms": None,
                "error_code": "unconfigured",
                "message": st["message"],
            }

        started = time.perf_counter()
        try:
            res = await self.complete(
                [{"role": "user", "content": "Reply with exactly: OK"}],
                tools=None,
                temperature=0.0,
            )
        except AIProviderError as exc:
            return {
                "ok": False,
                "configured": True,
                "connected": False,
                "provider": self.name,
                "model": self.model,
                "latency_ms": round((time.perf_counter() - started) * 1000),
                "error_code": exc.code,
                "message": exc.message,
                "status_code": exc.status_code,
            }

        latency_ms = round((time.perf_counter() - started) * 1000)
        return {
            "ok": True,
            "configured": True,
            "connected": True,
            "provider": self.name,
            "model": res.model or self.model,
            "latency_ms": latency_ms,
            "reply_preview": (res.content or "").strip()[:32],
            "message": f"Connected to {self.name} ({res.model or self.model}) in {latency_ms} ms.",
        }
