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
