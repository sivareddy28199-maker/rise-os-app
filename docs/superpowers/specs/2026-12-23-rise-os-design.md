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
- Real user authentication (signup, login, logout, password change, per-user data isolation) using salted password hashing (`bcrypt`/`scrypt` via stdlib `hashlib.scrypt` or `passlib`/`argon2-cffi` — builder's choice, preferring zero-C-build-issue `argon2-cffi` or `hashlib.scrypt`) and signed HttpOnly JWT/session tokens (plus Bearer header support).
- Full working CRUD with loading, empty, error, and inline validation states across every entity.
- Real **FreeLLMAPI** modular integration layer for MAX AI (OpenAI-compatible chat-completions API configured strictly through server environment variables) with honest status reporting.
- Light-first **iOS Liquid Glass** UI with optional Dark mode (and System mode), mobile-first bottom navigation dock (6 tabs), adapting gracefully to tablet/desktop viewports.
- Zero broken links, zero dead buttons, zero placeholder screens.

### Non-Goals
- Reusing or modifying the existing Lovable-linked Supabase `rise-os` repo.
- Native iOS/Android app-store packaging (this deliverable is a responsive mobile-first web app / installable PWA manifest optional).
- Push notifications requiring external cloud push infrastructure (in-app reminders + opt-in Web Notification API while open are in scope; background FCM/APNs are out of scope).
- Live external news scraping for Current Affairs (Current Affairs uses a curated starter GK dataset + full user CRUD/search/bookmarking/read-tracking so it works offline without inventing fake live news).
- Cloud deployment in this phase (local dev + production build scripts included).

### Anti-Goals (Failure even if code compiles)
- **Fake AI responses:** Never simulate, mock, or return canned AI answers when FreeLLMAPI is unconfigured, failing, or rate-limited.
- **Fake user telemetry:** Never fabricate streaks, completed tasks, quiz scores, or productivity charts for a new user. Charts and insights compute solely from real database rows (showing clear empty states when empty).
- **Exposing secrets to the browser:** Never send `FREELLMAPI_API_KEY`, `SECRET_KEY`, or internal credentials in frontend bundles or API responses.
- **Over-blurred unreadable UI:** Keep dense forms, reading panes, lists, and charts on crisp high-opacity surfaces; reserve heavy backdrop blur for floating navigation chrome, sheets, headers, and segmented controls.

---

## 3. Constraints & Context

- Existing workspace `/home/antigravity/sivareddy28199-maker/rise-os` is Lovable-linked (Supabase/TanStack Start) and has **no** FastAPI/SQLite backend or FreeLLMAPI config.
- Target environment: Linux VM with Node.js 22 (`bun`/`npm`), Python 3.12 (`pip`/`venv`).
- No `FREELLMAPI_API_KEY` or `FREELLMAPI_BASE_URL` is currently set in the environment.
- System font stack plus optional clean Google Font fallback ensures crisp typography even in offline/restricted-network sandboxes.
- Timezone default: `Asia/Kolkata` (configurable per user in Profile), storing timestamps in UTC ISO-8601 and date keys as `YYYY-MM-DD` in the user's configured timezone.

---

## 4. Approaches Considered

| Approach | Summary | Tradeoff | Decision |
| --- | --- | --- | --- |
| **1. Standalone Monorepo (`rise-os-app/`)** | New `frontend/` (React + TypeScript + Vite + Tailwind CSS v4 + Recharts + Lucide) + new `backend/` (FastAPI + SQLite + SQLAlchemy 2.x) + modular FreeLLMAPI adapter | Larger initial build, but cleanly satisfies "from scratch", FastAPI/SQLite source of truth, and protects the Lovable-linked repo | **Selected** (user confirmed) |
| **2. Connect frontend to external RK OS FastAPI backend** | Build frontend strictly against an existing external RK OS API | Blocked — no external repo, URL, or OpenAPI schema is present in this environment | Rejected |
| **3. Expand existing `rise-os` repo (Supabase)** | Keep TanStack Start + Supabase and add missing features + FreeLLMAPI adapter | Fastest, but violates "from scratch" and keeps Supabase instead of FastAPI/SQLite | Rejected |

---

## 5. Architecture & Tech Stack (Our Calls)

### Directory Layout
```
rise-os-app/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app, CORS, lifecycle init, health, routers
│   │   ├── config.py            # Pydantic settings from env (DB path, JWT secret, FreeLLMAPI, CORS)
│   │   ├── db.py                # SQLite engine (WAL mode, foreign keys ON), SessionLocal
│   │   ├── models.py            # SQLAlchemy 2.x declarative models
│   │   ├── schemas.py           # Pydantic v2 request/response schemas with strict validation
│   │   ├── security.py          # Password hashing (scrypt), JWT signing/verification, current_user dep
│   │   ├── seed.py              # Idempotent starter subjects, topics, question bank & curated GK seed
│   │   ├── services/
│   │   │   ├── analytics.py     # Productivity score, streaks, weak topics, daily/weekly/monthly reports
│   │   │   ├── ai_provider.py   # Modular LLM provider interface + FreeLLMAPI OpenAI-compatible client
│   │   │   ├── max_agent.py     # MAX AI system prompt, context builder & validated DB tool execution
│   │   │   └── timezone.py      # User-local date & range helpers
│   │   └── routers/
│   │       ├── auth.py          # register, login, logout, me, password change, delete account
│   │       ├── profile.py       # profile, targets, preferences, export JSON, reset user data
│   │       ├── dashboard.py     # aggregated Home payload & computed motivational insight
│   │       ├── routines.py      # tasks, routines, routine logs, habits, habit logs, goals, reminders
│   │       ├── learn.py         # subjects, topics, notes, revisions, study sessions, current affairs
│   │       ├── quizzes.py       # practice/daily/mock quiz generation, submission, results, question CRUD
│   │       ├── analytics.py     # daily/weekly/monthly reports, streaks, subject stats, insights
│   │       └── ai.py            # status, conversations, send message, summarize note, generate quiz
│   ├── tests/                   # pytest suite covering auth, CRUD, scoring, analytics & AI unconfigured state
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── index.html
│   ├── vite.config.ts           # Proxies /api -> http://127.0.0.1:8000 in dev
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── main.tsx
│       ├── index.css            # Tailwind v4 + iOS Liquid Glass tokens & utilities (light + dark)
│       ├── types/api.ts         # Shared TypeScript API contracts
│       ├── lib/
│       │   ├── api.ts           # Typed fetch wrapper (auth cookie/token, error normalization, timeouts)
│       │   ├── auth.tsx         # AuthProvider + route guard
│       │   ├── theme.tsx        # Light/Dark/System + glass intensity preference sync
│       │   ├── reminders.ts     # In-app reminder poller + optional Web Notification API
│       │   ├── format.ts        # Date/duration/score formatters
│       │   └── utils.ts         # Class merging helper
│       ├── components/
│       │   ├── layout/          # AppShell (floating glass bottom dock + desktop glass rail + top bar)
│       │   ├── ui/              # Reusable GlassCard, SurfaceCard, Button, Input, Select, Modal/Sheet, Tabs, Badge, ProgressRing, EmptyState, Skeleton, Toast
│       │   ├── routines/        # TaskDialog, RoutineDialog, HabitDialog, GoalDialog, CalendarScheduleView, ReminderDialog
│       │   ├── learn/           # SubjectDialog, TopicProgressCard, NoteEditorSheet, QuizRunner, MockResultView, RevisionPlanner, StudyTimerBar, CurrentAffairsView
│       │   └── charts/          # ProductivityChart, StudyHoursChart, HabitHeatmap, SubjectAccuracyChart
│       └── pages/
│           ├── AuthPage.tsx     # Sign in / Create account (clean Liquid Glass card)
│           ├── HomePage.tsx
│           ├── RoutinesPage.tsx
│           ├── LearnPage.tsx
│           ├── MaxAIPage.tsx
│           ├── ProgressPage.tsx
│           └── ProfilePage.tsx
├── scripts/
│   └── dev.sh                   # Starts FastAPI (8000) and Vite (5173) together cleanly
├── docs/superpowers/specs/
│   └── 2026-12-23-rise-os-design.md
└── README.md
```

### Key Architectural Decisions (Builder Calls)
- **Single-process SQLite** (`backend/data/rise_os.db`) with `PRAGMA journal_mode=WAL` and `PRAGMA foreign_keys=ON`. File ignored in git.
- **Session Auth:** `POST /api/auth/register` and `/api/auth/login` return user info and set an `HttpOnly`, `SameSite=Lax` JWT cookie (and also return `access_token` for optional API-client `Authorization: Bearer` usage). Frontend uses `credentials: "include"` so tokens are never persisted in `localStorage`. On a fresh database, registration works immediately — no default hardcoded credentials required. `SECRET_KEY` reads from env; for local dev only, generates an ephemeral warning-logged key if unset (or persists a random `.secret_key` file inside `backend/data/` with `0600` permissions so dev restarts don't invalidate logins).
- **Starter Knowledge Content vs. User Data:** On startup, `seed.py` idempotently seeds **shared read-only starter curriculum** (`is_system=True`): 4 core subjects (Quantitative Aptitude, Logical Reasoning, English, General Awareness) with topics, **60+ accurate, verified starter MCQs** across subjects/difficulties, and **12 curated evergreen/general-knowledge entries** clearly tagged `"Starter Reference"`. Users can also create/edit/delete their own subjects, topics, questions, notes, and GK bookmarks. **No user tasks, habits, goals, study sessions, or quiz attempts are ever pre-seeded** — new users start with real empty states.
- **Frontend Routing:** `react-router-dom` v7 (clean client-side routes: `/auth`, `/`, `/routines`, `/learn`, `/learn/quiz`, `/max`, `/progress`, `/profile`, with fallback redirect to `/`).
- **State & Caching:** `@tanstack/react-query` v5 for server-state fetching, mutations, optimistic toggles where safe, and targeted query invalidation whenever CRUD or MAX AI tool actions mutate data.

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
   - `topics`: `id`, `subject_id` (FK), `user_id` (nullable for system starter), `is_system` (bool), `name`, `description`, `mastery_status` (`not_started`|`learning`|`revising`|`mastered`)
   - `user_topic_progress`: `user_id`, `topic_id`, `mastery_status`, `confidence` (1–5), `last_studied_at`, `next_review_date`, `review_count` (PK: `user_id, topic_id`)
   - `notes`: `id`, `user_id`, `subject_id` (nullable), `topic_id` (nullable), `title`, `content` (Markdown/plain text), `tags` (JSON array), `pinned` (bool), `ai_summary` (nullable)
   - `revision_items`: `id`, `user_id`, `topic_id` (nullable), `note_id` (nullable), `title`, `scheduled_date`, `interval_days` (1, 3, 7, 14, 30), `ease_step`, `status` (`pending`|`completed`), `completed_at`
   - `study_sessions`: `id`, `user_id`, `subject_id` (nullable), `topic_id` (nullable), `session_type` (`focus`|`study`|`revision`|`mock`), `started_at`, `ended_at` (nullable when running), `duration_seconds`, `notes`
   - `current_affairs`: `id`, `user_id` (nullable for system starter), `is_system` (bool), `title`, `summary`, `category`, `published_date`, `source_label`
   - `current_affairs_state`: `user_id`, `article_id`, `is_read` (bool), `is_bookmarked` (bool), `read_at` (PK: `user_id, article_id`)
4. **quizzes & mocks**
   - `questions`: `id`, `user_id` (nullable for system starter), `is_system` (bool), `subject_id`, `topic_id`, `prompt`, `options` (JSON array of 4 strings), `correct_index` (0–3), `explanation`, `difficulty` (`easy`|`medium`|`hard`)
   - `quiz_attempts`: `id`, `user_id`, `mode` (`daily`|`practice`|`mock`), `subject_id` (nullable), `topic_id` (nullable), `difficulty` (nullable), `total_questions`, `correct_count`, `wrong_count`, `skipped_count`, `score`, `max_score`, `duration_seconds`, `started_at`, `completed_at`, `question_ids` (JSON array), `answers` (JSON map `{question_id: selected_index | null}`)
   - `question_history`: `id`, `user_id`, `attempt_id` (FK), `question_id` (FK), `selected_index` (nullable), `is_correct` (bool), `answered_at`
5. **MAX AI**
   - `ai_conversations`: `id`, `user_id`, `title`, `created_at`, `updated_at`
   - `ai_messages`: `id`, `conversation_id` (FK), `user_id`, `role` (`user`|`assistant`), `content`, `actions` (JSON array of verified tool execution records), `provider_meta` (JSON: model/status), `created_at`

---

## 7. Feature Specification (All 6 Sections)

### 1. Home — Daily Dashboard
- Personalized greeting (`Good morning/afternoon/evening, <Name>`) + live date/clock tick.
- **Daily Productivity Score (0–100):** Transparent formula computed server-side from today's real data:
  - Task completion vs. `daily_tasks_target` (or today's task count when >0): 35 pts
  - Habit completion vs. active habits (capped at `daily_habits_target`): 25 pts
  - Study minutes vs. `daily_study_minutes`: 25 pts
  - Quiz questions answered today vs. `daily_quiz_questions`: 15 pts
  - Formula breakdown shown in a clean popover/tooltip on tap so the score is never opaque.
- Today's tasks list with quick check-off and completion % bar.
- Today's habits strip with 1-tap toggle and active streak badge.
- Active priority goals (top 3 sorted by deadline/priority) with progress bar.
- Study progress today + live running **Focus Timer** control synced to `study_sessions`.
- **Quick Actions bar:** Add Task, Add Habit, Add Note, Start Focus, Ask MAX.
- **Daily Insight:** Deterministic, data-driven insight calculated from actual pending tasks, streak status, weakest topic, or remaining daily study target (no random fake quotes pretending to be AI).
- Upcoming activities & active reminders with dismiss/snooze.

### 2. Routines — Productivity Management
Sub-tabs (clean Liquid Glass segmented control): **Tasks · Routines · Habits · Goals · Calendar · Reminders**
- **Tasks:** Full CRUD, filter by status/priority/category/date (`Today`, `Overdue`, `Upcoming`, `All`), search, priority badge, deadline, category tag, quick complete.
- **Routines:** Full CRUD for daily/weekly/custom-day routines with ordered checklist items, daily checklist ticking saved to `routine_logs`, completion % badge, and "Generate today's task" shortcut.
- **Habits:** Full CRUD, 1-tap daily check-in, current & longest streak computed server-side, 28-day dot/heatmap completion history per habit, category & weekly target.
- **Goals:** Full CRUD for short-term and long-term goals, target/current numeric progress + interactive milestone checklist, deadline countdown, status (`Active`, `Completed`, `Archived`).
- **Calendar & Schedule:** Interactive month grid + selected-day timeline combining scheduled tasks, routines due that weekday, goal deadlines, and reminders.
- **Reminders:** Full CRUD for scheduled reminders, repeat rules (`none`/`daily`/`weekly`), overdue badge, mark dismissed / snooze (+15m / +1h / tomorrow), optional Web Notification API permission toggle.

### 3. Learn — Study Management
Sub-tabs: **Subjects · Notes · Practice · Current Affairs · Revision · Timer**
- **Subjects & Topics:** Browse starter + custom subjects, create/edit/delete custom subjects & topics, update topic mastery (`Not started`, `Learning`, `Revising`, `Mastered`) & confidence (1–5), see real question accuracy & study hours per topic/subject.
- **Notes:** Full CRUD with Markdown preview toggle, search, filter by subject/topic/tag, pin/unpin, **Summarize with MAX** button (calls `POST /api/ai/summarize-note`, honestly showing configuration error if FreeLLMAPI isn't set).
- **Practice / Daily Quiz / Mock Tests:**
  - **Daily Quiz:** 10 mixed questions (+2 correct, −0.5 wrong), timed (10 min), deterministic daily selection by date seed.
  - **Topic/Subject Practice:** Configurable count (5–30), subject/topic/difficulty filters, instant or submit-time explanation toggle.
  - **Full Mock Test:** 25 or 50 questions across all subjects, live countdown timer, question palette (Answered / Marked for Review / Unvisited), submit confirmation, full score & subject-wise accuracy breakdown + question review with explanations.
  - **Question Bank Manager:** Add/edit/delete custom MCQs (so users can build their own study bank).
  - **Generate Quiz with MAX:** Button that calls `POST /api/ai/generate-quiz` (real FreeLLMAPI only; honest unavailable state if unconfigured).
- **Current Affairs & GK:** Curated starter entries + full CRUD for adding personal GK items, category & search filter, read/unread & bookmark toggles.
- **Revision Planner:** Spaced-repetition queue (`1d -> 3d -> 7d -> 14d -> 30d`), create revision items from any topic or note, mark reviewed (advances interval & schedules next review date), overdue/due-today/upcoming buckets.
- **Study Timer & History:** Focus/Pomodoro (25/50/custom countdown) and Stopwatch mode, optional subject/topic link, session notes, persisted start/stop in `study_sessions` (survives page reload!), and full session history log with delete/edit note.

### 4. MAX AI — Modular FreeLLMAPI Integration
- Server-side `FreeLLMAPIProvider` in `backend/app/services/ai_provider.py`:
  - Env vars: `FREELLMAPI_BASE_URL` (e.g. any OpenAI-compatible base URL), `FREELLMAPI_API_KEY`, `FREELLMAPI_MODEL`, `FREELLMAPI_TIMEOUT_SECONDS` (default 45).
  - Uses standard `POST {base_url}/chat/completions` over `httpx` with strict timeouts and clear error mapping (`unconfigured`, `auth_error`, `rate_limited`, `timeout`, `upstream_error`).
  - `GET /api/ai/status` returns `{ configured: bool, provider: "FreeLLMAPI", model: string | null, base_url_set: bool, key_set: bool, message: string }` — **never** returns the key itself.
- **Honest Unconfigured UX:** When `configured === false`, MAX AI displays a clean Liquid Glass status banner clearly stating FreeLLMAPI is not configured, listing the exact environment variable names (`FREELLMAPI_BASE_URL`, `FREELLMAPI_API_KEY`, `FREELLMAPI_MODEL`), and disabling fabricated responses. Submitting a message when unconfigured returns HTTP `503` with a clear message and renders an error card (never a fake reply!). Existing conversation history remains readable/deletable.
- **When Configured — Verified Tool/Action Execution:**
  - Builds live prompt context from the user's real SQLite snapshot (today's tasks, overdue tasks, habits, goals, study hours, weak topics, targets).
  - Supports structured JSON action proposals (`create_task`, `complete_task`, `create_habit`, `complete_habit`, `create_goal`, `update_goal`, `create_revision`, `start_study_session`, `stop_study_session`) validated via Pydantic and executed against SQLite **only** when valid; returns verified `actions[]` badges so MAX never claims an action succeeded unless the DB write succeeded.
  - Quick prompt chips: *Plan my day*, *Analyze my weaknesses*, *Daily performance review*, *Create a study habit*, *Build a 7-day revision plan*.
  - Dedicated endpoints for Note Summarization (`POST /api/ai/summarize-note`) and Quiz Generation (`POST /api/ai/generate-quiz`, validates 4 options + `correct_index` before inserting into `questions`).
  - Full multi-conversation management (create, switch, rename, delete conversations).

### 5. Progress — Performance Analytics
- Timeframe switcher: **Daily · Weekly · Monthly** (segmented Liquid Glass track).
- KPI cards: Productivity Score Avg, Task Completion %, Habit Consistency %, Study Hours, Quiz Accuracy %, Active / Longest Streak.
- Recharts visualizations (wrapped in clean solid cards for legibility):
  - Productivity trend area/line chart
  - Study hours bar chart (by day & subject breakdown)
  - Habit consistency 28-day heatmap grid
  - Subject-wise quiz accuracy horizontal bars
  - Goal completion progress summary
  - Focus session type breakdown
- **Strengths, Weaknesses & Improvement Insights:** Computed deterministically from real DB records (topics ≥3 attempts ranked by accuracy, most/least consistent habits, overdue task load, study pace vs. daily target), with 1-tap CTAs (`Practice weak topic`, `Schedule revision`, `Ask MAX to review`). Clear empty states when insufficient data exists.

### 6. Profile — Personalization & Settings
- Editable personal info (name, bio, timezone).
- Custom daily targets (tasks/day, habits/day, study minutes/day, quiz questions/day).
- Appearance: Theme (**Light** default / **Dark** / **System**), Glass depth (**Standard** / **Subtle** / **Reduced**).
- Notification preferences: master reminders toggle, browser notification permission button + live status readout, daily review / quiz / study reminder times.
- **MAX AI Connection Status:** Live readout from `/api/ai/status` with Refresh Check button and setup docs (no secret values shown).
- Data management: Export all my data as JSON download, Reset my personal data (with confirmation modal), Delete account (with password confirmation modal).
- Privacy & Security: Change password (requires current password), Sign out button, honest explanation that data is stored locally in SQLite isolated by user account.

---

## 8. Liquid Glass Design System

- **Light-first palette:** Canvas `#f4f6fb` with very subtle ambient top-left/bottom-right cool sky & soft indigo radial washes; crisp solid/near-solid cards (`#ffffff` / `rgba(255,255,255,0.92)`); primary accent iOS System Blue `#007aff` (hover `#0066d6`); semantic emerald `#10b981`, amber `#f59e0b`, rose `#ef4444`, slate ink `#0f172a` / muted `#64748b`.
- **Dark mode palette:** Deep graphite-slate `#0b1120` (avoiding harsh pure black), elevated card `#141c2f`, crisp subtle specular borders `rgba(255,255,255,0.09)`, accessible ink `#f1f5f9` / muted `#94a3b8`.
- **Glass utilities:** `.glass-chrome`, `.glass-dock`, `.glass-sheet`, `.glass-pill` using `backdrop-filter: blur(22px) saturate(165%)`, subtle inner top highlight (`inset 0 1px 0 rgba(255,255,255,0.65)` in light mode), hairline border, and refined soft drop shadow. Respects `glass_mode` (`subtle`/`reduced`) and `prefers-reduced-transparency`.
- **Navigation chrome:**
  - Mobile (`< 1024px`): Floating glass bottom dock centered with safe-area padding (`env(safe-area-inset-bottom)`), 6 concise icons + labels (`Home`, `Routines`, `Learn`, `MAX`, `Progress`, `Profile`) with animated active glass pill.
  - Desktop (`>= 1024px`): Compact floating glass left rail (220px) + clean centered content container (`max-w-5xl`).
  - Top bar: Compact translucent sticky bar showing page title, live date/streak pill, active timer indicator (when running), and quick theme/notification trigger.
- **Accessibility & polish:** `>= 44px` tap targets on mobile, visible focus rings, `aria-label`s on icon buttons, keyboard-dismissible modals/sheets, smooth `150–220ms` cubic-bezier transitions respecting `prefers-reduced-motion`.

---

## 9. Verification Strategy

- **Backend tests (`pytest`):** Auth lifecycle & user isolation, CRUD for every domain entity, productivity score & streak math, quiz scoring (+2 / −0.5) & mock attempt persistence, spaced-repetition interval progression, analytics reports, JSON export, account deletion, and honest `503` unconfigured MAX AI behavior (plus mocked `httpx` unit test verifying `FreeLLMAPIProvider` request parsing & verified tool execution).
- **Frontend checks:** `tsc --noEmit`, `npm run build` (zero TypeScript or bundler errors).
- **Live end-to-end verification:** Launch both FastAPI (`8000`) and Vite (`5173`), verify API health, register a user and visually inspect all 6 sections (plus mobile `390x844` and dark mode toggle) in the browser subagent, checking for zero console errors, zero 404s, and working interactive flows.

---

## 10. Resolved Design Decisions (Builder Calls)

The following implementation details were settled to remove ambiguity before planning (user may adjust any of these during review):

1. **MAX AI Action Protocol & Execution:**
   - Validated mutations execute **automatically** during the chat turn (matching existing `rise-os` Max behavior) and return verified `actions[]` badges containing the committed DB record summary and ID (never claiming success if a write fails).
   - `FreeLLMAPIProvider` sends standard OpenAI-compatible `tools` / function-calling payloads when supported and falls back cleanly to strict fenced-JSON action parsing for OpenAI-compatible endpoints without native tool support. Responses use non-streaming JSON for reliable validation and badge rendering.
2. **Seeded Curriculum Domain (`seed.py`):**
   - Grounded in the existing `rise-os` **SSC CGL Tier-I** style taxonomy (Quantitative Aptitude, Logical Reasoning, English Comprehension, General Awareness) across `easy`, `medium`, and `hard` difficulties (60+ verified MCQs, 12 curated evergreen GK entries). All subjects, topics, questions, and GK items remain extensible with full user CRUD for any domain.
3. **Streak Definitions:**
   - **Per-habit streak:** Daily habits (`target_per_week == 7`) count consecutive completed days (anchored on today or yesterday so an incomplete morning doesn't reset a live streak). Flexible habits (`target_per_week < 7`) count consecutive Mon–Sun calendar weeks meeting `target_per_week` (displayed as `wk streak`).
   - **App-wide Active / Longest Streak:** Consecutive days with at least one meaningful action (completed task, completed habit, completed routine, study session `>= 5 min`, or completed quiz attempt), anchored on today or yesterday.
4. **Quiz Scoring, Mock Timing & Retake Rules:**
   - **Daily Quiz:** 10 questions, 10-minute countdown, `+2` correct / `−0.5` wrong / `0` skipped, **1 scored attempt per calendar day** (subsequent visits open review + explanations).
   - **Practice:** 5–30 configurable questions, untimed (elapsed timer shown), `+1` correct / `0` wrong, toggleable instant vs. submit-time explanations, freely repeatable.
   - **Full Mock Test:** 25 questions (15 min) or 50 questions (30 min), `+2` correct / `−0.5` wrong / `0` skipped, freely repeatable with full attempt history.
5. **Production Serving & Basic Hardening:**
   - Dev uses `scripts/dev.sh` (Vite `5173` proxying `/api` → FastAPI `8000`). Production build uses FastAPI serving `frontend/dist` same-origin (`scripts/start.sh`), eliminating cross-origin cookie issues.
   - Lightweight in-memory sliding-window rate limits guard `/api/auth/*` and `/api/ai/*` (protecting the server's FreeLLMAPI quota). Cookie `Secure` attribute is controlled via `COOKIE_SECURE` (`false` in local HTTP dev, `true` in HTTPS prod).
6. **"Reset my personal data" Scope:**
   - Confirmation modal offers two explicit scopes: **Reset Progress Only** (default: clears tasks, routines, habits, goals, reminders, study sessions, quiz attempts, revisions, AI chats while preserving notes & custom curriculum) and **Reset Everything** (wipes all user-owned rows including notes, custom subjects/topics, custom MCQs, and custom GK items; keeps login & preferences).
7. **Daily Productivity Score Formula (0–100, capped per component):**
   - Tasks (35 pts): `min(1, completed_tasks_today / max(1, daily_tasks_target)) * 35`
   - Habits (25 pts): `0` if 0 active habits, else `min(1, completed_habits_today / max(1, min(active_habits_count, daily_habits_target))) * 25`
   - Study (25 pts): `min(1, study_minutes_today / max(1, daily_study_minutes)) * 25`
   - Quiz (15 pts): `min(1, quiz_questions_answered_today / max(1, daily_quiz_questions)) * 15`
   - Rounded total `0..100` with exact numerator/denominator breakdown in a tap popover.
8. **`tasks.scheduled_date` vs. `tasks.due_date`:**
   - `scheduled_date` (defaults to today) places the task in **Home → Today**, **Routines → Today/Upcoming**, and **Calendar**.
   - `due_date` (optional) displays as a deadline badge.
   - **Overdue** = `status == 'pending'` and `(due_date ?? scheduled_date) < today`.

