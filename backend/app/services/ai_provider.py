from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from typing import Protocol

import httpx

from app.config import Settings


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
    provider: str = "FreeLLMAPI"


class LLMProvider(Protocol):
    name: str

    def status_info(self) -> dict: ...

    async def complete(
        self,
        messages: list[dict],
        tools: list[dict] | None = None,
        temperature: float = 0.3,
    ) -> LLMResult: ...


FENCED_ACTIONS_RE = re.compile(r"```(?:json|rise_actions)\s*(\{[\s\S]*?\}|\[[\s\S]*?\])\s*```", re.IGNORECASE)


def extract_fenced_actions(text: str) -> tuple[str, list[ProposedToolCall]]:
    """Fallback parser for OpenAI-compatible endpoints without native tool_calls support."""
    calls: list[ProposedToolCall] = []
    match = FENCED_ACTIONS_RE.search(text or "")
    if not match:
        return text, calls
    raw_json = match.group(1)
    try:
        parsed = json.loads(raw_json)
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


class FreeLLMAPIProvider:
    """Modular OpenAI-compatible HTTP client for FreeLLMAPI."""

    name = "FreeLLMAPI"

    def __init__(self, settings: Settings) -> None:
        self.base_url = settings.freellmapi_base_url.strip().rstrip("/")
        self.api_key = settings.freellmapi_api_key.strip()
        self.model = settings.freellmapi_model.strip()
        self.timeout = max(5.0, float(settings.freellmapi_timeout_seconds))

    @property
    def is_configured(self) -> bool:
        return bool(self.base_url and self.api_key and self.model)

    def status_info(self) -> dict:
        missing = []
        if not self.base_url:
            missing.append("FREELLMAPI_BASE_URL")
        if not self.api_key:
            missing.append("FREELLMAPI_API_KEY")
        if not self.model:
            missing.append("FREELLMAPI_MODEL")

        if missing:
            return {
                "configured": False,
                "provider": self.name,
                "model": None,
                "base_url_set": bool(self.base_url),
                "key_set": bool(self.api_key),
                "missing_env": missing,
                "message": (
                    "MAX AI is not configured yet. Set "
                    + ", ".join(missing)
                    + " in backend environment variables to connect FreeLLMAPI."
                ),
            }
        return {
            "configured": True,
            "provider": self.name,
            "model": self.model,
            "base_url_set": True,
            "key_set": True,
            "missing_env": [],
            "message": f"Connected to {self.name} ({self.model}).",
        }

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

        endpoint = f"{self.base_url}/chat/completions"
        if endpoint.endswith("/v1/v1/chat/completions"):
            endpoint = endpoint.replace("/v1/v1/chat/completions", "/v1/chat/completions")

        payload: dict = {
            "model": self.model,
            "messages": messages,
            "temperature": temperature,
        }
        if tools:
            payload["tools"] = tools
            payload["tool_choice"] = "auto"

        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                res = await client.post(endpoint, json=payload, headers=headers)
        except httpx.TimeoutException as exc:
            raise AIProviderError(
                code="timeout",
                message="FreeLLMAPI request timed out. Please try again.",
                status_code=504,
            ) from exc
        except httpx.HTTPError as exc:
            raise AIProviderError(
                code="upstream_error",
                message="Could not reach the configured FreeLLMAPI endpoint.",
                status_code=502,
            ) from exc

        if res.status_code in (401, 403):
            raise AIProviderError(
                code="auth_error",
                message="FreeLLMAPI rejected the configured API key (access denied).",
                status_code=502,
            )
        if res.status_code == 429:
            raise AIProviderError(
                code="rate_limited",
                message="FreeLLMAPI rate limit reached. Please wait a minute and try again.",
                status_code=429,
            )
        if res.status_code >= 400:
            raise AIProviderError(
                code="upstream_error",
                message=f"FreeLLMAPI returned an error (HTTP {res.status_code}).",
                status_code=502,
            )

        try:
            data = res.json()
            choice = data["choices"][0]
            msg = choice["message"]
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise AIProviderError(
                code="upstream_error",
                message="FreeLLMAPI returned an unexpected response format.",
                status_code=502,
            ) from exc

        content = msg.get("content") or ""
        calls: list[ProposedToolCall] = []
        for tc in msg.get("tool_calls") or []:
            fn = tc.get("function") or {}
            name = fn.get("name")
            if not isinstance(name, str) or not name:
                continue
            raw_args = fn.get("arguments", "{}")
            try:
                args = json.loads(raw_args) if isinstance(raw_args, str) else (raw_args or {})
            except json.JSONDecodeError:
                args = {}
            if isinstance(args, dict):
                calls.append(ProposedToolCall(name=name, args=args))

        if not calls and content:
            content, calls = extract_fenced_actions(content)

        return LLMResult(
            content=content.strip(),
            tool_calls=calls,
            model=data.get("model") or self.model,
            provider=self.name,
        )
