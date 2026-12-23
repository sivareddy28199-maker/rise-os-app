from __future__ import annotations

from app.services.analytics import compute_daily_score
from app.services.timezone import user_today
from tests.conftest import auth_headers, register_and_login


def test_mock_100_draws_25_per_subject_no_duplicates_and_scores_plus2_minus05(client):
    _, tok = register_and_login(client, "mock@example.com", "Mock User")

    start = client.post("/api/quizzes/start", json={"mode": "mock_100"}, headers=auth_headers(tok))
    assert start.status_code == 201, start.text
    attempt = start.json()
    assert attempt["total_questions"] == 100
    assert attempt["time_limit_seconds"] == 3600
    assert attempt["max_score"] == 200.0

    # Verify exact 25 unique questions per core subject
    qs = attempt["questions"]
    assert len({q["id"] for q in qs}) == 100
    counts: dict[str, int] = {}
    for q in qs:
        counts[q["subject_short_name"]] = counts.get(q["subject_short_name"], 0) + 1
        assert "correct_index" not in q  # never leak answer before submit
    assert counts == {"Quant": 25, "Reasoning": 25, "English": 25, "GA": 25}

    # Fetch answer key via admin-free question bank endpoint for exact score verification
    bank = {
        q["id"]: q["correct_index"]
        for q in client.get("/api/quizzes/questions?limit=200", headers=auth_headers(tok)).json()["questions"]
    }
    answers = {}
    # Answer first 10 correct (+20), next 4 wrong (-2), leave 86 skipped (0) => expected 18.0
    for i, q in enumerate(qs):
        if i < 10:
            answers[q["id"]] = bank[q["id"]]
        elif i < 14:
            answers[q["id"]] = (bank[q["id"]] + 1) % 4

    sub = client.post(
        f"/api/quizzes/attempts/{attempt['id']}/submit",
        json={"answers": answers, "marked_review": [qs[0]["id"]], "duration_seconds": 1200},
        headers=auth_headers(tok),
    )
    assert sub.status_code == 200
    done = sub.json()
    assert done["correct_count"] == 10
    assert done["wrong_count"] == 4
    assert done["skipped_count"] == 86
    assert done["score"] == 18.0
    assert len(done["section_breakdown"]) == 4
    assert done["questions"][0]["correct_index"] == bank[qs[0]["id"]]


def test_daily_quiz_locked_to_one_scored_attempt_per_ist_day(client):
    _, tok = register_and_login(client, "daily@example.com", "Daily User")

    s1 = client.post("/api/quizzes/start", json={"mode": "daily"}, headers=auth_headers(tok)).json()
    assert s1["total_questions"] == 10
    assert s1["time_limit_seconds"] == 600
    client.post(
        f"/api/quizzes/attempts/{s1['id']}/submit",
        json={"answers": {}, "duration_seconds": 60},
        headers=auth_headers(tok),
    )

    # Starting again on same day returns the already completed attempt (no second scored attempt)
    s2 = client.post("/api/quizzes/start", json={"mode": "daily"}, headers=auth_headers(tok)).json()
    assert s2["id"] == s1["id"]
    assert s2["completed_at"] is not None

    status = client.get("/api/quizzes/daily-status", headers=auth_headers(tok)).json()
    assert status["completed"] is True


def test_practice_scoring_plus1_zero_and_deleted_custom_question_review(client):
    _, tok = register_and_login(client, "prac@example.com", "Prac User")
    subjects = client.get("/api/learn/subjects", headers=auth_headers(tok)).json()["subjects"]
    quant = next(s for s in subjects if s["slug"] == "quant")
    topic_id = quant["topics"][0]["id"]

    # Create a custom question and practice it
    cq = client.post(
        "/api/quizzes/questions",
        json={
            "subject_id": quant["id"],
            "topic_id": topic_id,
            "prompt": "Custom unique test Q: 2 + 2 = ?",
            "options": ["3", "4", "5", "6"],
            "correct_index": 1,
            "explanation": "Basic addition.",
            "difficulty": "easy",
        },
        headers=auth_headers(tok),
    ).json()

    att = client.post(
        "/api/quizzes/start",
        json={"mode": "practice", "subject_id": quant["id"], "topic_id": topic_id, "count": 15},
        headers=auth_headers(tok),
    ).json()
    assert any(q["id"] == cq["id"] for q in att["questions"])

    # Mid-exam save progress
    sp = client.post(
        f"/api/quizzes/attempts/{att['id']}/save-progress",
        json={"answers": {cq["id"]: 1}, "marked_review": [cq["id"]], "duration_seconds": 30},
        headers=auth_headers(tok),
    )
    assert sp.status_code == 200

    # Submit practice (+1 / 0)
    sub = client.post(
        f"/api/quizzes/attempts/{att['id']}/submit",
        json={"answers": {cq["id"]: 1}, "duration_seconds": 45},
        headers=auth_headers(tok),
    ).json()
    assert sub["score"] == 1.0  # 1 right, rest skipped, no negative marking

    # Delete custom question — review must still succeed cleanly
    assert client.delete(f"/api/quizzes/questions/{cq['id']}", headers=auth_headers(tok)).status_code == 200
    review = client.get(f"/api/quizzes/attempts/{att['id']}", headers=auth_headers(tok))
    assert review.status_code == 200
    removed = [q for q in review.json()["questions"] if q["id"] == cq["id"]][0]
    assert removed["deleted"] is True


