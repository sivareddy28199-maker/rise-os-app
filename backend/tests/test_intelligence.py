from __future__ import annotations

import pytest

from app.main import app
from app.routers.intelligence import get_gemini_service


CSRF = {"X-Requested-With": "rise-os"}


class FakeGeminiService:
    name = "Google Gemini"
    model = "gemini-test-model"

    def __init__(self, *, configured: bool = True, json_responses: list | None = None, text_reply: str = "• Key point 1\n• Key point 2") -> None:
        self._configured = configured
        self._json_responses = list(json_responses or [])
        self._text_reply = text_reply
        self.json_calls = 0
        self.text_calls = 0

    @property
    def is_configured(self) -> bool:
        return self._configured

    def status_info(self) -> dict:
        if not self._configured:
            return {
                "configured": False,
                "provider": self.name,
                "model": None,
                "key_set": False,
                "missing_env": ["GEMINI_API_KEY"],
                "message": "Set GEMINI_API_KEY on the backend to enable smart quizzes, notes, and progress analysis.",
            }
        return {
            "configured": True,
            "provider": self.name,
            "model": self.model,
            "key_set": True,
            "missing_env": [],
            "message": f"Connected to {self.name} ({self.model}).",
        }

    async def complete_json(self, user_prompt: str, *, system_instruction: str | None = None, temperature: float = 0.3):
        self.json_calls += 1
        if not self._json_responses:
            raise AssertionError("Unexpected Gemini JSON call")
        return self._json_responses.pop(0), self.model

    async def complete_text(self, user_prompt: str, *, system_instruction: str | None = None, temperature: float = 0.3):
        self.text_calls += 1
        return self._text_reply, self.model

    async def check_connection(self) -> dict:
        return {
            "ok": self._configured,
            "configured": self._configured,
            "connected": self._configured,
            "provider": self.name,
            "model": self.model if self._configured else None,
            "latency_ms": 12 if self._configured else None,
            "message": "OK" if self._configured else "Missing key",
        }


def _register_and_login(client, email: str, password: str = "StrongPass123!"):
    res = client.post(
        "/api/auth/register",
        json={"name": "Test Learner", "email": email, "password": password, "timezone": "Asia/Kolkata"},
        headers=CSRF,
    )
    assert res.status_code == 201, res.text
    return res.json()


def test_old_max_ai_endpoints_removed(client):
    assert client.get("/api/ai/status").status_code == 404
    assert client.get("/api/ai/conversations").status_code == 404


def test_unconfigured_intelligence_is_honest(app_ctx):
    client = app_ctx["client"]
    app = app_ctx["app"]
    _register_and_login(client, "unconf@example.com")
    fake = FakeGeminiService(configured=False)
    app.dependency_overrides[get_gemini_service] = lambda: fake
    try:
        st = client.get("/api/intelligence/status")
        assert st.status_code == 200
        assert st.json()["configured"] is False
        assert "GEMINI_API_KEY" in st.json()["missing_env"]

        health = client.get("/api/intelligence/health")
        assert health.status_code == 200
        assert health.json()["connected"] is False

        daily = client.get("/api/intelligence/daily-quiz?auto=true")
        assert daily.status_code == 200
        assert daily.json()["configured"] is False
        assert daily.json()["today_quiz"] is None

        ana = client.get("/api/intelligence/progress-analysis?range=weekly&auto=true")
        assert ana.status_code == 200
        assert ana.json()["configured"] is False
        assert ana.json()["analysis"] is None
    finally:
        app.dependency_overrides.clear()


