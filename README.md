# RISE OS — Personal Productivity Operating System

> One app. One system. Complete control over personal growth.

A complete, standalone, mobile-first installable **PWA** built with **React + TypeScript + Tailwind CSS v4** and **FastAPI + SQLite (WAL mode)**.

## Five Integrated Sections
1. **Home** — Live greeting & date, Daily Productivity Score (0–100), upcoming tasks, focus session, active goals, streak progress, and data-driven insights.
2. **Routines** — Tasks, daily/weekly/custom Routines checklists, Habits with streaks, Short/Long-term Goals with milestones, and Calendar view.
3. **Learn** — SSC CGL Tier-I Subjects & topic mastery, Study Notes (CRUD + pin + **Smart Notes** structured generator + summary preview), **Smart Daily Quizzes** (auto-generated non-repeating MCQs based on your preferences), **100-question / 60-minute / +2, −0.5 SSC CGL Tier-I Full Mock** (plus 25-Q, 50-Q, Daily Quiz & custom Practice), separated **Current Affairs Log** vs **Curated Starter GK**, Spaced-Repetition Revision Planner, and Study Timer.
4. **Progress** — 7 / 14 / 30-day productivity reports, Recharts visualizations, **Smart Progress Analysis** (cached strengths, weak areas, and 7-day improvement plan via Gemini API), subject-wise accuracy, mock history, and Daily Study Hours.
5. **Profile** — Editable profile & photo, custom daily targets, Light / Dark theme toggle, notification preferences, language preference, password change, scoped Reset, and account deletion.

## Server-Side Gemini Intelligence
Powered by the official **Google Gemini API** (`google-genai` SDK, `GEMINI_API_KEY`, `GEMINI_MODEL`, `store=False`). The API key stays strictly on the backend and is never exposed to clients. Authenticated health check: `GET /api/intelligence/health`.

## Quick Start (Local)

```bash
# Backend setup
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt

# Frontend setup (npm standardized with reproducible lockfile)
cd ../frontend
npm ci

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
# Backend pytest suite (auth, isolation, 100-Q mock, smart learning & caching, security, backups)
cd backend && .venv/bin/pytest tests/ -v

# Frontend typecheck & production build
cd frontend && npm run typecheck && npm run build
```

See [docs/deployment.md](docs/deployment.md) for HTTPS deployment, Android PWA installation, and automated SQLite backups.
