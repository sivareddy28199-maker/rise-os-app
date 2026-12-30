#!/usr/bin/env python3
"""Safe online SQLite backup script (compatible with WAL mode).

Usage:
  python3 backend/scripts/backup.py --db backend/data/rise_os.db --out backend/data/backups --keep 14
"""
from __future__ import annotations

import argparse
import gzip
import os
import shutil
import sqlite3
from datetime import datetime, timezone
from pathlib import Path


def _chmod_safe(path: Path, mode: int) -> None:
    try:
        os.chmod(path, mode)
    except OSError:
        pass


def create_backup(db_path: Path, backup_dir: Path, keep: int = 14) -> Path:
    db_file = Path(db_path).resolve()
    if not db_file.exists():
        raise FileNotFoundError(f"SQLite database not found: {db_file}")

    out_dir = Path(backup_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    _chmod_safe(out_dir, 0o700)

    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    raw_target = out_dir / f"rise_os_{stamp}.db"
    gz_target = out_dir / f"rise_os_{stamp}.db.gz"

    src = sqlite3.connect(str(db_file), timeout=15)
    dst = sqlite3.connect(str(raw_target))
    try:
        src.backup(dst)
        dst.commit()
    finally:
        dst.close()
        src.close()
    _chmod_safe(raw_target, 0o600)

    with open(raw_target, "rb") as f_in, gzip.open(gz_target, "wb") as f_out:
        shutil.copyfileobj(f_in, f_out)
    _chmod_safe(gz_target, 0o600)
    raw_target.unlink(missing_ok=True)

    # Rotate old backups keeping the newest `keep` files
    backups = sorted(out_dir.glob("rise_os_*.db.gz"), key=lambda p: p.stat().st_mtime, reverse=True)
    for stale in backups[max(1, keep) :]:
        stale.unlink(missing_ok=True)

    return gz_target


def main() -> None:
    parser = argparse.ArgumentParser(description="Create a consistent online backup of the RISE OS SQLite DB.")
    parser.add_argument("--db", default="./data/rise_os.db", help="Path to SQLite database file.")
    parser.add_argument("--out", default="./data/backups", help="Directory to store .db.gz backups.")
    parser.add_argument("--keep", type=int, default=14, help="Number of newest backups to retain.")
    args = parser.parse_args()
    result = create_backup(Path(args.db), Path(args.out), keep=args.keep)
    print(f"Backup created: {result}")


if __name__ == "__main__":
    main()
