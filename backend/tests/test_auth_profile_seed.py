from __future__ import annotations

from app.models import CurrentAffairsEntry, Note, Question, Subject, Task
from app.seed import seed_system_data
from tests.conftest import auth_headers, register_and_login


def test_register_login_me_logout_flow(client):
    user, token = register_and_login(client, "alice@example.com", "Alice Rao")
    assert user["email"] == "alice@example.com"
    assert user["avatar_initials"] == "AR"
    assert "password_hash" not in user

    # Duplicate email rejected
    dup = client.post(
        "/api/auth/register",
        json={"name": "Alice 2", "email": "ALICE@example.com", "password": "AnotherPass123!"},
    )
    assert dup.status_code == 409

    # Wrong password rejected
    bad = client.post("/api/auth/login", json={"email": "alice@example.com", "password": "wrong"})
    assert bad.status_code == 401

    # Valid /me with Bearer
    me = client.get("/api/auth/me", headers=auth_headers(token))
    assert me.status_code == 200
    assert me.json()["user"]["email"] == "alice@example.com"
    assert me.json()["targets"]["daily_study_minutes"] == 120

    # Logout clears cookie
    out = client.post("/api/auth/logout")
    assert out.status_code == 200


def test_csrf_header_required_for_cookie_mutations(client):
    register_and_login(client, "csrf@example.com", "CSRF User")
    # Cookie is automatically stored on TestClient; omit X-Requested-With header
    res = client.put("/api/profile", json={"bio": "Should fail without CSRF header"})
    assert res.status_code == 403

    res_ok = client.put(
        "/api/profile",
        json={"bio": "Allowed with CSRF header"},
        headers={"X-Requested-With": "rise-os"},
    )
    assert res_ok.status_code == 200
    assert res_ok.json()["user"]["bio"] == "Allowed with CSRF header"


def test_seed_is_idempotent_with_120_unique_mcqs_and_separated_gk(app_ctx):
    SessionLocal = app_ctx["SessionLocal"]
    with SessionLocal() as db:
        seed_system_data(db)
        seed_system_data(db)  # second run must be idempotent

        subjects = db.query(Subject).filter(Subject.is_system.is_(True)).all()
        assert len(subjects) == 4
        for s in subjects:
            q_count = db.query(Question).filter(Question.subject_id == s.id, Question.is_system.is_(True)).count()
            assert q_count == 30, f"Expected 30 MCQs for {s.slug}, got {q_count}"

        prompts = [q.prompt for q in db.query(Question).filter(Question.is_system.is_(True)).all()]
        assert len(prompts) == 120
        assert len(set(prompts)) == 120

        static_gk = db.query(CurrentAffairsEntry).filter(CurrentAffairsEntry.content_type == "static_gk").count()
        live_ca = db.query(CurrentAffairsEntry).filter(CurrentAffairsEntry.content_type == "current_affairs").count()
        assert static_gk == 16
        assert live_ca == 0
        assert db.query(Task).count() == 0


def test_export_excludes_password_hash_and_isolates_users(app_ctx, client):
    user_a, tok_a = register_and_login(client, "usera@example.com", "User A")
    _, tok_b = register_and_login(client, "userb@example.com", "User B")

    with app_ctx["SessionLocal"]() as db:
        db.add(Note(user_id=user_a["id"], title="A Private Note", content="Secret A"))
        db.commit()

    exp_a = client.get("/api/profile/export", headers=auth_headers(tok_a))
    assert exp_a.status_code == 200
    assert "password_hash" not in exp_a.text
    assert len(exp_a.json()["notes"]) == 1

    exp_b = client.get("/api/profile/export", headers=auth_headers(tok_b))
    assert exp_b.status_code == 200
    assert exp_b.json()["notes"] == []


def test_reset_progress_only_keeps_notes_and_everything_clears_notes(app_ctx, client):
    user, tok = register_and_login(client, "reset@example.com", "Reset User")
    with app_ctx["SessionLocal"]() as db:
        db.add(Task(user_id=user["id"], title="Study", scheduled_date="2026-12-23"))
        db.add(Note(user_id=user["id"], title="Keep Note", content="Important"))
        db.commit()

    # Bad confirm text rejected
    bad = client.post(
        "/api/profile/reset",
        json={"scope": "progress_only", "confirm_text": "nope"},
        headers=auth_headers(tok),
    )
    assert bad.status_code == 400

    # Progress only removes tasks but keeps notes
    r1 = client.post(
        "/api/profile/reset",
        json={"scope": "progress_only", "confirm_text": "RESET"},
        headers=auth_headers(tok),
    )
    assert r1.status_code == 200
    exp1 = client.get("/api/profile/export", headers=auth_headers(tok)).json()
    assert exp1["tasks"] == []
    assert len(exp1["notes"]) == 1

    # Everything clears notes too
    r2 = client.post(
        "/api/profile/reset",
        json={"scope": "everything", "confirm_text": "RESET"},
        headers=auth_headers(tok),
    )
    assert r2.status_code == 200
    exp2 = client.get("/api/profile/export", headers=auth_headers(tok)).json()
    assert exp2["notes"] == []


def test_change_password_and_delete_account(client):
    _, tok = register_and_login(client, "del@example.com", "Del User", "InitialPass123!")

    wrong = client.post(
        "/api/auth/change-password",
        json={"current_password": "wrong", "new_password": "NewPassword456!"},
        headers=auth_headers(tok),
    )
    assert wrong.status_code == 400

    ok = client.post(
        "/api/auth/change-password",
        json={"current_password": "InitialPass123!", "new_password": "NewPassword456!"},
        headers=auth_headers(tok),
    )
    assert ok.status_code == 200

    login_new = client.post("/api/auth/login", json={"email": "del@example.com", "password": "NewPassword456!"})
    assert login_new.status_code == 200
    new_tok = login_new.json()["access_token"]

    del_res = client.request(
        "DELETE",
        "/api/auth/account",
        json={"password": "NewPassword456!"},
        headers=auth_headers(new_tok),
    )
    assert del_res.status_code == 200
    assert client.get("/api/auth/me", headers=auth_headers(new_tok)).status_code == 401