def test_daily_quiz_generate_dedup_start_and_isolation(app_ctx):
    client = app_ctx["client"]
    app = app_ctx["app"]
    _register_and_login(client, "quiz1@example.com")
    subjects = client.get("/api/learn/subjects").json()["subjects"]
    s0 = subjects[0]
    t0 = s0["topics"][0]

    # Save preferences
    pref_res = client.put(
        "/api/intelligence/preferences",
        json={"preferred_subject_ids": [s0["id"]], "preferred_difficulty": "medium", "daily_quiz_count": 3, "auto_generate_daily": True},
        headers=CSRF,
    )
    assert pref_res.status_code == 200
    assert pref_res.json()["preferences"]["daily_quiz_count"] == 3

    sample_batch = {
        "title": "Quant Warmup Set",
        "questions": [
            {
                "subject_id": s0["id"],
                "topic_id": t0["id"],
                "prompt": "What is 15% of 240 in a competitive exam drill?",
                "options": ["32", "36", "38", "40"],
                "correct_index": 1,
                "explanation": "0.15 * 240 = 36.",
                "difficulty": "medium",
            },
            {
                "subject_id": s0["id"],
                "topic_id": t0["id"],
                "prompt": "If a train covers 180 km in 3 hours, what is its average speed?",
                "options": ["50 km/h", "55 km/h", "60 km/h", "65 km/h"],
                "correct_index": 2,
                "explanation": "180 / 3 = 60 km/h.",
                "difficulty": "easy",
            },
            # Duplicate prompt inside same batch must be filtered out
            {
                "subject_id": s0["id"],
                "topic_id": t0["id"],
                "prompt": "What is 15% of 240 in a competitive exam drill?",
                "options": ["32", "36", "38", "40"],
                "correct_index": 1,
                "explanation": "Duplicate",
                "difficulty": "medium",
            },
        ],
    }
    fake = FakeGeminiService(configured=True, json_responses=[sample_batch])
    app.dependency_overrides[get_gemini_service] = lambda: fake
    try:
        # First call generates
        r1 = client.post("/api/intelligence/daily-quiz/generate", json={}, headers=CSRF)
        assert r1.status_code == 201, r1.text
        data1 = r1.json()
        assert data1["cached"] is False
        assert data1["quiz"]["question_count"] == 2
        assert fake.json_calls == 1
        quiz_id = data1["quiz"]["id"]

        # Second non-force call returns cached without invoking Gemini again
        r2 = client.post("/api/intelligence/daily-quiz/generate", json={}, headers=CSRF)
        assert r2.status_code == 201
        assert r2.json()["cached"] is True
        assert fake.json_calls == 1

        # Can launch attempt through existing quiz engine
        start_res = client.post(f"/api/intelligence/daily-quiz/{quiz_id}/start", headers=CSRF)
        assert start_res.status_code == 201
        assert start_res.json()["total_questions"] == 2

        # User isolation check
        client.post("/api/auth/logout", headers=CSRF)
        _register_and_login(client, "quiz2@example.com")
        other_start = client.post(f"/api/intelligence/daily-quiz/{quiz_id}/start", headers=CSRF)
        assert other_start.status_code == 404
    finally:
        app.dependency_overrides.clear()


def test_smart_note_generation_caching_and_progress_analysis(app_ctx):
    client = app_ctx["client"]
    app = app_ctx["app"]
    _register_and_login(client, "smart@example.com")
    subjects = client.get("/api/learn/subjects").json()["subjects"]
    s0 = subjects[0]
    t0 = s0["topics"][0]

    # Log a task so progress analysis has real activity
    t_res = client.post(
        "/api/tasks",
        json={"title": "Complete percentage practice", "priority": "high", "category": "study"},
        headers=CSRF,
    )
    assert t_res.status_code == 201

    note_payload = {
        "title": "Percentages Quick Guide",
        "summary": "Core fraction-to-percent conversions and successive change rules.",
        "key_concepts": ["x% of y equals y% of x", "Successive change = a + b + ab/100"],
        "examples": ["20% increase then 20% decrease gives -4% net change"],
        "important_points": ["Always verify the base value before computing percentage difference"],
        "revision_summary": ["1/8 = 12.5%", "1/6 = 16.67%"],
        "tags": ["quant", "percentages"],
    }
    analysis_payload = {
        "summary": "Steady start with one planned study task logged.",
        "strengths": [{"title": "Clear Planning", "detail": "Created a high-priority study task."}],
        "weak_areas": [{"title": "No Quiz Data Yet", "detail": "Complete a daily quiz to measure accuracy.", "action": "Take today's quiz"}],
        "actionable_improvements": ["Complete today's task", "Log 25 minutes of focus study", "Attempt a 10-question quiz"],
        "focus_next": "Finish percentage practice and take a quick quiz.",
    }

    fake = FakeGeminiService(configured=True, json_responses=[note_payload, analysis_payload])
    app.dependency_overrides[get_gemini_service] = lambda: fake
    try:
        n1 = client.post(
            "/api/intelligence/smart-notes/generate",
            json={"subject_id": s0["id"], "topic_id": t0["id"]},
            headers=CSRF,
        )
        assert n1.status_code == 201, n1.text
        assert n1.json()["cached"] is False
        note = n1.json()["note"]
        assert note["is_ai_generated"] is True
        assert "smart-note" in note["tags"]
        assert note["structured_content"]["key_concepts"]

        # Re-request same topic -> served from saved cache
        n2 = client.post(
            "/api/intelligence/smart-notes/generate",
            json={"subject_id": s0["id"], "topic_id": t0["id"]},
            headers=CSRF,
        )
        assert n2.status_code == 201
        assert n2.json()["cached"] is True
        assert fake.json_calls == 1

        # Also appears in normal /api/learn/notes list
        notes_list = client.get("/api/learn/notes").json()["notes"]
        assert any(x["id"] == note["id"] and x["is_ai_generated"] for x in notes_list)

        # Progress analysis caches by date + data fingerprint
        a1 = client.get("/api/intelligence/progress-analysis?range=weekly&auto=true")
        assert a1.status_code == 200
        assert a1.json()["analysis"]["cached"] is False
        assert fake.json_calls == 2

        a2 = client.get("/api/intelligence/progress-analysis?range=weekly&auto=true")
        assert a2.status_code == 200
        assert a2.json()["analysis"]["cached"] is True
        assert fake.json_calls == 2

        # Summarize existing note works
        sum_res = client.post(f"/api/intelligence/smart-notes/{note['id']}/summarize", headers=CSRF)
        assert sum_res.status_code == 200
        assert "Key point 1" in sum_res.json()["summary_preview"]
        assert fake.text_calls == 1
    finally:
        app.dependency_overrides.clear()


