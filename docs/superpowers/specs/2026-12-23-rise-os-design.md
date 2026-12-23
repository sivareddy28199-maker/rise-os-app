# RISE OS — Design Specification

**Date:** 2026-12-23  
**Project Root:** `/home/antigravity/rise-os-app/` (standalone; leaves the existing Lovable-linked `/home/antigravity/sivareddy28199-maker/rise-os` untouched)  
**Size:** Full project (new frontend + FastAPI/SQLite backend + FreeLLMAPI adapter)

---

## 1. Intent & Why

Build **RISE OS**, a production-quality, mobile-first Personal Productivity Operating System completely from scratch. It unites daily execution (tasks, habits, routines, goals), learning (subjects, notes, quizzes, mock tests, current affairs, revision planner, study timer), analytics (daily/weekly/monthly reports & weak-topic insights), personalization, and a modular AI assistant (**MAX AI**) inside one calm, Apple iOS Liquid Glass-inspired workspace.

**Product philosophy:** One app. One system. Complete control over personal growth.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Deliver all **6 main sections** (`Home`, `Routines`, `Learn`, `MAX AI`, `Progress`, `Profile`) connected to one cohesive **FastAPI + SQLite** backend.
- **Mobile-first installable PWA** for Android: `manifest.webmanifest`, app icons (`192`, `512`, maskable), service worker (offline app shell & static assets + honest offline banner), `viewport-fit=cover`, proper `env(safe-area-inset-*)` spacing, smooth touch interactions (`>= 44px` tap targets), and in-app install prompt.
- **Complete SSC CGL Tier-I preparation** (English-only UI): **100-question / 60-minute / `+2, −0.5` Full Mock Test** (25 Q each across Quant, Reasoning, English, General Awareness; max score 200), alongside 25-Q / 50-Q mini mocks, Daily Quiz (10 Q / 10 min), and topic-wise Practice.
- **MAX AI safety**: Require explicit user confirmation before executing any mutating or destructive action (create/update/complete/delete tasks, habits, goals, notes, revisions, sessions); display success **only** after SQLite commit confirmation.
- **Clear Current Affairs separation**: Strictly separate **Curated Starter GK** (static evergreen reference) from **Current Affairs Log** (user-added / future live-feed entries — never presenting outdated starter content as live news).
- **Strong data protection & backups**: Real salted `scrypt` auth, `HttpOnly` JWT cookies, strict per-user `user_id` isolation, CSRF-safe origin/header checks, security headers, rate limiting, server-side SQLite online backup script (`sqlite3.backup`), and safe user-scoped JSON export (never exposing password hashes or secrets).
- **Deployment readiness**: Standalone FastAPI + SQLite architecture packaged with `Dockerfile`, `docker-compose.yml`, and `docs/deployment.md` so the app can be deployed securely over HTTPS and accessed from Android and other devices.
- Real **FreeLLMAPI** modular integration layer for MAX AI with honest unconfigured/error states.
- Light-first **iOS Liquid Glass** UI with optional Dark mode (and System mode), English-only, zero broken links, zero dead buttons, zero placeholder screens.

### Non-Goals
- Reusing or modifying the existing Lovable-linked Supabase `rise-os` repo.
- Native Play Store / App Store binary packaging (installable Android PWA is the mobile deliverable).
- Cloud push notifications requiring external FCM/APNs credentials (in-app reminders + opt-in Web Notification API while open are in scope).
- Live external news scraping or inventing fake "today's news" (Current Affairs Log starts empty with honest status until entries are added or a real feed is connected).
- Executing live cloud provisioning during this build (production-ready Docker + deployment guide are delivered so you can deploy to your preferred host).

### Anti-Goals (Failure even if code compiles)
- **Fake AI responses:** Never simulate, mock, or return canned AI answers when FreeLLMAPI is unconfigured, failing, or rate-limited.
- **Silent/unconfirmed AI mutations:** Never auto-execute significant or destructive DB mutations from MAX AI without explicit user confirmation.
- **Outdated content labeled as live news:** Never mix static starter GK into a live Current Affairs feed.
- **Fake user telemetry:** Never fabricate streaks, completed tasks, quiz scores, or productivity charts for a new user.
- **Exposing secrets to the browser:** Never send `FREELLMAPI_API_KEY`, `SECRET_KEY`, `password_hash`, or internal credentials in frontend bundles or API responses.
- **Over-blurred unreadable UI:** Keep dense forms, reading panes, lists, and charts on crisp high-opacity surfaces; reserve heavy backdrop blur for floating navigation chrome, sheets, headers, and segmented controls.

---

## 3. Constraints & Context

