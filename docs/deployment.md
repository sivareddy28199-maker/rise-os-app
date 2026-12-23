# Deploying RISE OS for Secure Android & Multi-Device Access

RISE OS runs as a **single standalone container** (FastAPI serving both `/api/*` and the built React PWA same-origin) backed by a persistent SQLite database in WAL mode.

## 1. Required Environment Variables

Generate a strong secret key first:

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(48))"
```

Create a `.env` file beside `docker-compose.yml`:

```env
SECRET_KEY=<paste-generated-key>
COOKIE_SECURE=true
CORS_ORIGINS=https://rise.yourdomain.com

# Optional — MAX AI stays honestly unconfigured until GEMINI_API_KEY is set
# Recommended free-tier models: gemini-4-hydrogen (default) or gemini-3.5-flash-lite
GEMINI_API_KEY=<your-server-only-gemini-key>
GEMINI_MODEL=gemini-4-hydrogen
```

## 2. Option A — VPS + Caddy (Recommended, Auto-HTTPS)

1. Point a domain (e.g. `rise.yourdomain.com`) to your VPS IP.
2. Launch RISE OS:
   ```bash
   docker compose up -d --build
   ```
3. Run Caddy as a reverse proxy (automatic Let's Encrypt TLS):
   ```caddyfile
   rise.yourdomain.com {
     reverse_proxy 127.0.0.1:8000
   }
   ```
4. Verify `https://rise.yourdomain.com/api/health` returns `{"status":"ok","database":"ok"}`.

## 3. Option B — Cloudflare Tunnel (Home Server / No Open Ports)

Run `docker compose up -d --build`, then attach `cloudflared` pointing `https://rise.yourdomain.com` → `http://127.0.0.1:8000`. Cloudflare handles HTTPS automatically so `COOKIE_SECURE=true` and Android PWA install work seamlessly.

## 4. Option C — Railway / Fly.io

Deploy the root `Dockerfile`, attach a persistent volume mounted at `/app/backend/data`, and set the environment variables above. Keep replicas set to `1` (SQLite is a single-writer local database).

## 5. Installing RISE OS on Android

1. Open your HTTPS URL in **Google Chrome** on Android.
2. Sign in to your account (your tasks, habits, notes, SSC CGL mocks, and analytics sync across phone and desktop).
3. Tap **Profile → Install RISE OS**, or open Chrome's menu (⋮) → **Install app / Add to Home screen**.

## 6. Automated Backups & Restore

Run a consistent WAL-safe online backup anytime:

```bash
docker exec rise-os python3 /app/backend/scripts/backup.py \
  --db /app/backend/data/rise_os.db \
  --out /app/backend/data/backups \
  --keep 14
```

Schedule daily via cron (`0 3 * * *`):
```cron
0 3 * * * docker exec rise-os python3 /app/backend/scripts/backup.py --db /app/backend/data/rise_os.db --out /app/backend/data/backups --keep 14
```

To restore a backup, stop the container, decompress the `.db.gz` over `/app/backend/data/rise_os.db`, remove stale `-wal`/`-shm` files, and restart.

Users can also export their own isolated data anytime from **Profile → Export My Data (JSON)** (never includes password hashes or server keys).
