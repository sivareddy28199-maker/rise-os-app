from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


@pytest.fixture()
def app_ctx(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_rise_os.db"
    monkeypatch.setenv("RISE_DB_PATH", str(db_file))
    monkeypatch.setenv("SECRET_KEY", "test-secret-key-at-least-32-bytes-long-xyz123")
    monkeypatch.setenv("COOKIE_SECURE", "false")
    monkeypatch.setenv("FREELLMAPI_BASE_URL", "")
    monkeypatch.setenv("FREELLMAPI_API_KEY", "")
    monkeypatch.setenv("FREELLMAPI_MODEL", "")
    monkeypatch.setenv("RATE_LIMIT_AUTH_PER_MIN", "200")
    monkeypatch.setenv("RATE_LIMIT_AI_PER_MIN", "200")
    monkeypatch.setenv("FRONTEND_DIST_DIR", str(tmp_path / "no-dist"))

    # Reset cached settings & rebind DB engine per test for clean isolation
    from app import config, db, security

    config.get_settings.cache_clear()
    security.rate_limiter.reset()
    test_engine = db.build_engine(db_file)
    monkeypatch.setattr(db, "engine", test_engine)
    db.SessionLocal.configure(bind=test_engine)
    db.init_db(test_engine)

    from app import main

    monkeypatch.setattr(main, "engine", test_engine, raising=False)
    app = main.create_app()
    with TestClient(app) as client:
        yield {"client": client, "db_file": db_file, "SessionLocal": db.SessionLocal, "app": app}

    test_engine.dispose()
    config.get_settings.cache_clear()


@pytest.fixture()
def client(app_ctx):
    return app_ctx["client"]


def register_and_login(client: TestClient, email: str, name: str = "Test User", password: str = "StrongPass123!"):
    res = client.post(
        "/api/auth/register",
        json={"name": name, "email": email, "password": password, "timezone": "Asia/Kolkata"},
    )
    assert res.status_code == 201, res.text
    data = res.json()
    return data["user"], data["access_token"]


def auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}", "X-Requested-With": "rise-os"}
