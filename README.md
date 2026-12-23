# RISE OS — Personal Productivity Operating System

> One app. One system. Complete control over personal growth.

A complete, standalone, mobile-first installable **PWA** built with **React + TypeScript + Tailwind CSS v4 (Liquid Glass)** and **FastAPI + SQLite (WAL mode)**.

## Six Integrated Sections
1. **Home** — Live greeting & date, transparent Daily Productivity Score (0–100), tasks, habits, priority goals, focus timer, quick actions, data-driven insight, and reminders.
2. **Routines** — Tasks, daily/weekly/custom Routines checklists, Habits with 28-day history & daily/weekly streaks, Short/Long-term Goals with milestones, Calendar & Schedule view, and Reminders with snooze.
3. **Learn** — SSC CGL Tier-I Subjects & topic mastery, Study Notes (CRUD + pin + AI summary preview), **100-question / 60-minute / +2, −0.5 SSC CGL Tier-I Full Mock** (plus 25-Q, 50-Q, Daily Quiz & custom Practice backed by 120 unique verified MCQs), separated **Current Affairs Log** vs **Curated Starter GK**, Spaced-Repetition Revision Planner, and persisted Study Timer.
4. **MAX AI** — Official **Google Gemini API** (`google-genai` SDK, `GEMINI_API_KEY`, `GEMINI_MODEL`, defaulting to free-tier `gemini-4-hydrogen` with `store=False`) with honest `503` unconfigured status, an authenticated live connectivity probe (`GET /api/ai/health`, never exposes the key), and **mandatory Confirm / Cancel safety cards** before any DB mutation or deletion.
5. **Progress** — 7 / 14 / 30-day productivity reports, Recharts visualizations, 28-day habit heatmap, subject-wise accuracy, mock history, and real DB-derived insights.
6. **Profile** — Custom daily targets, Light / Dark / System theme, Liquid Glass intensity, Android PWA install, notifications, MAX AI status, safe JSON export, scoped Reset, password change, and account deletion.

## Quick Start (Local)

```bash
# Backend setup
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt

# Frontend setup
cd ../frontend
bun install   # or npm install

# Start both together
cd ..
chmod +x scripts/dev.sh scripts/start.sh
./scripts/dev.sh
```

Or run the unified same-origin production server locally:
```bash
./scripts/start.sh
```

## Tests & Build

```bash
# Backend pytest suite (auth, isolation, 100-Q mock, AI confirmation safety, backups)
cd backend && .venv/bin/pytest tests/ -v

# Frontend typecheck & production build
cd frontend && bun run typecheck && bun run build
```

See [docs/deployment.md](docs/deployment.md) for HTTPS deployment, Android PWA installation, and automated SQLite backups.
