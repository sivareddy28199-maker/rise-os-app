from __future__ import annotations

import asyncio
import json
import re
import time
from typing import Any

from app.config import Settings

DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"


class AIProviderError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


_JSON_FENCE_RE = re.compile(r"```(?:json)?\s*([\s\S]*?)\s*```", re.IGNORECASE)


def extract_json_payload(text: str) -> Any:
    """Parse JSON from model output, safely stripping optional markdown fences."""
    cleaned = (text or "").strip()
    if not cleaned:
        raise AIProviderError(
            code="invalid_response",
            message="Gemini returned an empty response. Please try again.",
            status_code=502,
        )

    candidates = [cleaned]
    fence_match = _JSON_FENCE_RE.search(cleaned)
    if fence_match:
        candidates.insert(0, fence_match.group(1).strip())

    first_brace = cleaned.find("{")
    last_brace = cleaned.rfind("}")
    if first_brace != -1 and last_brace > first_brace:
        candidates.append(cleaned[first_brace : last_brace + 1])

    first_bracket = cleaned.find("[")
    last_bracket = cleaned.rfind("]")
    if first_bracket != -1 and last_bracket > first_bracket:
        candidates.append(cleaned[first_bracket : last_bracket + 1])

    for candidate in candidates:
        try:
            return json.loads(candidate)
        except json.JSONDecodeError:
            continue

    raise AIProviderError(
        code="invalid_response",
        message="Gemini returned malformed structured data. Please try again.",
        status_code=502,
    )


class GeminiService:
    """Server-side Google Gemini API client using the official google-genai Interactions API."""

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
                "message": "Set GEMINI_API_KEY on the backend to enable smart quizzes, notes, and progress analysis.",
            }

        return {
            "configured": True,
            "provider": self.name,
            "model": self.model,
            "key_set": True,
            "missing_env": [],
            "message": f"Connected to {self.name} ({self.model}).",
        }

    def _call_sync(
        self,
        *,
        user_prompt: str,
        system_instruction: str | None = None,
        temperature: float = 0.3,
    ):
        from google import genai
        from google.genai import types

        client = genai.Client(
            api_key=self.api_key,
            http_options=types.HttpOptions(
                timeout=self.timeout_ms,
                retry_options=types.HttpRetryOptions(attempts=1),
            ),
        )
        kwargs: dict[str, Any] = {
            "model": self.model,
            "input": [{"type": "user_input", "content": [{"type": "text", "text": user_prompt}]}],
            "store": False,
            "generation_config": {"temperature": temperature},
        }
        if system_instruction:
            kwargs["system_instruction"] = system_instruction
        return client.interactions.create(**kwargs)

    async def complete_text(
        self,
        user_prompt: str,
        *,
        system_instruction: str | None = None,
        temperature: float = 0.3,
    ) -> tuple[str, str]:
        """Return (text, model_name)."""
        if not self.is_configured:
            raise AIProviderError(
                code="unconfigured",
                message=self.status_info()["message"],
                status_code=503,
            )

        if not user_prompt or not user_prompt.strip():
            raise AIProviderError(
                code="bad_request",
                message="Cannot send an empty request.",
                status_code=400,
            )

        try:
            interaction = await asyncio.to_thread(
                self._call_sync,
                user_prompt=user_prompt.strip(),
                system_instruction=system_instruction,
                temperature=temperature,
            )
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
                    message=f"Rate limit or quota reached for '{self.model}'. Please try again later.",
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

        text = (getattr(interaction, "output_text", None) or "").strip()
        model_used = getattr(interaction, "model", None) or self.model
        return text, model_used

    async def complete_json(
        self,
        user_prompt: str,
        *,
        system_instruction: str | None = None,
        temperature: float = 0.3,
    ) -> tuple[Any, str]:
        """Call Gemini and parse structured JSON output."""
        text, model_used = await self.complete_text(
            user_prompt,
            system_instruction=system_instruction,
            temperature=temperature,
        )
        return extract_json_payload(text), model_used

    async def check_connection(self) -> dict:
        """Send a minimal stateless probe to verify Gemini connectivity without leaking the key."""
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
            text, model_used = await self.complete_text(
                "Reply with exactly: OK",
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
            "model": model_used or self.model,
            "latency_ms": latency_ms,
            "reply_preview": (text or "").strip()[:32],
            "message": f"Connected to {self.name} ({model_used or self.model}) in {latency_ms} ms.",
        }