def test_static_gk_and_current_affairs_strictly_separated(client):
    _, tok = register_and_login(client, "ca@example.com", "CA User")
    static_res = client.get("/api/learn/articles?content_type=static_gk", headers=auth_headers(tok)).json()
    live_res = client.get("/api/learn/articles?content_type=current_affairs", headers=auth_headers(tok)).json()
    assert len(static_res["articles"]) == 16
    assert all("Static Reference" in a["source_label"] for a in static_res["articles"])
    assert live_res["articles"] == []

    # User adds own current affairs item — does NOT leak into static_gk
    added = client.post(
        "/api/learn/articles",
        json={
            "content_type": "current_affairs",
            "title": "My Personal Current Affairs Entry",
            "summary": "Budget highlights summary.",
            "category": "Economy",
            "source_label": "The Hindu",
        },
        headers=auth_headers(tok),
    )
    assert added.status_code == 201
    assert len(client.get("/api/learn/articles?content_type=current_affairs", headers=auth_headers(tok)).json()["articles"]) == 1
    assert len(client.get("/api/learn/articles?content_type=static_gk", headers=auth_headers(tok)).json()["articles"]) == 16


def test_revision_spaced_repetition_and_study_timer(client):
    _, tok = register_and_login(client, "rev@example.com", "Rev User")
    today = user_today("Asia/Kolkata")
    rev = client.post("/api/learn/revisions", json={"title": "Trigonometry identities"}, headers=auth_headers(tok)).json()
    assert rev["interval_days"] == 1
    done = client.post(f"/api/learn/revisions/{rev['id']}/complete", headers=auth_headers(tok)).json()
    assert done["next_revision"]["interval_days"] == 3
    assert done["next_revision"]["scheduled_date"] > today

    # Timer start/stop
    s = client.post("/api/learn/sessions/start", json={"session_type": "focus"}, headers=auth_headers(tok)).json()
    assert s["ended_at"] is None
    active = client.get("/api/learn/sessions/active", headers=auth_headers(tok)).json()["session"]
    assert active["id"] == s["id"]
    stopped = client.post(
        f"/api/learn/sessions/{s['id']}/stop",
        json={"duration_seconds_override": 1500, "notes": "Focused algebra"},
        headers=auth_headers(tok),
    ).json()
    assert stopped["duration_seconds"] == 1500
    assert stopped["ended_at"] is not None


def test_productivity_score_formula_capped_and_empty_day_zero():
    empty = compute_daily_score(
        completed_tasks=0,
        daily_tasks_target=5,
        completed_habits=0,
        active_habits_count=0,
        daily_habits_target=3,
        study_minutes=0,
        daily_study_minutes=120,
        quiz_questions_answered=0,
        daily_quiz_questions=10,
    )
    assert empty["score"] == 0

    capped = compute_daily_score(
        completed_tasks=100,
        daily_tasks_target=5,
        completed_habits=10,
        active_habits_count=3,
        daily_habits_target=3,
        study_minutes=500,
        daily_study_minutes=120,
        quiz_questions_answered=99,
        daily_quiz_questions=10,
    )
    assert capped["score"] == 100


def test_dashboard_and_analytics_endpoints(client):
    _, tok_a = register_and_login(client, "an@example.com", "AN User")
    _, tok_b = register_and_login(client, "anb@example.com", "AN Other")
    dash = client.get("/api/dashboard", headers=auth_headers(tok_a))
    assert dash.status_code == 200
    assert dash.json()["productivity_score"] == 0  # real empty state

    rep = client.get("/api/analytics?range=monthly", headers=auth_headers(tok_a))
    assert rep.status_code == 200
    assert rep.json()["days"] == 30
    assert len(rep.json()["habit_heatmap"]) == 28

    # Cross-user check on note creation/read
    n = client.post("/api/learn/notes", json={"title": "Private note", "content": "x"}, headers=auth_headers(tok_a)).json()
    assert client.delete(f"/api/learn/notes/{n['id']}", headers=auth_headers(tok_b)).status_code == 404
