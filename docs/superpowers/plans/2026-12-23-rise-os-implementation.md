# RISE OS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a complete, production-quality, mobile-first installable PWA (**RISE OS**) from scratch in `/home/antigravity/rise-os-app/` with a standalone FastAPI + SQLite backend, modular FreeLLMAPI MAX AI assistant with mandatory action confirmation, full SSC CGL Tier-I 100-question mock exam engine, separated Static GK vs. Current Affairs Log, and Apple iOS Liquid Glass UI.

**Architecture:** Clean standalone monorepo (`backend/` in Python 3.12 + FastAPI + SQLAlchemy 2.x + SQLite WAL; `frontend/` in React 19 + TypeScript + Vite + Tailwind CSS v4 + TanStack Query + Recharts + Lucide + PWA service worker). Dev runs Vite (`5173`) proxying `/api` → FastAPI (`8000`); production serves `frontend/dist` same-origin from FastAPI inside a multi-stage Docker container with persistent SQLite volume and online backups.

**Tech Stack:** Python 3.12, FastAPI, Uvicorn, SQLAlchemy 2.x, Pydantic v2, httpx, PyJWT, pytest; Node.js 22, React, TypeScript, Vite, Tailwind CSS v4, React Router v7, TanStack Query v5, Recharts, Lucide React.

