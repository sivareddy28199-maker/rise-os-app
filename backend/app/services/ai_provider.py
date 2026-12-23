from __future__ import annotations

import asyncio
import json
import re
from dataclasses import dataclass, field
from typing import Protocol

from app.config import Settings

DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"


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

        if missing:
            return {
                "configured": False,
                "provider": self.name,
                "model": self.model or None,
                "key_set": bool(self.api_key),
                "missing_env": missing,
                "recommended_models": ["gemini-3.5-flash-lite", "gemini-4-hydrogen"],
                "message": (
                    "Add GEMINI_API_KEY on the backend to connect MAX AI to Google Gemini "
                    f"(default model: {self.model or DEFAULT_GEMINI_MODEL})."
                ),
            }

        return {
            "configured": True,
            "provider": self.name,
            "model": self.model,
            "key_set": True,
            "missing_env": [],
            "recommended_models": ["gemini-3.5-flash-lite", "gemini-4-hydrogen"],
            "message": f"Connected to {self.name} ({self.model}).",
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
                raise AIProviderError(
                    code="rate_limited",
                    message=(
                        f"Gemini free-tier quota or rate limit reached for model '{self.model}'. "
                        "Wait and retry, or switch GEMINI_MODEL to gemini-3.5-flash-lite."
                    ),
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
                    message=f"Gemini model '{self.model}' was not found. Use gemini-3.5-flash-lite or gemini-4-hydrogen.",
                    status_code=502,
                ) from exc
            raise AIProviderError(
                code="upstream_error",
                message="Google Gemini could not complete the request right now. Please try again.",
                status_code=502,
            ) from exc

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
