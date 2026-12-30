from __future__ import annotations

import gzip
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

from app.security import hash_password, verify_password
from app.services.timezone import add_days, user_today, week_start_monday
from scripts.backup import create_backup


def test_password_hash_uses_random_salt_and_verifies():
    h1 = hash_password("MySecretPass99!")
    h2 = hash_password("MySecretPass99!")
    assert h1 != h2
    assert h1.startswith("scrypt$")
    assert verify_password("MySecretPass99!", h1) is True
    assert verify_password("WrongPass!", h1) is False
    assert verify_password("MySecretPass99!", "invalid") is False


def test_health_and_security_headers_present(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "database": "ok"}
    assert res.headers["x-content-type-options"] == "nosniff"
    assert res.headers["x-frame-options"] == "DENY"
    assert res.headers["referrer-policy"] == "strict-origin-when-cross-origin"


def test_timezone_ist_midnight_boundary():
    # 19:00 UTC on Dec 22 is 00:30 IST on Dec 23
    ref = datetime(2026, 12, 22, 19, 0, tzinfo=timezone.utc)
    assert user_today("Asia/Kolkata", ref) == "2026-12-23"
    assert user_today("UTC", ref) == "2026-12-22"
    assert add_days("2026-12-23", 1) == "2026-12-24"
    # 2026-12-23 is a Wednesday -> Monday is 2026-12-21
    assert week_start_monday("2026-12-23") == "2026-12-21"


def test_online_sqlite_backup_creates_restorable_gzip(app_ctx, tmp_path: Path):
    db_file = app_ctx["db_file"]
    backup_dir = tmp_path / "backups"
    gz_path = create_backup(db_file, backup_dir, keep=2)
    assert gz_path.exists()
    assert gz_path.suffix == ".gz"

    restored = tmp_path / "restored.db"
    restored.write_bytes(gzip.decompress(gz_path.read_bytes()))
    conn = sqlite3.connect(str(restored))
    try:
        tables = {row[0] for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        assert "users" in tables
        assert "tasks" in tables
        assert "generated_daily_quizzes" in tables
        assert "progress_analysis_cache" in tables
        assert "learning_preferences" in tables
        assert "ai_pending_actions" not in tables
        assert "ai_conversations" not in tables
        assert "ai_messages" not in tables
    finally:
        conn.close()
    assert (backup_dir.stat().st_mode & 0o777) == 0o700
    assert (gz_path.stat().st_mode & 0o777) == 0o600


def test_security_csp_and_coop_headers(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    csp = res.headers.get("content-security-policy", "")
    assert "script-src 'self'" in csp
    assert "'unsafe-inline'" not in csp.split("style-src")[0]
    assert res.headers.get("cross-origin-opener-policy") == "same-origin"
    assert "microphone=()" in res.headers.get("permissions-policy", "")


def test_gemini_health_requires_auth_and_is_rate_limited(app_ctx):
    from app.routers.intelligence import get_gemini_service

    client = app_ctx["client"]
    app = app_ctx["app"]

    # Unauthenticated request MUST be rejected
    assert client.get("/api/intelligence/health").status_code == 401

    class _StubGemini:
        async def check_connection(self):
            return {"ok": False, "configured": False, "connected": False}

    reg = client.post(
        "/api/auth/register",
        json={"name": "Sec Tester", "email": "sectest@example.com", "password": "StrongPassword123!"},
    )
    assert reg.status_code == 201
    tok = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {tok}"}

    app.dependency_overrides[get_gemini_service] = lambda: _StubGemini()
    try:
        for _ in range(5):
            r = client.get("/api/intelligence/health", headers=headers)
            assert r.status_code == 200
        limited = client.get("/api/intelligence/health", headers=headers)
        assert limited.status_code == 429
    finally:
        app.dependency_overrides.clear()


def test_spoofed_x_forwarded_for_ignored_without_trusted_proxy(app_ctx, monkeypatch):
    from app import config
    from app.security import rate_limiter

    monkeypatch.setenv("RATE_LIMIT_AUTH_PER_MIN", "5")
    config.get_settings.cache_clear()
    rate_limiter.reset()
    client = app_ctx["client"]
    # Exhaust auth IP limit by spoofing rotating X-Forwarded-For values
    statuses = []
    for i in range(8):
        r = client.post(
            "/api/auth/login",
            json={"email": f"user{i}@example.com", "password": "wrongpassword"},
            headers={"X-Forwarded-For": f"10.0.0.{i + 1}"},
        )
        statuses.append(r.status_code)
    assert 429 in statuses
    config.get_settings.cache_clear()


def test_jwt_revoked_on_password_change_and_logout(app_ctx):
    client = app_ctx["client"]
    reg = client.post(
        "/api/auth/register",
        json={"name": "Token User", "email": "tokenuser@example.com", "password": "OldPassword123!"},
    )
    assert reg.status_code == 201
    old_token = reg.json()["access_token"]
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {old_token}"}).status_code == 200

    pw = client.post(
        "/api/auth/change-password",
        json={"current_password": "OldPassword123!", "new_password": "NewPassword456!"},
        headers={"Authorization": f"Bearer {old_token}"},
    )
    assert pw.status_code == 200
    new_token = pw.json()["access_token"]
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {old_token}"}).status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {new_token}"}).status_code == 200

    lo = client.post("/api/auth/logout", headers={"Authorization": f"Bearer {new_token}"})
    assert lo.status_code == 200
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {new_token}"}).status_code == 401


