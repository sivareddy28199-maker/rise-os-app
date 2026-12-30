from __future__ import annotations

import os
import secrets
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_ROOT = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_ROOT.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BACKEND_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "RISE OS API"
    rise_db_path: str = str(BACKEND_ROOT / "data" / "rise_os.db")
    secret_key: str = ""
    access_token_expire_minutes: int = 60 * 24 * 7  # 7 days
    cookie_name: str = "rise_os_session"
    cookie_secure: bool = False
    cors_origins: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:8085,http://127.0.0.1:8085"
    )
    csrf_header_name: str = "X-Requested-With"
    csrf_header_value: str = "rise-os"
    # Comma-separated proxy IPs allowed to supply X-Forwarded-For (empty = ignore spoofable headers)
    trusted_proxies: str = ""

    # Official Google Gemini API (server-side only; never exposed to browser)
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_timeout_seconds: float = 45.0

    # Sliding-window rate limits per client IP per minute
    rate_limit_auth_per_min: int = 30
    rate_limit_ai_per_min: int = 20

    # Optional path to built Vite frontend for same-origin serving
    frontend_dist_dir: str = str(PROJECT_ROOT / "frontend" / "dist")

    @property
    def db_file(self) -> Path:
        path = Path(self.rise_db_path)
        if not path.is_absolute():
            path = (BACKEND_ROOT / path).resolve()
        return path

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def trusted_proxy_list(self) -> set[str]:
        return {p.strip() for p in self.trusted_proxies.split(",") if p.strip()}

    @property
    def resolved_secret_key(self) -> str:
        if self.secret_key and self.secret_key.strip():
            return self.secret_key.strip()
        key_file = self.db_file.parent / ".secret_key"
        key_file.parent.mkdir(parents=True, exist_ok=True)
        if key_file.exists():
            stored = key_file.read_text(encoding="utf-8").strip()
            if len(stored) >= 32:
                return stored
        generated = secrets.token_urlsafe(48)
        key_file.write_text(generated, encoding="utf-8")
        try:
            os.chmod(key_file, 0o600)
        except OSError:
            pass
        return generated


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