- Existing workspace `/home/antigravity/sivareddy28199-maker/rise-os` is Lovable-linked (Supabase/TanStack Start) and has **no** FastAPI/SQLite backend or FreeLLMAPI config. It will **not** be modified.
- Target environment: Linux VM with Node.js 22 (`bun`/`npm`), Python 3.12 (`pip`/`venv`).
- No `FREELLMAPI_API_KEY` or `FREELLMAPI_BASE_URL` is currently set in the environment.
- Interface language: **English-only**.
- System font stack ensures crisp native-feeling typography offline on Android, desktop, and in restricted sandboxes.
- Timezone default: `Asia/Kolkata` (configurable per user in Profile), storing timestamps in UTC ISO-8601 and date keys as `YYYY-MM-DD` in the user's configured timezone.

---

## 4. Approaches Considered

| Approach | Summary | Tradeoff | Decision |
| --- | --- | --- | --- |
| **1. Standalone Monorepo (`rise-os-app/`)** | New `frontend/` (React + TypeScript + Vite + Tailwind CSS v4 + Recharts + Lucide + PWA) + new `backend/` (FastAPI + SQLite + SQLAlchemy 2.x) + modular FreeLLMAPI adapter + Docker deployment kit | Larger initial build, but cleanly satisfies "from scratch", FastAPI/SQLite source of truth, Android PWA, and protects the Lovable-linked repo | **Selected** (user approved) |
| **2. Connect frontend to external RK OS FastAPI backend** | Build frontend strictly against an existing external RK OS API | Blocked — no external repo, URL, or OpenAPI schema is present in this environment | Rejected |
| **3. Expand existing `rise-os` repo (Supabase)** | Keep TanStack Start + Supabase and add missing features + FreeLLMAPI adapter | Fastest, but violates "from scratch" and keeps Supabase instead of FastAPI/SQLite | Rejected |

---

## 5. Architecture & Tech Stack (Our Calls)