def test_article_source_url_rejects_javascript_scheme(app_ctx):
    client = app_ctx["client"]
    reg = client.post(
        "/api/auth/register",
        json={"name": "XSS Test", "email": "xsstest@example.com", "password": "StrongPassword123!"},
    )
    assert reg.status_code == 201
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    bad = client.post(
        "/api/learn/articles",
        json={
            "title": "Bad Link",
            "summary": "test",
            "source_url": "javascript:alert(1)",
        },
        headers=headers,
    )
    assert bad.status_code == 422

    bad_data = client.post(
        "/api/learn/articles",
        json={
            "title": "Bad Data",
            "summary": "test",
            "source_url": "data:text/html,<script>alert(1)</script>",
        },
        headers=headers,
    )
    assert bad_data.status_code == 422

    ok = client.post(
        "/api/learn/articles",
        json={
            "title": "Good Link",
            "summary": "test",
            "source_url": "https://pib.gov.in/indexd.aspx",
        },
        headers=headers,
    )
    assert ok.status_code == 201


def test_trusted_proxies_cidr_uses_rightmost_untrusted_ip(monkeypatch):
    from starlette.requests import Request
    from app import config
    from app.security import client_ip

    monkeypatch.setenv("TRUSTED_PROXIES", "172.18.0.0/16")
    config.get_settings.cache_clear()
    try:
        scope = {
            "type": "http",
            "method": "GET",
            "path": "/api/health",
            "headers": [(b"x-forwarded-for", b"1.2.3.4, 203.0.113.9, 172.18.0.5")],
            "client": ("172.18.0.2", 54321),
        }
        assert client_ip(Request(scope)) == "203.0.113.9"
    finally:
        config.get_settings.cache_clear()


def test_production_rejects_weak_secret_key(monkeypatch, tmp_path: Path):
    import pytest
    from fastapi.testclient import TestClient
    from app import config, main

    monkeypatch.setenv("COOKIE_SECURE", "true")
    monkeypatch.setenv("SECRET_KEY", "short")
    monkeypatch.setenv("RISE_DB_PATH", str(tmp_path / "prod_check.db"))
    config.get_settings.cache_clear()
    try:
        app = main.create_app()
        with pytest.raises(RuntimeError, match="SECRET_KEY"):
            with TestClient(app):
                pass
    finally:
        config.get_settings.cache_clear()

