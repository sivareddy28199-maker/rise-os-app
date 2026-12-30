from __future__ import annotations

import os
from collections.abc import Generator
from pathlib import Path

from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings


class Base(DeclarativeBase):
    pass


def _harden_db_permissions(db_path: Path | str) -> None:
    path_str = str(db_path)
    if path_str == ":memory:":
        return
    p = Path(path_str)
    for target, mode in (
        (p.parent, 0o700),
        (p, 0o600),
        (Path(f"{path_str}-wal"), 0o600),
        (Path(f"{path_str}-shm"), 0o600),
    ):
        try:
            if target.exists():
                os.chmod(target, mode)
        except OSError:
            pass


def _configure_sqlite(dbapi_connection, _connection_record) -> None:
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.execute("PRAGMA busy_timeout=5000")
    cursor.close()


def build_engine(db_file: Path | str) -> Engine:
    path_str = str(db_file)
    if path_str != ":memory:":
        Path(path_str).parent.mkdir(parents=True, exist_ok=True)
    url = f"sqlite:///{path_str}"
    eng = create_engine(
        url,
        connect_args={"check_same_thread": False},
        future=True,
    )
    event.listen(eng, "connect", _configure_sqlite)
    return eng


_settings = get_settings()
engine = build_engine(_settings.db_file)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)


def _ensure_column(eng: Engine, table: str, column: str, ddl: str) -> None:
    with eng.begin() as conn:
        cols = {row[1] for row in conn.exec_driver_sql(f"PRAGMA table_info({table})")}
        if column not in cols:
            conn.exec_driver_sql(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}")


def init_db(target_engine: Engine | None = None) -> None:
    from app import models  # noqa: F401 — ensure models registered on Base.metadata

    eng = target_engine or engine
    Base.metadata.create_all(bind=eng)
    _ensure_column(eng, "users", "avatar_data", "TEXT")
    _ensure_column(eng, "users", "token_version", "INTEGER NOT NULL DEFAULT 0")
    _ensure_column(eng, "user_targets", "language", "VARCHAR(16) NOT NULL DEFAULT 'en'")
    _ensure_column(eng, "notes", "is_ai_generated", "BOOLEAN NOT NULL DEFAULT 0")
    _ensure_column(eng, "notes", "structured_content", "TEXT")
    with eng.begin() as conn:
        conn.exec_driver_sql("DROP TABLE IF EXISTS ai_pending_actions")
        conn.exec_driver_sql("DROP TABLE IF EXISTS ai_messages")
        conn.exec_driver_sql("DROP TABLE IF EXISTS ai_conversations")
    if eng.url.database:
        _harden_db_permissions(eng.url.database)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