### Directory Layout
```
rise-os-app/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app, CORS, security headers, static SPA serving, health
│   │   ├── config.py            # Pydantic settings from env (DB path, SECRET_KEY, FreeLLMAPI, CORS, COOKIE_SECURE)
│   │   ├── db.py                # SQLite engine (WAL mode, foreign keys ON), SessionLocal
│   │   ├── models.py            # SQLAlchemy 2.x declarative models
│   │   ├── schemas.py           # Pydantic v2 request/response schemas with strict validation
│   │   ├── security.py          # Password hashing (scrypt), JWT signing/verification, CSRF/origin guard, rate limits
│   │   ├── seed.py              # Idempotent SSC CGL Tier-I starter curriculum (4 subjects, 120+ unique MCQs, 16 static GK entries)
│   │   ├── services/
│   │   │   ├── analytics.py     # Productivity score, streaks, weak topics, daily/weekly/monthly reports
│   │   │   ├── ai_provider.py   # Modular LLM provider interface + FreeLLMAPI OpenAI-compatible client
│   │   │   ├── max_agent.py     # MAX AI context builder, pending action creation, confirmed execution
│   │   │   └── timezone.py      # User-local date & range helpers
│   │   └── routers/
│   │       ├── auth.py          # register, login, logout, me, password change, delete account
│   │       ├── profile.py       # profile, targets, preferences, export JSON, reset user data
│   │       ├── dashboard.py     # aggregated Home payload & computed motivational insight
│   │       ├── routines.py      # tasks, routines, routine logs, habits, habit logs, goals, reminders
│   │       ├── learn.py         # subjects, topics, notes, revisions, study sessions, static GK + current affairs
│   │       ├── quizzes.py       # practice, daily quiz, 25/50/100-Q SSC CGL mock tests, question CRUD
│   │       ├── analytics.py     # daily/weekly/monthly reports, streaks, subject stats, insights
│   │       └── ai.py            # status, conversations, chat, confirm/reject pending actions, summarize, generate quiz
│   ├── scripts/
│   │   └── backup.py            # Safe SQLite online backup (sqlite3.Connection.backup) with retention
│   ├── tests/                   # Comprehensive pytest suite
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── public/
│   │   ├── manifest.webmanifest # Installable Android PWA manifest
│   │   ├── sw.js                # Offline shell + static cache + network-first API handling
│   │   └── icons/               # Generated PNG app icons (192x192, 512x512, maskable-512) + favicon.svg
│   ├── index.html               # viewport-fit=cover, theme-color, apple-mobile-web-app-capable
│   ├── vite.config.ts           # Proxies /api -> http://127.0.0.1:8000 in dev
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── main.tsx             # Registers service worker safely
│       ├── index.css            # Tailwind v4 + iOS Liquid Glass tokens & utilities (light + dark + safe areas)
│       ├── types/api.ts         # Shared TypeScript API contracts
│       ├── lib/
│       │   ├── api.ts           # Typed fetch wrapper (credentials: include, CSRF header, offline/error handling)
│       │   ├── auth.tsx         # AuthProvider + route guard
│       │   ├── theme.tsx        # Light/Dark/System + glass intensity preference sync
│       │   ├── pwa.ts           # Install prompt hook + online/offline detector
│       │   ├── reminders.ts     # In-app reminder poller + optional Web Notification API
│       │   ├── format.ts        # Date/duration/score formatters
│       │   └── utils.ts         # Class merging helper
│       ├── components/
│       │   ├── layout/          # AppShell (floating glass bottom dock + desktop rail + top bar + offline banner)
│       │   ├── ui/              # GlassChrome, SurfaceCard, Button, Input, Select, Sheet/Modal, SegmentedTabs, Badge, ProgressRing, EmptyState, Skeleton, Toast
│       │   ├── routines/        # TaskDialog, RoutineDialog, HabitDialog, GoalDialog, CalendarScheduleView, ReminderDialog
│       │   ├── learn/           # SubjectDialog, TopicProgressCard, NoteEditorSheet, QuizRunner, MockResultView, RevisionPlanner, StudyTimerBar, CurrentAffairsView, QuestionBankManager
│       │   ├── max/             # PendingActionCard (Confirm/Cancel UX), ConversationDrawer, ProviderStatusCard
│       │   └── charts/          # ProductivityChart, StudyHoursChart, HabitHeatmap, SubjectAccuracyChart
│       └── pages/
│           ├── AuthPage.tsx
│           ├── HomePage.tsx
│           ├── RoutinesPage.tsx
│           ├── LearnPage.tsx
│           ├── QuizPage.tsx     # Dedicated full-screen distraction-free runner for Daily / Practice / 25/50/100-Q Mock
│           ├── MaxAIPage.tsx
│           ├── ProgressPage.tsx
│           └── ProfilePage.tsx
├── scripts/
│   ├── dev.sh                   # Starts FastAPI (8000) and Vite (5173) together cleanly
│   └── start.sh                 # Production same-origin start script (FastAPI serves frontend/dist)
├── Dockerfile                   # Multi-stage production container (Vite build + FastAPI Uvicorn)
├── docker-compose.yml           # Persistent SQLite volume + backup directory + env wiring
├── docs/
│   ├── deployment.md            # HTTPS deployment path for Android & multi-device access + backups
│   └── superpowers/
│       ├── specs/2026-12-23-rise-os-design.md
│       └── plans/               # Detailed phased implementation plan
└── README.md
```

