# Google Play Release & Signing Checklist — Rise OS

> **Important:** Do NOT commit your keystore (`.jks`), `keystore.properties`, or `backend/.env` to GitHub.

## 1. Rotate Any Previously Shared API Keys
Before deploying publicly, rotate your `GEMINI_API_KEY` in Google AI Studio if it was ever pasted into chat, emails, or logs, and store the fresh key exclusively in your production backend environment.

## 2. Deploy the HTTPS Backend First
Android release builds strictly block HTTP (`usesCleartextTraffic="false"`).
1. Copy `.env.production.example` to `.env.production` on your server and fill:
   - `RISE_DOMAIN` (your domain with DNS A/AAAA pointed at the server)
   - `SECRET_KEY` (48+ random bytes: `python3 -c "import secrets; print(secrets.token_urlsafe(48))"`) — backend fails fast if shorter than 32 chars when `COOKIE_SECURE=true`
   - `TRUSTED_PROXIES` (your Caddy Docker bridge subnet or proxy IP; CIDR supported)
   - `GEMINI_API_KEY` (freshly rotated key — server-side only)
   - `GEMINI_MODEL=gemini-3.5-flash-lite`
2. Start the hardened HTTPS stack (FastAPI + Caddy auto-TLS + daily online SQLite backup sidecar):
   ```bash
   docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
   ```
3. Verify public URLs respond cleanly over HTTPS:
   - `https://<RISE_DOMAIN>/api/health` → `200 {"status":"ok","database":"ok"}`
   - `https://<RISE_DOMAIN>/api/intelligence/health` → `401` (auth required!)
   - `https://<RISE_DOMAIN>/privacy-policy.html` → `200`
   - `https://<RISE_DOMAIN>/account-deletion.html` → `200`
4. Copy `.db.gz` backups from the `rise_os_data:/app/backend/data/backups` volume off-host regularly (optionally encrypted with `age` or `gpg`).

## 3. Generate Your Release Upload Keystore (Run Locally on Your Machine)
```bash
keytool -genkeypair -v \
  -keystore rise-os-upload.jks \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -alias rise-os-upload
```
Store `rise-os-upload.jks` and its passwords safely in a password manager + offline backup.

## 4. Build the Signed Android App Bundle (`.aab`)
Create `frontend/android/keystore.properties` (already gitignored!):
```properties
storeFile=/absolute/path/to/rise-os-upload.jks
storePassword=YOUR_STORE_PASSWORD
keyAlias=rise-os-upload
keyPassword=YOUR_KEY_PASSWORD
```
Then build pointing at your live HTTPS backend:
```bash
cd frontend
VITE_API_BASE_URL=https://api.yourdomain.com npm run build
npx cap sync android
cd android
./gradlew bundleRelease
```
Signed `.aab` output:
`frontend/android/app/build/outputs/bundle/release/app-release.aab`

*(For quick unsigned verification in CI without secrets, `./gradlew bundleRelease` falls back to unsigned release output if `keystore.properties` / `RISE_KEYSTORE_*` env vars are absent.)*

## 5. Google Play Console Publication Steps
1. Create a Google Play Developer account (\$25 one-time fee) and register app **`com.riseos.app`**.
2. Opt into **Play App Signing** (recommended — Google stores the final app signing key while you sign uploads with `rise-os-upload.jks`).
3. Complete **App content**:
   - Privacy policy URL: `https://yourdomain.com/privacy-policy.html`
   - Data safety form: copy from `docs/google-play/data-safety.md`
   - Delete account URL: `https://yourdomain.com/account-deletion.html`
   - Content rating (IARC), Target audience (13+), Ads (`No`), App access (provide a test account email/password if login is required for Play reviewers!).
4. Upload Store Listing assets from `docs/google-play/store-listing.md`.
5. Upload `app-release.aab` to **Internal testing** first, test on a physical Android device (login, tasks, habits, quiz timer, dark/light theme, offline banner, back button, keyboard, avatar upload, account deletion).
6. **Personal Play accounts** created after Nov 2023 must run a **Closed test with ≥12 opted-in testers for 14 continuous days** before applying for Production access.
7. Submit for Production review.