**Spec:** [2026-12-23-rise-os-design.md](file:///home/antigravity/rise-os-app/docs/superpowers/specs/2026-12-23-rise-os-design.md)

## Global Constraints

- Standalone project root: `/home/antigravity/rise-os-app/`; **never** modify `/home/antigravity/sivareddy28199-maker/rise-os`.
- Interface language: **English-only**.
- Design system: Light-first Apple iOS Liquid Glass (`#f4f6fb` canvas, `#007aff` accent, optional dark mode `#0b1120`); blur/glass strictly on floating chrome (dock, top bar, rail, sheets, segmented tabs); solid high-opacity cards for forms, lists, reading, and charts.
- Mobile-first PWA: `viewport-fit=cover`, `env(safe-area-inset-*)` spacing, `min-h-[100dvh]`, `>= 44px` tap targets, `touch-action: manipulation`, `manifest.webmanifest`, 192/512/maskable PNG icons, and offline-shell `sw.js`.
- Honesty guarantees: **never** display fake AI responses; **never** auto-execute mutating/destructive MAX AI actions without user confirmation; **never** show success before DB commit; **never** mix static starter GK into Current Affairs Log; **never** fabricate user telemetry.
- Security guarantees: `scrypt` password hashing, `HttpOnly` + `SameSite=Lax` + configurable `Secure` JWT cookies, `X-Requested-With: rise-os` CSRF check on cookie-authenticated mutations, strict `user_id` isolation on every query, security headers, auth/AI rate limits, and zero secret/`password_hash` leaks.
- SSC CGL Tier-I Mock: exact **100 questions** (25 Quant · 25 Reasoning · 25 English · 25 GA), **60 minutes**, **`+2` correct / `−0.5` wrong / `0` skipped** (max score 200), alongside 25-Q (15 min), 50-Q (30 min), Daily Quiz (10 Q / 10 min / 1 scored attempt per day), and Practice (5–30 Q / `+1, 0`).
- Starter curriculum: **120+ unique, verified MCQs** (30+ per subject) and **16 Static GK entries** (`content_type="static_gk"`), **0 Current Affairs Log entries** (`content_type="current_affairs"`), **0 pre-seeded user tasks/habits/goals/attempts**.

## Review Focus

1. **Cross-user data leakage via guessed IDs or foreign keys** (e.g., User B confirming User A's `ai_pending_actions` ID or linking a task/note to User A's `subject_id`/`note_id`) → must return `404` and leave User A's data untouched (pinned in Tasks 2, 4, 5).
2. **Duplicate or un-balanced sections in the 100-question SSC CGL Tier-I Mock** when a user also adds custom questions or deletes a custom question mid-history → mock generation must strictly select 25 unique questions per core subject and handle deleted historical questions cleanly during review (pinned in Task 4).
3. **MAX AI confirmation race / double-confirm / stale target** (user taps Confirm twice, or deletes a task manually before confirming an AI `complete_task`/`delete_task` action) → confirm endpoint must be idempotent/atomic (409 on non-pending status) and mark `failed` cleanly without throwing 500 or claiming saved (pinned in Task 5).
4. **Timezone midnight boundary bugs in IST (`Asia/Kolkata`)** for Today's tasks, Daily Quiz 1-attempt/day lock, habit streaks, and Productivity Score → all date keys computed in user's configured IANA timezone, never naive UTC dates (pinned in Tasks 1, 3, 4).
5. **Offline / unconfigured state masquerading as broken blank screens or fake saves** on Android PWA (offline mutation or missing FreeLLMAPI env vars) → mutations fail cleanly with actionable retry message, offline banner displays, and unconfigured AI returns `503` with exact env var instructions (pinned in Tasks 5, 7, 10).

## Phase & Milestone Overview

| Phase | Milestone | Tasks | Dependencies |
| --- | --- | --- | --- |
| **Phase 1: Backend Foundation** | Auth, DB, security, seed curriculum & backups working + tested | Tasks 1–2 | None |
| **Phase 2: Core Domain APIs** | Routines, Learn, SSC CGL 100-Q Mock, Analytics & MAX AI safety tested | Tasks 3–5 | Phase 1 |
| **Phase 3: Frontend Foundation & PWA** | Liquid Glass design system, PWA manifest/SW/icons, Auth & AppShell | Tasks 6–7 | Phase 1 API contracts |
| **Phase 4: Core Product Screens** | Home, Routines (6 sub-tabs), Learn (6 sub-tabs), Dedicated Quiz/Mock Runner | Tasks 8–9 | Phases 2 & 3 |
| **Phase 5: MAX AI, Analytics & Profile** | Confirmation-gated MAX AI, Recharts Progress, Profile/Data/PWA/Security | Tasks 10–11 | Phases 2 & 3 |
| **Phase 6: Deployment Kit & Full Verification** | Docker, Caddy/HTTPS guide, backup script, pytest, build & live mobile/desktop browser QA | Task 12 | Phases 1–5 |

---

### Task 1: Backend Scaffold, Config, SQLite DB, Models & Security

**Files:**
- Create: `backend/requirements.txt`, `backend/.env.example`
- Create: `backend/app/__init__.py`, `backend/app/config.py`, `backend/app/db.py`, `backend/app/models.py`, `backend/app/security.py`, `backend/app/services/timezone.py`, `backend/app/main.py`
- Create: `backend/scripts/backup.py`
- Test: `backend/tests/conftest.py`, `backend/tests/test_security_and_backup.py`

**Interfaces:**
- Produces:
  - `Settings` (`db_path`, `secret_key`, `cookie_secure`, `cors_origins`, `freellmapi_base_url`, `freellmapi_api_key`, `freellmapi_model`, `freellmapi_timeout_seconds`, `rate_limit_auth_per_min`, `rate_limit_ai_per_min`)
  - `get_db() -> Generator[Session, None, None]`, `init_db()` (enables SQLite `WAL`, `foreign_keys=ON`, `busy_timeout=5000`)
  - All SQLAlchemy 2.x models matching Spec §6 (`User`, `UserTarget`, `Task`, `Routine`, `RoutineLog`, `Habit`, `HabitLog`, `Goal`, `Reminder`, `Subject`, `Topic`, `UserTopicProgress`, `Note`, `RevisionItem`, `StudySession`, `CurrentAffairsEntry`, `CurrentAffairsState`, `Question`, `QuizAttempt`, `QuestionHistory`, `AIConversation`, `AIMessage`, `AIPendingAction`)
  - `hash_password(password: str) -> str`, `verify_password(password: str, stored: str) -> bool` (stdlib `hashlib.scrypt` with random 16-byte salt + `hmac.compare_digest`)
  - `create_access_token(user_id: str) -> str`, `get_current_user(...) -> User` (reads `HttpOnly` cookie or `Authorization: Bearer`; enforces `X-Requested-With: rise-os` on cookie-auth mutating requests)
  - `RateLimiter` sliding-window limiter for auth & AI endpoints
  - `user_today(tz_name: str, now_utc: datetime | None = None) -> str` (`YYYY-MM-DD`), `add_days(date_str: str, days: int) -> str`, `week_start_monday(date_str: str) -> str`
  - `GET /api/health` returning `{ "status": "ok", "database": "ok" }`
  - `create_backup(db_path: Path, backup_dir: Path, keep: int = 14) -> Path` in `backend/scripts/backup.py` using `sqlite3.Connection.backup()` + gzip

- [ ] **Step 1: Set up Python venv & install `backend/requirements.txt`** (`fastapi`, `uvicorn[standard]`, `sqlalchemy>=2.0`, `pydantic>=2.7`, `pydantic-settings`, `PyJWT`, `httpx`, `python-dotenv`, `pytest`) and create `.env.example` (no secrets).
- [ ] **Step 2: Write failing tests in `backend/tests/test_security_and_backup.py`**
  - `test_password_hash_uses_random_salt_and_verifies`
  - `test_health_and_security_headers_present` (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`)
  - `test_timezone_ist_midnight_boundary` (`2026-12-22T19:00:00Z` → `2026-12-23` in `Asia/Kolkata`, `2026-12-22` in `UTC`)
  - `test_online_sqlite_backup_creates_restorable_gzip`
- [ ] **Step 3: Run pytest to verify failure.**
- [ ] **Step 4: Implement `config.py`, `db.py`, `models.py`, `security.py`, `services/timezone.py`, `main.py`, and `scripts/backup.py`.**
- [ ] **Step 5: Run `pytest backend/tests/test_security_and_backup.py -v` and confirm PASS.**
- [ ] **Step 6: Commit Task 1.**

---

### Task 2: Auth, Profile, Data Protection & SSC CGL Starter Seed

**Files:**
- Create: `backend/app/schemas.py` (shared auth/profile/target schemas + domain schemas added per task)
- Create: `backend/app/routers/auth.py`, `backend/app/routers/profile.py`
- Create: `backend/app/seed.py` (split data cleanly into `backend/app/seed_questions.py` and `backend/app/seed_gk.py` so each file stays crisp & maintainable)
- Modify: `backend/app/main.py` (register routers + call `seed_system_data(db)` idempotently in lifespan)
- Test: `backend/tests/test_auth_profile_seed.py`

**Interfaces:**
- Produces:
  - `POST /api/auth/register` (creates `User` + default `UserTarget`, sets cookie, returns `{user, access_token}`)
  - `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
  - `POST /api/auth/change-password` (verifies `current_password`)
  - `DELETE /api/auth/account` (verifies `password`, cascades all user rows, clears cookie)
  - `GET /api/profile`, `PUT /api/profile` (name, bio, timezone, targets, theme, glass_mode, reminder prefs)
  - `GET /api/profile/export` (returns JSON export strictly scoped to `current_user.id`, no `password_hash`, no secrets)
  - `POST /api/profile/reset` (`scope: "progress_only" | "everything"`, requires `confirm_text == "RESET"`)
  - `seed_system_data(db: Session) -> None` seeding 4 SSC CGL subjects (`quant`, `reasoning`, `english`, `ga`), 28 topics, **120+ unique verified MCQs** (30+ per subject: 10 easy, 12 medium, 8 hard), **16 Static GK entries** (`content_type="static_gk"`), **0** `current_affairs` entries, **0** user rows.

- [ ] **Step 1: Write failing tests in `backend/tests/test_auth_profile_seed.py`**
  - `test_register_login_me_logout_flow` (duplicate email → 409, wrong password → 401)
  - `test_csrf_header_required_for_cookie_mutations` (POST/PUT/DELETE with cookie & missing `X-Requested-With: rise-os` → 403)
  - `test_seed_is_idempotent_with_120_plus_unique_mcqs_and_separated_gk` (≥ 30 unique MCQs per subject, 16 `static_gk`, 0 `current_affairs`, 0 user tasks)
  - `test_export_excludes_password_hash_and_isolates_users`
  - `test_reset_progress_only_keeps_notes_and_everything_clears_notes`
  - `test_change_password_and_delete_account`
- [ ] **Step 2: Run pytest to verify failure.**
- [ ] **Step 3: Author verified SSC CGL Tier-I `seed_questions.py` (120+ unique questions across Quant, Reasoning, English, GA — programmatically double-check every math answer in a quick assertion inside tests or helper!) and `seed_gk.py` (16 static reference GK entries).**
- [ ] **Step 4: Implement `auth.py`, `profile.py`, `seed.py`, and wire into `main.py`.**
- [ ] **Step 5: Run pytest and verify PASS.**
- [ ] **Step 6: Commit Task 2.**

---

### Task 3: Routines Domain API (Tasks, Routines, Habits, Goals, Calendar, Reminders)

**Files:**
- Create: `backend/app/routers/routines.py`
- Modify: `backend/app/schemas.py`, `backend/app/main.py`
- Test: `backend/tests/test_routines.py`

**Interfaces:**
- Produces:
  - Tasks: `GET /api/tasks` (filters: `bucket=today|overdue|upcoming|completed|all`, `date`, `category`, `priority`, `q`), `POST /api/tasks`, `PATCH /api/tasks/{id}`, `DELETE /api/tasks/{id}`
  - Routines: `GET /api/routines?date=YYYY-MM-DD`, `POST /api/routines`, `PATCH /api/routines/{id}`, `DELETE /api/routines/{id}`, `POST /api/routines/{id}/log` (`log_date`, `checked_items`), `POST /api/routines/{id}/to-task`
  - Habits: `GET /api/habits?days=28` (returns each habit with `completed_today`, `current_streak`, `longest_streak`, `streak_unit: "days"|"weeks"`, `history: [{date, completed}]`), `POST /api/habits`, `PATCH /api/habits/{id}`, `DELETE /api/habits/{id}`, `POST /api/habits/{id}/toggle` (`log_date`)
  - Goals: `GET /api/goals?horizon=&status=`, `POST /api/goals`, `PATCH /api/goals/{id}`, `DELETE /api/goals/{id}` (auto-sets `completed` when `current_value >= target_value`)
  - Calendar: `GET /api/calendar?month=YYYY-MM` (aggregates tasks by `scheduled_date`, routines by weekday, goal deadlines, reminders)
  - Reminders: `GET /api/reminders?include_dismissed=false`, `POST /api/reminders`, `PATCH /api/reminders/{id}`, `POST /api/reminders/{id}/snooze` (`minutes`), `DELETE /api/reminders/{id}`

- [ ] **Step 1: Write failing tests in `backend/tests/test_routines.py`** covering full CRUD, `scheduled_date` vs `due_date` overdue predicate, daily vs `<7/wk` habit streak calculations, routine checklist completion + `to-task`, goal milestones, calendar aggregation, reminder snooze, and **cross-user 404 isolation** on every resource.
- [ ] **Step 2: Run pytest to verify failure.**
- [ ] **Step 3: Implement `routers/routines.py` and register in `main.py`.**
- [ ] **Step 4: Run pytest and verify PASS.**
- [ ] **Step 5: Commit Task 3.**

---

### Task 4: Learn Domain, SSC CGL 100-Q Mock Engine & Analytics Services

**Files:**
- Create: `backend/app/routers/learn.py`, `backend/app/routers/quizzes.py`, `backend/app/services/analytics.py`, `backend/app/routers/dashboard.py`, `backend/app/routers/analytics.py`
- Modify: `backend/app/schemas.py`, `backend/app/main.py`
- Test: `backend/tests/test_learn_quizzes_analytics.py`

**Interfaces:**
- Produces:
  - Subjects & Topics: `GET /api/learn/subjects` (with user topic mastery, real study minutes & quiz accuracy), `POST/PATCH/DELETE /api/learn/subjects`, `POST/PATCH/DELETE /api/learn/topics`, `PUT /api/learn/topics/{id}/progress`
  - Notes: `GET/POST/PATCH/DELETE /api/learn/notes` (filters: `subject_id`, `topic_id`, `tag`, `pinned`, `q`)
  - Current Affairs & Static GK: `GET /api/learn/articles?content_type=static_gk|current_affairs&category=&q=&bookmarked=`, `POST/PATCH/DELETE /api/learn/articles` (cannot delete/edit `is_system` entries), `PUT /api/learn/articles/{id}/state` (`is_read`, `is_bookmarked`)
  - Revisions: `GET /api/learn/revisions`, `POST /api/learn/revisions`, `POST /api/learn/revisions/{id}/complete` (advances spaced interval `1→3→7→14→30d` & schedules next), `DELETE /api/learn/revisions/{id}`
  - Study Timer: `GET /api/learn/sessions`, `GET /api/learn/sessions/active`, `POST /api/learn/sessions/start`, `POST /api/learn/sessions/{id}/stop`, `PATCH/DELETE /api/learn/sessions/{id}`
  - Question Bank CRUD: `GET/POST/PATCH/DELETE /api/quizzes/questions`
  - Quiz/Mock Runner:
    - `POST /api/quizzes/start` (`mode: daily|practice|mock_25|mock_50|mock_100`, optional `subject_id`, `topic_id`, `difficulty`, `count`) — enforces **1 scored `daily` attempt per user-local day**; `mock_100` enforces exact **25 unique Q per core subject**, 3600s time limit, `+2 / −0.5`!
    - `GET /api/quizzes/attempts`, `GET /api/quizzes/attempts/{id}` (full review with explanations + handles deleted custom questions gracefully)
    - `POST /api/quizzes/attempts/{id}/save-progress` (persists `answers` & `marked_review` mid-exam for reload resilience!)
    - `POST /api/quizzes/attempts/{id}/submit` (computes exact `correct/wrong/skipped`, `score`, `max_score`, `section_breakdown`, writes `question_history`, returns full review)
  - Dashboard & Analytics:
    - `GET /api/dashboard` (greeting context, live productivity score + formula breakdown, today's tasks, habits, top goals, study seconds today, active timer, upcoming reminders, deterministic data-driven insight, weak topics)
    - `GET /api/analytics?range=daily|weekly|monthly` (KPIs, trend series, subject accuracy, mock score history, 28-day habit heatmap, focus type breakdown, strengths/weaknesses/insights)

- [ ] **Step 1: Write failing tests in `backend/tests/test_learn_quizzes_analytics.py`**
  - `test_mock_100_draws_25_per_subject_no_duplicates_and_scores_plus2_minus05`
  - `test_daily_quiz_locked_to_one_scored_attempt_per_ist_day`
  - `test_practice_scoring_plus1_zero_and_mid_exam_progress_save`
  - `test_deleted_custom_question_does_not_break_attempt_review`
  - `test_static_gk_and_current_affairs_strictly_separated`
  - `test_revision_spaced_repetition_progression`
  - `test_productivity_score_formula_capped_and_empty_day_zero`
  - `test_app_wide_streak_and_cross_user_isolation`
- [ ] **Step 2: Run pytest to verify failure.**
- [ ] **Step 3: Implement `services/analytics.py`, `routers/learn.py`, `routers/quizzes.py`, `routers/dashboard.py`, `routers/analytics.py`.**
- [ ] **Step 4: Run pytest and verify PASS.**
- [ ] **Step 5: Commit Task 4.**

---

### Task 5: MAX AI Modular FreeLLMAPI Adapter & Mandatory Confirmation Safety

**Files:**
- Create: `backend/app/services/ai_provider.py`, `backend/app/services/max_agent.py`, `backend/app/routers/ai.py`
- Modify: `backend/app/main.py`
- Test: `backend/tests/test_max_ai.py`

**Interfaces:**
- Produces:
  - `LLMProvider` Protocol + `FreeLLMAPIProvider` (uses `httpx.AsyncClient`, supports OpenAI `tools` + fenced-JSON fallback, maps errors cleanly to `unconfigured | auth_error | rate_limited | timeout | upstream_error`)
  - `GET /api/ai/status` (`{ configured, provider, model, base_url_set, key_set, message }` — **never** exposes API key)
  - `GET/POST/PATCH/DELETE /api/ai/conversations`, `GET /api/ai/conversations/{id}` (messages + pending_actions)
  - `POST /api/ai/conversations/{id}/chat` (returns `503` when unconfigured; otherwise builds live SQLite context, calls provider, persists message, saves any proposed mutations strictly as `ai_pending_actions` with `status="pending"` and `risk_level="normal"|"destructive"`, **never** mutating domain tables directly!)
  - `POST /api/ai/actions/{action_id}/confirm` (atomic SQLite execution, `409` if already resolved, sets `confirmed` + real `result_detail` **only after commit**; sets `failed` with clear message if target deleted or invalid)
  - `POST /api/ai/actions/{action_id}/reject` (marks `rejected`, zero DB mutation)
  - `POST /api/ai/summarize-note` (`503` when unconfigured; returns preview only — never overwrites note without user click)
  - `POST /api/ai/generate-quiz` (`503` when unconfigured; validates 4 options + `correct_index` 0..3; returns preview — separate `POST /api/quizzes/questions/bulk` saves after confirmation)

- [ ] **Step 1: Write failing tests in `backend/tests/test_max_ai.py`**
  - `test_ai_status_never_leaks_api_key_and_unconfigured_returns_503`
  - `test_chat_proposes_pending_actions_without_mutating_db`
  - `test_confirm_executes_task_creation_and_double_confirm_returns_409`
  - `test_destructive_delete_action_flagged_and_reject_leaves_row_intact`
  - `test_confirm_fails_cleanly_when_target_already_deleted`
  - `test_cross_user_cannot_confirm_other_users_action`
  - `test_fenced_json_fallback_and_quiz_generation_validation`
- [ ] **Step 2: Run pytest to verify failure.**
- [ ] **Step 3: Implement `ai_provider.py`, `max_agent.py`, `routers/ai.py`, register in `main.py`.**
- [ ] **Step 4: Run pytest and verify PASS.**
- [ ] **Step 5: Commit Task 5.**

---

### Task 6: Frontend Scaffold, Liquid Glass Design System & PWA Assets

**Files:**
- Create: `frontend/package.json`, `frontend/tsconfig.json`, `frontend/vite.config.ts`, `frontend/index.html`
- Create: `frontend/public/manifest.webmanifest`, `frontend/public/sw.js`, `frontend/public/icons/favicon.svg`, `frontend/public/icons/icon-192.png`, `frontend/public/icons/icon-512.png`, `frontend/public/icons/maskable-512.png`
- Create: `frontend/src/index.css`, `frontend/src/types/api.ts`, `frontend/src/lib/utils.ts`, `frontend/src/lib/format.ts`, `frontend/src/lib/api.ts`, `frontend/src/lib/pwa.ts`, `frontend/src/lib/theme.tsx`
- Create: `frontend/src/components/ui/*` (`GlassChrome`, `SurfaceCard`, `Button`, `Input`, `Select`, `Textarea`, `ModalSheet`, `SegmentedTabs`, `Badge`, `ProgressRing`, `EmptyState`, `Skeleton`, `Toast`)

- [ ] **Step 1: Initialize Vite + React + TypeScript + Tailwind v4 + `react-router-dom` + `@tanstack/react-query` + `lucide-react` + `recharts` + `sonner`.** Configure `/api` proxy → `http://127.0.0.1:8000` in `vite.config.ts`.
- [ ] **Step 2: Generate crisp RISE OS PNG icons (192, 512, maskable-512) + `favicon.svg` via Python Pillow or pure-Python PNG generator, plus valid `manifest.webmanifest` and offline-shell `sw.js`.**
- [ ] **Step 3: Build `index.html` (`viewport-fit=cover`, `theme-color`, manifest link, Apple/Android web-app meta) and `src/index.css` with Liquid Glass tokens (light default, dark graphite, glass intensity modes, safe-area utilities `.pt-safe`/`.pb-safe`, `min-h-[100dvh]`, `>=44px` touch helpers).**
- [ ] **Step 4: Build typed `api.ts` (sends `credentials: "include"` + `X-Requested-With: rise-os`, normalizes 401/403/503/offline errors cleanly), `pwa.ts`, `theme.tsx`, `types/api.ts`, and reusable UI primitives.**
- [ ] **Step 5: Run `npx tsc --noEmit && npm run build` to verify zero errors.**
- [ ] **Step 6: Commit Task 6.**

---

### Task 7: Auth Page, Protected AppShell, Navigation Dock & Reminder Poller

**Files:**
- Create: `frontend/src/lib/auth.tsx`, `frontend/src/lib/reminders.ts`
- Create: `frontend/src/components/layout/AppShell.tsx`
- Create: `frontend/src/pages/AuthPage.tsx`
- Create: `frontend/src/main.tsx`, `frontend/src/App.tsx`

- [ ] **Step 1: Build `AuthProvider` with session check (`/api/auth/me`), login, register, logout, and automatic redirect to `/auth` on 401.**
- [ ] **Step 2: Build `AuthPage.tsx` — light-first Liquid Glass card with Sign In / Create Account segmented switch, inline validation, real backend error display, and zero fake credentials.**
- [ ] **Step 3: Build `AppShell.tsx` — floating glass bottom navigation dock (6 tabs: `Home`, `Routines`, `Learn`, `MAX`, `Progress`, `Profile`) with safe-area bottom inset on mobile (`<1024px`), compact floating glass left rail on desktop (`>=1024px`), sticky translucent top bar with live clock/date, streak pill, active study timer shortcut, offline indicator banner, and theme toggle.**
- [ ] **Step 4: Wire `main.tsx` (Service Worker registration), `reminders.ts` (in-app toast + optional Web Notification API), and route table in `App.tsx`.**
- [ ] **Step 5: Run `npx tsc --noEmit && npm run build` to verify.**
- [ ] **Step 6: Commit Task 7.**

---

### Task 8: Home Dashboard & Routines (All 6 Sub-Tabs)

**Files:**
- Create: `frontend/src/pages/HomePage.tsx`
- Create: `frontend/src/components/routines/TaskDialog.tsx`, `RoutineDialog.tsx`, `HabitDialog.tsx`, `GoalDialog.tsx`, `CalendarScheduleView.tsx`, `ReminderDialog.tsx`
- Create: `frontend/src/pages/RoutinesPage.tsx`

- [ ] **Step 1: Build `HomePage.tsx`** with personalized greeting & live date, Daily Productivity Score ring + interactive breakdown popover, today's tasks quick check-off, habits strip with streaks, top 3 priority goals, study progress + live Focus Timer control, Quick Actions bar (Add Task, Add Habit, Add Note, Focus, 100-Q Mock, Ask MAX), deterministic Daily Insight, and upcoming reminders.
- [ ] **Step 2: Build `RoutinesPage.tsx` with all 6 working sub-tabs:** Tasks (CRUD + filters + search + overdue badge), Routines (daily/weekly/custom + ordered checklist + Add to Today's Tasks), Habits (CRUD + 1-tap toggle + streak badge + 28-day heatmap), Goals (short/long-term + progress + interactive milestones), Calendar (month grid + day timeline), Reminders (CRUD + snooze + dismiss + Web Notification toggle).
- [ ] **Step 3: Verify empty, loading, error, and inline validation states across every dialog and list.**
- [ ] **Step 4: Run `npx tsc --noEmit && npm run build`.**
- [ ] **Step 5: Commit Task 8.**

---

### Task 9: Learn Section (All 6 Sub-Tabs) & Dedicated SSC CGL Quiz/Mock Runner

**Files:**
- Create: `frontend/src/components/learn/SubjectTopicManager.tsx`, `NoteEditorSheet.tsx`, `CurrentAffairsView.tsx`, `RevisionPlanner.tsx`, `StudyTimerBar.tsx`, `QuestionBankManager.tsx`, `MockResultView.tsx`
- Create: `frontend/src/pages/LearnPage.tsx`, `frontend/src/pages/QuizPage.tsx`

- [ ] **Step 1: Build `LearnPage.tsx` with all 6 working sub-tabs:**
  - **Subjects:** Browse starter + custom CRUD, topic mastery & confidence controls, real accuracy & study hours.
  - **Notes:** Full CRUD, Markdown preview toggle, search/tag/subject filter, pin, **Summarize with MAX** preview + explicit *Save summary to note*.
  - **Practice & Mocks:** Launcher cards for **SSC CGL Tier-I Full Mock (100 Q · 60 min · +2/−0.5)**, **50-Q Mini Mock (30 min)**, **25-Q Mini Mock (15 min)**, **Daily Quiz (10 Q · 10 min · 1/day)**, **Custom Topic Practice (5–30 Q · +1/0)**, **Question Bank Manager** CRUD, **Generate Quiz with MAX** preview + *Save to Bank*, and Attempt History list.
  - **Current Affairs & GK:** Two clearly separated sub-views: **Current Affairs Log** (starts empty with honest no-live-feed notice, full CRUD) and **Static & Evergreen GK** (badged *"Curated Starter GK — Static Reference (Not Live News)"* with read/bookmark toggles + custom entries).
  - **Revision:** Spaced-repetition queue (`1→3→7→14→30d`), overdue/today/upcoming buckets, create from topic/note, mark reviewed.
  - **Timer:** Pomodoro/custom countdown & Stopwatch mode synced to `study_sessions` (persists across reloads), session history CRUD.
- [ ] **Step 2: Build `QuizPage.tsx` (distraction-free full-screen runner):** section tabs (`Quant`, `Reasoning`, `English`, `GA`) for 100-Q mock, question palette (Answered / Marked for Review / Unvisited), live countdown timer with auto-submit, debounced mid-exam progress save, submit confirmation modal, and `MockResultView` showing section-wise score/accuracy breakdown & full explanation review.
- [ ] **Step 3: Run `npx tsc --noEmit && npm run build`.**
- [ ] **Step 4: Commit Task 9.**

---

### Task 10: MAX AI Page (Honest Status + Confirmation-Gated Actions)

**Files:**
- Create: `frontend/src/components/max/PendingActionCard.tsx`, `ConversationDrawer.tsx`, `ProviderStatusCard.tsx`
- Create: `frontend/src/pages/MaxAIPage.tsx`

- [ ] **Step 1: Build `ProviderStatusCard.tsx`** showing live `/api/ai/status` readout, exact env vars needed (`FREELLMAPI_BASE_URL`, `FREELLMAPI_API_KEY`, `FREELLMAPI_MODEL`) when unconfigured, and Refresh Check button — zero fake responses.
- [ ] **Step 2: Build `PendingActionCard.tsx`** rendering proposed actions with exact params, rose warning banner for `risk_level="destructive"`, **Confirm & Save** / **Cancel** buttons, loading spinner, **Saved** badge only after commit confirmation (with record ID), or **Failed** / **Cancelled** states, triggering React Query invalidation on confirmed writes!
- [ ] **Step 3: Build `MaxAIPage.tsx`** with multi-conversation management (create, switch, rename, delete), quick prompt chips (*Plan my day*, *Analyze my weaknesses*, *Daily performance review*, *Create a study habit*, *7-day revision plan*), clear `503` error cards when unconfigured/failed, and mobile-friendly drawer.
- [ ] **Step 4: Run `npx tsc --noEmit && npm run build`.**
- [ ] **Step 5: Commit Task 10.**

---

### Task 11: Progress Analytics & Profile Settings

**Files:**
- Create: `frontend/src/components/charts/ProductivityChart.tsx`, `StudyHoursChart.tsx`, `HabitHeatmap.tsx`, `SubjectAccuracyChart.tsx`
- Create: `frontend/src/pages/ProgressPage.tsx`, `frontend/src/pages/ProfilePage.tsx`

- [ ] **Step 1: Build `ProgressPage.tsx`** with Daily/Weekly/Monthly segmented toggle, KPI cards (Score Avg, Task %, Habit %, Study Hours, Quiz Accuracy, Active/Longest Streak), Recharts visualizations on solid cards (Productivity trend, Study hours bar, 28-day Habit heatmap, Subject accuracy bars, Mock score trend, Goal completion, Session type breakdown), and Strengths/Weaknesses/Insights with 1-tap CTAs (`Practice weak topic`, `Schedule revision`, `Ask MAX`). Real empty states when no data exists.
- [ ] **Step 2: Build `ProfilePage.tsx`** with Editable profile & timezone, Custom daily targets, Appearance (Light/Dark/System + Glass depth), Android **Install App (PWA)** button + Chrome instructions fallback, Notification preferences + live permission status, MAX AI live status check, Data Management (Export JSON, Reset Progress Only / Reset Everything scoped modal, password-confirmed Delete Account), and Privacy & Security (Change Password, Sign Out, local SQLite & backup info).
- [ ] **Step 3: Run `npx tsc --noEmit && npm run build`.**
- [ ] **Step 4: Commit Task 11.**

---

### Task 12: Deployment Kit, Scripts & Full End-to-End Verification

**Files:**
- Create: `Dockerfile`, `docker-compose.yml`, `scripts/dev.sh`, `scripts/start.sh`, `docs/deployment.md`, `README.md`, `.gitignore`
- Modify: `backend/app/main.py` (serve `frontend/dist` SPA fallback when `frontend/dist` exists, excluding `/api/*`)

- [ ] **Step 1: Create `scripts/dev.sh`, `scripts/start.sh`, `Dockerfile`, `docker-compose.yml`, `docs/deployment.md` (VPS + Caddy auto-TLS, Fly.io/Railway, Cloudflare Tunnel, backup cron setup, Android PWA install steps), and `README.md`.**
- [ ] **Step 2: Add SPA static serving to `backend/app/main.py` when `frontend/dist` is present.**
- [ ] **Step 3: Run complete verification suite:**
  - `pytest backend/tests -v` (100% pass)
  - `cd frontend && npx tsc --noEmit && npm run build` (0 errors)
  - `python3 backend/scripts/backup.py --db backend/data/rise_os.db --out /tmp/rise-os-backup-test` (verify valid backup)
  - Start live server (`scripts/dev.sh` or Uvicorn serving `frontend/dist` + API on port `8085`) and run **browser subagent QA** verifying:
    - Auth signup + login flow
    - All 6 bottom-nav sections + sub-tabs on **desktop (`1280×720`)** and **mobile (`390×844`)**
    - Real Task/Habit/Goal/Routine/Reminder CRUD + Home score update
    - Learn: Note CRUD, Static GK vs Current Affairs separation, Revision, Timer start/stop, **SSC CGL 100-Q Full Mock** launch, section switch, answer & submit with section breakdown
    - MAX AI honest unconfigured status banner & error handling
    - Progress charts & timeframes
    - Profile Dark Mode toggle, Targets, Export JSON, PWA manifest & icons present
    - Zero console errors, zero 404s, zero horizontal overflow
- [ ] **Step 4: Confirm `/home/antigravity/sivareddy28199-maker/rise-os` has zero modifications (`git status`).**
- [ ] **Step 5: Commit Task 12.**