### Key Architectural Decisions
- **Single-process SQLite** (`backend/data/rise_os.db`) with `PRAGMA journal_mode=WAL`, `PRAGMA foreign_keys=ON`, `PRAGMA busy_timeout=5000`. Ignored in git.
- **Session Auth & Protection:** `POST /api/auth/register` and `/api/auth/login` set an `HttpOnly`, `SameSite=Lax`, configurable-`Secure` JWT cookie (and also return `access_token` for optional Bearer API clients). State-changing cookie-authenticated requests validate `X-Requested-With: rise-os` (CSRF defense) and configured `CORS_ORIGINS`. `SECRET_KEY` reads from env; in local dev only, persists a random `0600` file at `backend/data/.secret_key`. Security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`) applied globally. Sliding-window rate limits protect `/api/auth/*` and `/api/ai/*`.
- **Starter Curriculum vs. User Data:** `seed.py` idempotently seeds **shared read-only SSC CGL Tier-I starter curriculum** (`is_system=True`):
  - **4 core subjects** (Quantitative Aptitude, Logical Reasoning, English Comprehension, General Awareness) with realistic Tier-I topics (28+ topics total).
  - **120 unique, verified starter MCQs** (30 per subject — 10 easy, 12 medium, 8 hard — mathematically and factually double-checked so a **100-question Tier-I Full Mock** always draws 25 unique questions per section with zero repeats).
  - **16 curated Static GK entries** (`content_type="static_gk"`, explicitly labeled *"Curated Starter GK — Static Reference"*).
  - **0 Current Affairs news entries** (`content_type="current_affairs"` starts cleanly empty unless user adds entries — never masquerading static GK as live news!).
  - **0 user tasks, habits, goals, study sessions, notes, or quiz attempts** pre-seeded.
- **Offline-friendly PWA Behavior:** `sw.js` precaches app shell (`index.html`, icons, manifest) and caches hashed JS/CSS assets cache-first for fast Android launch and offline shell loading. API `GET` responses use network-first with a lightweight offline notice banner when unreachable (read-only notice; mutations require connectivity and show a clear retry message instead of silently losing or faking writes).
- **Frontend Routing:** `react-router-dom` v7 (`/auth`, `/`, `/routines`, `/learn`, `/learn/quiz`, `/max`, `/progress`, `/profile`, fallback redirect to `/`).
- **State & Caching:** `@tanstack/react-query` v5 with targeted query invalidation on every CRUD and confirmed MAX AI action.

---

## 6. Database Schema (SQLite via SQLAlchemy 2.x)

All user-owned tables carry `user_id` (FK `users.id ON DELETE CASCADE`), `created_at`, and `updated_at`.

1. **users & preferences**
   - `users`: `id`, `name`, `email` (unique, lowercased), `password_hash`, `bio`, `avatar_initials`, `timezone` (default `Asia/Kolkata`), `created_at`, `updated_at`
   - `user_targets`: `user_id` (PK), `daily_tasks_target` (5), `daily_habits_target` (3), `daily_study_minutes` (120), `daily_quiz_questions` (10), `theme` (`light`|`dark`|`system`), `glass_mode` (`standard`|`subtle`|`reduced`), `reminders_enabled` (bool), `browser_notifications` (bool), `daily_review_time` (`21:00`), `quiz_reminder_time` (`09:00`), `study_reminder_time` (`18:00`)
2. **routines domain**
   - `tasks`: `id`, `user_id`, `title`, `description`, `scheduled_date`, `start_time`, `end_time`, `due_date`, `priority` (`low`|`medium`|`high`), `category` (`study`|`work`|`health`|`personal`|`other`), `status` (`pending`|`completed`), `completed_at`, `source` (`manual`|`ai`|`routine`), `routine_id` (nullable FK)
   - `routines`: `id`, `user_id`, `title`, `description`, `frequency` (`daily`|`weekly`|`custom`), `days_of_week` (JSON array `[0..6]`), `time_of_day` (`HH:MM`), `duration_minutes`, `checklist_items` (JSON array of strings), `category`, `active` (bool)
   - `routine_logs`: `id`, `routine_id` (FK), `user_id`, `log_date`, `checked_items` (JSON array of ints), `completed` (bool), unique `(routine_id, log_date)`
   - `habits`: `id`, `user_id`, `name`, `description`, `category`, `target_per_week` (7), `color`, `active` (bool)
   - `habit_logs`: `id`, `habit_id` (FK), `user_id`, `log_date`, `completed` (bool), unique `(habit_id, log_date)`
   - `goals`: `id`, `user_id`, `title`, `description`, `horizon` (`short_term`|`long_term`), `category`, `target_value`, `current_value`, `unit`, `deadline`, `priority`, `milestones` (JSON array `{id,title,done}`), `status` (`active`|`completed`|`archived`)
   - `reminders`: `id`, `user_id`, `title`, `message`, `remind_at` (ISO UTC), `repeat_rule` (`none`|`daily`|`weekly`), `related_type` (`task`|`habit`|`revision`|`custom`), `related_id`, `dismissed` (bool)
3. **learn domain**
   - `subjects`: `id`, `user_id` (nullable for system starter), `is_system` (bool), `name`, `short_name`, `description`, `color`, `icon`, `sort_order`
   - `topics`: `id`, `subject_id` (FK), `user_id` (nullable for system starter), `is_system` (bool), `name`, `description`
   - `user_topic_progress`: `user_id`, `topic_id`, `mastery_status` (`not_started`|`learning`|`revising`|`mastered`), `confidence` (1–5), `last_studied_at`, `next_review_date`, `review_count` (PK: `user_id, topic_id`)
   - `notes`: `id`, `user_id`, `subject_id` (nullable), `topic_id` (nullable), `title`, `content` (Markdown/plain text), `tags` (JSON array), `pinned` (bool), `ai_summary` (nullable)
   - `revision_items`: `id`, `user_id`, `topic_id` (nullable), `note_id` (nullable), `title`, `scheduled_date`, `interval_days` (1, 3, 7, 14, 30), `ease_step`, `status` (`pending`|`completed`), `completed_at`
   - `study_sessions`: `id`, `user_id`, `subject_id` (nullable), `topic_id` (nullable), `session_type` (`focus`|`study`|`revision`|`mock`), `started_at`, `ended_at` (nullable when running), `duration_seconds`, `notes`
   - `current_affairs`: `id`, `user_id` (nullable for system starter), `is_system` (bool), `content_type` (`static_gk`|`current_affairs`), `title`, `summary`, `category`, `published_date`, `source_label`, `source_url` (nullable)
   - `current_affairs_state`: `user_id`, `article_id`, `is_read` (bool), `is_bookmarked` (bool), `read_at` (PK: `user_id, article_id`)
4. **quizzes & mocks**
   - `questions`: `id`, `user_id` (nullable for system starter), `is_system` (bool), `subject_id`, `topic_id`, `prompt`, `options` (JSON array of 4 strings), `correct_index` (0–3), `explanation`, `difficulty` (`easy`|`medium`|`hard`)
   - `quiz_attempts`: `id`, `user_id`, `mode` (`daily`|`practice`|`mock_25`|`mock_50`|`mock_100`), `subject_id` (nullable), `topic_id` (nullable), `difficulty` (nullable), `total_questions`, `correct_count`, `wrong_count`, `skipped_count`, `score`, `max_score`, `duration_seconds`, `started_at`, `completed_at`, `question_ids` (JSON array), `answers` (JSON map `{question_id: selected_index | null}`), `marked_review` (JSON array of question_ids), `section_breakdown` (JSON array of `{subject_id,subject_name,total,correct,wrong,skipped,score,max_score}`)
   - `question_history`: `id`, `user_id`, `attempt_id` (FK), `question_id` (FK), `selected_index` (nullable), `is_correct` (bool), `answered_at`
5. **MAX AI & safety**
   - `ai_conversations`: `id`, `user_id`, `title`, `created_at`, `updated_at`
   - `ai_messages`: `id`, `conversation_id` (FK), `user_id`, `role` (`user`|`assistant`), `content`, `provider_meta` (JSON: model/status), `created_at`
   - `ai_pending_actions`: `id`, `conversation_id` (FK), `message_id` (FK), `user_id`, `action_type` (`create_task`|`complete_task`|`delete_task`|`create_habit`|`complete_habit`|`delete_habit`|`create_goal`|`update_goal`|`delete_goal`|`create_note`|`delete_note`|`create_revision`|`start_study_session`|`stop_study_session`), `risk_level` (`normal`|`destructive`), `summary`, `payload` (JSON validated params), `status` (`pending`|`confirmed`|`rejected`|`failed`), `result_detail` (JSON: real DB ID/message after commit), `resolved_at`, `created_at`

---

## 7. Feature Specification (All 6 Sections)

### 1. Home — Daily Dashboard
- Personalized greeting (`Good morning/afternoon/evening, <Name>`) + live date/clock tick.
- **Daily Productivity Score (0–100):** Transparent capped weighted formula computed server-side from real DB rows (breakdown shown in tap popover):
  - Tasks (35 pts): `min(1, completed_tasks_today / max(1, daily_tasks_target)) * 35`
  - Habits (25 pts): `0` if 0 active habits, else `min(1, completed_habits_today / max(1, min(active_habits_count, daily_habits_target))) * 25`
  - Study (25 pts): `min(1, study_minutes_today / max(1, daily_study_minutes)) * 25`
  - Quiz (15 pts): `min(1, quiz_questions_answered_today / max(1, daily_quiz_questions)) * 15`
- Today's tasks list with quick check-off and completion % bar.
- Today's habits strip with 1-tap toggle and active streak badge.
- Active priority goals (top 3 sorted by deadline/priority) with progress bar.
- Study progress today + live running **Focus Timer** control synced to `study_sessions`.
- **Quick Actions bar:** Add Task, Add Habit, Add Note, Start Focus, Full Mock, Ask MAX.
- **Daily Insight:** Deterministic, data-driven insight calculated from actual pending tasks, streak status, weakest topic, or remaining daily study target.
- Upcoming activities & active reminders with dismiss/snooze.

### 2. Routines — Productivity Management
Sub-tabs (Liquid Glass segmented control): **Tasks · Routines · Habits · Goals · Calendar · Reminders**
- **Tasks:** Full CRUD, filter by status/priority/category/date (`Today`, `Overdue`, `Upcoming`, `All`), search, priority badge, optional `due_date` deadline badge, category tag, quick complete. (`scheduled_date` drives Today/Calendar; overdue checks `(due_date ?? scheduled_date) < today`.)
- **Routines:** Full CRUD for daily/weekly/custom-day routines with ordered checklist items, daily checklist ticking saved to `routine_logs`, completion % badge, and "Add to Today's Tasks" shortcut.
- **Habits:** Full CRUD, 1-tap daily check-in, current & longest streak computed server-side (daily habits count consecutive days; `< 7/wk` habits count consecutive Mon–Sun weeks meeting target), 28-day dot/heatmap completion history per habit, category & weekly target.
- **Goals:** Full CRUD for short-term and long-term goals, target/current numeric progress + interactive milestone checklist, deadline countdown, status (`Active`, `Completed`, `Archived`).
- **Calendar & Schedule:** Interactive month grid + selected-day timeline combining scheduled tasks, routines due that weekday, goal deadlines, and reminders.
- **Reminders:** Full CRUD for scheduled reminders, repeat rules (`none`/`daily`/`weekly`), overdue badge, dismiss / snooze (+15m / +1h / tomorrow), optional Web Notification API permission toggle.

### 3. Learn — Study Management
Sub-tabs: **Subjects · Notes · Practice · Current Affairs · Revision · Timer**
- **Subjects & Topics:** Browse SSC CGL Tier-I starter + custom subjects, full CRUD on custom subjects & topics, update topic mastery (`Not started`, `Learning`, `Revising`, `Mastered`) & confidence (1–5), real question accuracy & study hours per topic/subject.
- **Notes:** Full CRUD with Markdown preview toggle, search, filter by subject/topic/tag, pin/unpin, **Summarize with MAX** button (calls `POST /api/ai/summarize-note`, honestly showing configuration error if FreeLLMAPI isn't set).
- **Practice / Daily Quiz / SSC CGL Mock Tests:**
  - **SSC CGL Tier-I Full Mock:** **100 questions (25 Quant · 25 Reasoning · 25 English · 25 General Awareness), 60 minutes, `+2 / −0.5 / 0` (max score 200)**. Section switcher tabs during test, question palette (Answered / Marked for Review / Unvisited), live timer with auto-submit on expiry, submit confirmation modal, and detailed **section-wise score & accuracy analysis** + full review with explanations.
  - **Quick Mocks:** 25 Q (15 min) and 50 Q (30 min), `+2 / −0.5`, repeatable.
  - **Daily Quiz:** 10 mixed questions, 10 min, `+2 / −0.5`, **1 official scored attempt per calendar day** (subsequent visits open review + explanations).
  - **Topic/Subject Practice:** Configurable 5–30 Q, untimed (elapsed timer shown), `+1 / 0`, instant or submit-time explanation toggle.
  - **Question Bank Manager:** Add/edit/delete custom MCQs.
  - **Generate Quiz with MAX:** Calls `POST /api/ai/generate-quiz` (real FreeLLMAPI only; shows preview & **Confirm to Save** into Question Bank!).
- **Current Affairs & GK (Strictly Separated):**
  - **Current Affairs Log** sub-view (`content_type="current_affairs"`): Empty by default with clear honest notice (*"No live news feed connected — add your daily current affairs notes here"*). Full CRUD, date, category, source label/URL, search, read/bookmark toggles.
  - **Static & Evergreen GK** sub-view (`content_type="static_gk"`): Clearly badged **"Curated Starter GK — Static Reference (Not Live News)"** containing 16 foundational exam GK notes across Polity, History, Geography, Economy, and Science, plus full bookmark/read tracking and custom additions.
- **Revision Planner:** Spaced-repetition queue (`1d → 3d → 7d → 14d → 30d`), create revision items from any topic or note, mark reviewed (advances interval & schedules next review date), overdue/due-today/upcoming buckets.
- **Study Timer & History:** Focus/Pomodoro (25/50/custom countdown) and Stopwatch mode, optional subject/topic link, session notes, persisted start/stop in `study_sessions` (survives page reload & app switch!), and full session history log with edit/delete.

### 4. MAX AI — Modular FreeLLMAPI Integration & Safety
- Server-side `FreeLLMAPIProvider` in `backend/app/services/ai_provider.py`:
  - Env vars: `FREELLMAPI_BASE_URL`, `FREELLMAPI_API_KEY`, `FREELLMAPI_MODEL`, `FREELLMAPI_TIMEOUT_SECONDS` (default 45).
  - Calls OpenAI-compatible `POST {base_url}/chat/completions` via `httpx` with strict timeouts and clear error mapping (`unconfigured`, `auth_error`, `rate_limited`, `timeout`, `upstream_error`).
  - Supports native OpenAI `tools` with graceful fallback to strict fenced-JSON action proposal parsing.
  - `GET /api/ai/status` returns `{ configured, provider: "FreeLLMAPI", model, base_url_set, key_set, message }` — **never** exposes API keys.
- **Honest Unconfigured UX:** When unconfigured, displays a clean Liquid Glass status banner listing exact required env vars (`FREELLMAPI_BASE_URL`, `FREELLMAPI_API_KEY`, `FREELLMAPI_MODEL`). Submitting returns HTTP `503` and an honest error card — **never** fake AI responses.
- **Mandatory Confirmation Flow for Important Actions:**
  - Read-only queries (`plan my day`, `analyze weaknesses`, `daily review`, concept explanations) run directly using real SQLite snapshots.
  - **All mutating & destructive actions** (create/complete/delete tasks, habits, goals, notes, revisions, start/stop timer) are persisted as `ai_pending_actions` (`status="pending"`), rendered inside chat as crisp interactive **Action Confirmation Cards** showing exact action details, risk indicator (amber/rose warning for **Delete** actions), and **Confirm & Save** / **Cancel** buttons.
  - **Confirm** calls `POST /api/ai/actions/{id}/confirm`, validates payload again, executes inside a SQLite transaction, and updates the badge to **Saved** (with real DB ID) **only after commit succeeds** (or shows **Failed** with the real error).
  - **Cancel** calls `POST /api/ai/actions/{id}/reject` with zero DB changes.
- **Note Summarization** (`POST /api/ai/summarize-note`) returns summary preview (user explicitly clicks *Save summary to note*).
- **Quiz Generation** (`POST /api/ai/generate-quiz`) returns validated 4-option MCQs for preview (user explicitly clicks *Save to Question Bank*).
- Full multi-conversation management (create, switch, rename, delete).

### 5. Progress — Performance Analytics
- Timeframe switcher: **Daily · Weekly · Monthly** (segmented Liquid Glass track).
- KPI cards: Productivity Score Avg, Task Completion %, Habit Consistency %, Study Hours, Quiz Accuracy %, Active / Longest Streak.
- App-wide streak = consecutive days with any completed task, completed habit, completed routine, quiz attempt, or `>= 5 min` study session (anchored today/yesterday).
- Recharts visualizations on solid high-legibility cards:
  - Productivity trend area/line chart
  - Study hours bar chart (by day & subject breakdown)
  - Habit consistency 28-day heatmap grid
  - Subject-wise quiz accuracy & mock score trend chart
  - Goal completion progress summary
  - Focus session type breakdown
- **Strengths, Weaknesses & Improvement Insights:** Computed deterministically from real DB records (topics `>= 3` attempts ranked by accuracy, most/least consistent habits, overdue task load, study pace vs. daily target), with 1-tap CTAs (`Practice weak topic`, `Schedule revision`, `Ask MAX to review`). Clear empty states when insufficient data exists.

### 6. Profile — Personalization, Data Protection & PWA
- Editable personal info (name, bio, timezone).
- Custom daily targets (tasks/day, habits/day, study minutes/day, quiz questions/day).
- Appearance: Theme (**Light** default / **Dark** / **System**), Glass depth (**Standard** / **Subtle** / **Reduced**).
- **Install App (Android PWA):** Live install button/card when `beforeinstallprompt` is available, plus clear Android Chrome "Add to Home screen" instructions fallback.
- Notification preferences: master reminders toggle, browser notification permission button + live status readout, daily review / quiz / study reminder times.
- **MAX AI Connection Status:** Live readout from `/api/ai/status` with Refresh Check button and setup docs (no secret values shown).
- **Data Management:**
  - **Export My Data (JSON):** Downloads exclusively the authenticated user's records (excluding `password_hash`).
  - **Reset My Data:** Confirmation modal with explicit scope selector (**Reset Progress Only** vs **Reset Everything**).
  - **Delete Account:** Password-confirmed account deletion (cascades all user rows).
- **Privacy & Security:** Change password (requires current password), Sign out button, honest explanation of local SQLite storage, user isolation, and server backup setup (`backend/scripts/backup.py`).

---

## 8. Liquid Glass Design System

- **Light-first palette:** Canvas `#f4f6fb` with subtle cool sky & soft indigo ambient washes; crisp solid/near-solid cards (`#ffffff` / `rgba(255,255,255,0.94)`); primary accent iOS System Blue `#007aff` (hover `#0066d6`); semantic emerald `#10b981`, amber `#f59e0b`, rose `#ef4444`, slate ink `#0f172a` / muted `#64748b`.
- **Dark mode palette:** Deep graphite-slate `#0b1120`, elevated card `#141c2f`, crisp specular borders `rgba(255,255,255,0.09)`, accessible ink `#f1f5f9` / muted `#94a3b8`.
- **Glass utilities:** `.glass-chrome`, `.glass-dock`, `.glass-sheet`, `.glass-pill` using `backdrop-filter: blur(22px) saturate(165%)`, subtle inner top specular highlight, hairline border, and refined soft drop shadow. Respects `glass_mode` (`subtle`/`reduced`) and `prefers-reduced-transparency`.
- **Safe-area & mobile-first chrome:**
  - `viewport-fit=cover`, `.pt-safe`, `.pb-safe`, `min-h-[100dvh]` for Android browser chrome dynamics.
  - Mobile (`< 1024px`): Floating glass bottom dock centered above `env(safe-area-inset-bottom)` with 6 crisp icons + concise labels (`Home`, `Routines`, `Learn`, `MAX`, `Progress`, `Profile`) and animated active pill.
  - Desktop (`>= 1024px`): Compact floating glass left rail (224px) + centered content container (`max-w-5xl`).
  - Top bar: Sticky translucent bar with page title, live date/streak pill, live timer indicator (when running), offline badge (when offline), and quick theme trigger.
- **Accessibility & polish:** `>= 44px` tap targets, `touch-action: manipulation`, visible focus rings, `aria-label`s, Escape-dismissible sheets/modals, smooth `150–220ms` transitions honoring `prefers-reduced-motion`.

---

## 9. Deployment Readiness (Android & Multi-Device Access)

- **`Dockerfile`:** Multi-stage build (Stage 1 builds Vite `frontend/dist` with Node 22; Stage 2 installs Python 3.12 backend deps and serves FastAPI + `frontend/dist` same-origin via Uvicorn).
- **`docker-compose.yml`:** Mounts persistent volume `/app/backend/data` (SQLite DB + WAL files + backups), passes `SECRET_KEY`, `COOKIE_SECURE=true`, `CORS_ORIGINS`, and `FREELLMAPI_*` via `.env`.
- **`backend/scripts/backup.py`:** Safe online SQLite backup using `sqlite3.Connection.backup()` (safe while WAL mode is active), timestamped compressed `.db.gz`, configurable retention count, runnable via cron or systemd timer.
- **`docs/deployment.md`:** Step-by-step HTTPS deployment options (VPS + Caddy auto-TLS, Fly.io/Railway with persistent volume, or Cloudflare Tunnel to home server) so you can securely install and sync RISE OS on your Android phone and desktop over HTTPS.

---

## 10. Verification Criteria & Testing Strategy

- **Backend tests (`pytest`):**
  1. Auth lifecycle: register, duplicate email rejection, login, invalid password rejection, `/me`, password change, logout, delete account.
  2. **User data isolation:** User B cannot read/update/delete User A's tasks, routines, habits, goals, reminders, notes, revisions, study sessions, quiz attempts, AI conversations, or pending actions.
  3. **Security & CSRF:** Missing `X-Requested-With` header rejected on cookie-authenticated mutations; security headers present; `password_hash` and `FREELLMAPI_API_KEY` never leaked in responses or exports.
  4. **Full CRUD** across all entities (tasks, routines/logs, habits/logs, goals/milestones, reminders, custom subjects/topics, notes, revisions, study sessions, custom questions, static GK vs. current affairs).
  5. **Streak & Productivity Score math:** Daily vs. `<7/wk` habit streaks, app-wide streak, capped weighted 0–100 formula edge cases, `scheduled_date` vs `due_date` overdue predicate.
  6. **SSC CGL Tier-I Mock & Quiz engine:** 100-Q mock yields exact 25 Q/section (zero duplicates), `+2 / −0.5 / 0` scoring & section breakdown, Daily Quiz 1-attempt/day lock, Practice `+1 / 0`.
  7. **MAX AI safety:** Honest `503` unconfigured response; mocked `FreeLLMAPI` chat creates `pending` actions without mutating DB; `confirm` commits and returns verified DB record ID; `reject` leaves DB untouched; destructive action flagged `risk_level="destructive"`.
  8. **Data protection:** Safe JSON export contents, Reset Progress Only vs. Reset Everything scopes, and `scripts/backup.py` produces a valid restorable SQLite backup.
- **Frontend checks:** `tsc --noEmit`, `npm run build` (zero errors), PWA manifest + service worker presence check.
- **Live end-to-end verification (Browser subagent):**
  - Start FastAPI + Vite dev server, verify `/api/health` and `/api/ai/status`.
  - Exercise real account signup, Home, Routines (task/habit/goal/routine/calendar/reminder CRUD), Learn (subjects, notes, Current Affairs separation, revision, timer, SSC CGL 100-Q mock launch + section switch + submit), MAX AI (honest unconfigured state), Progress (charts & timeframes), Profile (theme dark mode toggle, targets, export, PWA install section).
  - Verify both **mobile (`390×844`)** safe-area layout and **desktop (`1280×720`)** layout with zero console errors, zero 404s, and zero horizontal overflow.