def test_home_ai_insights_honest_states_and_caching(app_ctx):
    client = app_ctx["client"]
    app = app_ctx["app"]
    _register_and_login(client, "home_insights@example.com")

    # 1. Empty user -> honest needs_data state, zero Gemini call
    fake_empty = FakeGeminiService(configured=True, json_responses=[])
    app.dependency_overrides[get_gemini_service] = lambda: fake_empty
    try:
        r_empty = client.get("/api/intelligence/home-insights?auto=true")
        assert r_empty.status_code == 200
        assert r_empty.json()["needs_data"] is True
        assert r_empty.json()["insights"] == []
        assert fake_empty.json_calls == 0
    finally:
        app.dependency_overrides.clear()

    # 2. Add real activity
    t_res = client.post(
        "/api/tasks",
        json={"title": "Finish reasoning mock", "priority": "high", "category": "study"},
        headers=CSRF,
    )
    assert t_res.status_code == 201

    # 3. Unconfigured Gemini -> honest unconfigured message, no fake quote
    fake_off = FakeGeminiService(configured=False)
    app.dependency_overrides[get_gemini_service] = lambda: fake_off
    try:
        r_off = client.get("/api/intelligence/home-insights?auto=true")
        assert r_off.status_code == 200
        assert r_off.json()["configured"] is False
        assert r_off.json()["insights"] == []
    finally:
        app.dependency_overrides.clear()

    # 4. Configured Gemini -> generates, validates categories, caches, and supports force refresh
    first_batch = {
        "insights": [
            {
                "category": "Performance",
                "message": "Nice work—you have 1 high-priority study task lined up today!",
                "tone": "neutral",
                "highlights": [
                    "You planned a clear high-priority task for today.",
                    "Starting with one focused priority keeps momentum high.",
                ],
                "improvements": [
                    "One thing you're overlooking: schedule a 25-minute focus block to finish it early."
                ],
            },
            {
                "category": "InvalidCategory",
                "message": "Great progress getting organized—keep your momentum going!",
                "tone": "attention",
                "highlights": ["Your task list is focused and uncluttered."],
                "improvements": ["A small shift to try: add a habit to pair with daily study."],
            },
        ]
    }
    second_batch = {
        "insights": [
            {
                "category": "Consistency",
                "message": "Fresh observation after manual refresh based on your current tasks.",
                "tone": "positive",
                "highlights": ["You checked back in to review your progress."],
                "improvements": ["Complete today's planned task to build your streak."],
            }
        ]
    }
    fake_on = FakeGeminiService(configured=True, json_responses=[first_batch, second_batch])
    app.dependency_overrides[get_gemini_service] = lambda: fake_on
    try:
        g1 = client.get("/api/intelligence/home-insights?auto=true")
        assert g1.status_code == 200, g1.text
        d1 = g1.json()
        assert d1["cached"] is False
        assert len(d1["insights"]) == 2
        assert d1["insights"][0]["category"] == "Performance"
        assert len(d1["insights"][0]["highlights"]) == 2
        assert len(d1["insights"][0]["improvements"]) == 1
        # Unknown category falls back cleanly to Recommendation
        assert d1["insights"][1]["category"] == "Recommendation"
        assert fake_on.json_calls == 1

        # Second Home visit serves cache -> zero extra Gemini calls
        g2 = client.get("/api/intelligence/home-insights?auto=true")
        assert g2.status_code == 200
        assert g2.json()["cached"] is True
        assert fake_on.json_calls == 1

        # Explicit refresh bypasses cache
        g3 = client.post("/api/intelligence/home-insights/refresh", headers=CSRF)
        assert g3.status_code == 200
        assert g3.json()["cached"] is False
        assert g3.json()["insights"][0]["category"] == "Consistency"
        assert fake_on.json_calls == 2
    finally:
        app.dependency_overrides.clear()
