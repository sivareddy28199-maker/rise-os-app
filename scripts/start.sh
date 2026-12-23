#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [ ! -d "$ROOT/frontend/dist" ]; then
  echo "Building frontend..."
  (cd "$ROOT/frontend" && npm run build)
fi

export FRONTEND_DIST_DIR="$ROOT/frontend/dist"
PORT="${PORT:-8085}"
HOST="${HOST:-0.0.0.0}"
echo "Starting RISE OS same-origin server on http://${HOST}:${PORT} ..."
exec "$ROOT/backend/.venv/bin/uvicorn" app.main:app --app-dir "$ROOT/backend" --host "$HOST" --port "$PORT"
