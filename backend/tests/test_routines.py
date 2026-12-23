from __future__ import annotations

from app.services.analytics import compute_habit_streaks
from app.services.timezone import add_days, user_today
from tests.conftest import auth_headers, register_and_login


def test_tasks_crud_overdue_and_cross_user_isolation(client):
    _, tok_a = register_and_login(client, "ra@example.com", "User A")
    _, tok_b = register_and_login(client, "rb@example.com", "User B")
    today = user_today("Asia/Kolkata")
    yesterday = add_days(today, -1)

    # Create today task and overdue task (due_date in past overrides scheduled_date today)
    t1 = client.post(
        "/api/tasks",
        json={"title": "Quant mock review", "scheduled_date": today, "priority": "high", "category": "study"},
        headers=auth_headers(tok_a),
    )
    assert t1.status_code == 201
    t1_id = t1.json()["id"]

    t2 = client.post(
        "/api/tasks",
        json={"title": "Past due task", "scheduled_date": today, "due_date": yesterday},
        headers=auth_headers(tok_a),
    )
    assert t2.status_code == 201
    assert t2.json()["is_overdue"] is True

    overdue = client.get("/api/tasks?bucket=overdue", headers=auth_headers(tok_a)).json()["tasks"]
    assert len(overdue) == 1
    assert overdue[0]["title"] == "Past due task"

    # Cross-user isolation: User B gets 404 on User A's task
    assert client.patch(f"/api/tasks/{t1_id}", json={"status": "completed"}, headers=auth_headers(tok_b)).status_code == 404
    assert client.delete(f"/api/tasks/{t1_id}", headers=auth_headers(tok_b)).status_code == 404

    # Complete and delete
    done = client.patch(f"/api/tasks/{t1_id}", json={"status": "completed"}, headers=auth_headers(tok_a))
    assert done.status_code == 200
    assert done.json()["status"] == "completed"
    assert done.json()["completed_at"] is not None

    assert client.delete(f"/api/tasks/{t1_id}", headers=auth_headers(tok_a)).status_code == 200


def test_routines_checklist_and_to_task(client):
    _, tok = register_and_login(client, "rout@example.com", "R User")
    r = client.post(
        "/api/routines",
        json={
            "title": "Morning Warmup",
            "frequency": "daily",
            "time_of_day": "06:30",
            "duration_minutes": 45,
            "checklist_items": ["Vocab 20 words", "Mental math 10 min"],
        },
        headers=auth_headers(tok),
    )
    assert r.status_code == 201
    rid = r.json()["id"]

    # Partial check
    l1 = client.post(f"/api/routines/{rid}/log", json={"checked_items": [0]}, headers=auth_headers(tok)).json()
    assert l1["completed"] is False
    assert l1["progress_pct"] == 50

    # Complete check
    l2 = client.post(f"/api/routines/{rid}/log", json={"checked_items": [0, 1]}, headers=auth_headers(tok)).json()
    assert l2["completed"] is True
    assert l2["progress_pct"] == 100

    # Convert to task
    t = client.post(f"/api/routines/{rid}/to-task", headers=auth_headers(tok))
    assert t.status_code == 201
    assert t.json()["source"] == "routine"


def test_habit_streaks_daily_and_weekly():
    today = "2026-12-23"  # Wednesday
    # Daily streak anchored yesterday still alive
    cur, best, unit = compute_habit_streaks({"2026-12-20", "2026-12-21", "2026-12-22"}, 7, today)
    assert (cur, best, unit) == (3, 3, "days")

    # Flexible 3/week habit: Mon-Sun 2026-12-14..20 (3 done) and 2026-12-21..27 (3 done)
    cur_w, best_w, unit_w = compute_habit_streaks(
        {"2026-12-14", "2026-12-16", "2026-12-18", "2026-12-21", "2026-12-22", "2026-12-23"},
        3,
        today,
    )
    assert (cur_w, best_w, unit_w) == (2, 2, "weeks")


def test_habits_goals_calendar_reminders_flow(client):
    _, tok_a = register_and_login(client, "flow@example.com", "Flow User")
    _, tok_b = register_and_login(client, "flowb@example.com", "Other User")
    today = user_today("Asia/Kolkata")

    # Habit toggle
    h = client.post("/api/habits", json={"name": "Read 20 pages", "target_per_week": 7}, headers=auth_headers(tok_a)).json()
    tog = client.post(f"/api/habits/{h['id']}/toggle", json={}, headers=auth_headers(tok_a)).json()
    assert tog["completed"] is True
    assert tog["current_streak"] == 1
    assert client.post(f"/api/habits/{h['id']}/toggle", json={}, headers=auth_headers(tok_b)).status_code == 404

    # Goal auto-complete when reaching target
    g = client.post(
        "/api/goals",
        json={"title": "Finish Algebra", "target_value": 10, "current_value": 5, "unit": "sets", "deadline": today},
        headers=auth_headers(tok_a),
    ).json()
    assert g["status"] == "active"
    g_done = client.patch(f"/api/goals/{g['id']}", json={"current_value": 10}, headers=auth_headers(tok_a)).json()
    assert g_done["status"] == "completed"
    assert g_done["progress_pct"] == 100

    # Calendar includes goal deadline
    cal = client.get(f"/api/calendar?month={today[:7]}", headers=auth_headers(tok_a))
    assert cal.status_code == 200
    assert len(cal.json()["days"][today]["goals"]) == 1

    # Reminder create & snooze
    rem = client.post(
        "/api/reminders",
        json={"title": "Evening revision", "remind_at": f"{today}T12:00:00Z"},
        headers=auth_headers(tok_a),
    ).json()
    sn = client.post(f"/api/reminders/{rem['id']}/snooze", json={"minutes": 30}, headers=auth_headers(tok_a))
    assert sn.status_code == 200
    assert client.delete(f"/api/reminders/{rem['id']}", headers=auth_headers(tok_b)).status_code == 404
