from __future__ import annotations

from app.routers.ai import get_ai_provider
from app.services.ai_provider import LLMResult, ProposedToolCall, extract_fenced_actions
from tests.conftest import auth_headers, register_and_login


class FakeConfiguredProvider:
    name = "FreeLLMAPI-Mock"

    def __init__(self, reply: str, tool_calls: list[ProposedToolCall] | None = None):
        self.reply = reply
        self.tool_calls = tool_calls or []

    def status_info(self) -> dict:
        return {
            "configured": True,
            "provider": self.name,
            "model": "test-model",
            "base_url_set": True,
            "key_set": True,
            "missing_env": [],
            "message": "Connected (test).",
        }

    async def complete(self, messages, tools=None, temperature=0.3) -> LLMResult:
        return LLMResult(content=self.reply, tool_calls=self.tool_calls, model="test-model", provider=self.name)


def test_ai_status_never_leaks_api_key_and_unconfigured_returns_503(client):
    _, tok = register_and_login(client, "ai0@example.com", "AI Zero")
    st = client.get("/api/ai/status", headers=auth_headers(tok))
    assert st.status_code == 200
    body = st.json()
    assert body["configured"] is False
    assert "FREELLMAPI_API_KEY" in body["missing_env"]
    assert "api_key" not in body

    conv = client.post("/api/ai/conversations", json={"title": "Test"}, headers=auth_headers(tok)).json()
    chat = client.post(
        f"/api/ai/conversations/{conv['id']}/chat",
        json={"message": "Plan my day"},
        headers=auth_headers(tok),
    )
    assert chat.status_code == 503


def test_chat_proposes_pending_actions_without_mutating_db_then_confirm_and_reject(app_ctx, client):
    _, tok_a = register_and_login(client, "aia@example.com", "AI Alice")
    _, tok_b = register_and_login(client, "aib@example.com", "AI Bob")
    app = app_ctx["app"]

    # First create a task manually so we can test destructive delete confirmation & rejection
    manual_task = client.post(
        "/api/tasks",
        json={"title": "Keep This Important Task"},
        headers=auth_headers(tok_a),
    ).json()

    # Override provider with mocked tool proposals
    app.dependency_overrides[get_ai_provider] = lambda: FakeConfiguredProvider(
        reply="I prepared confirmation cards below. Nothing is saved yet.",
        tool_calls=[
            ProposedToolCall(name="create_task", args={"title": "Revise Polity Art 32", "priority": "high"}),
            ProposedToolCall(name="delete_task", args={"title": "Keep This Important Task"}),
        ],
    )
    try:
        conv = client.post("/api/ai/conversations", json={}, headers=auth_headers(tok_a)).json()
        res = client.post(
            f"/api/ai/conversations/{conv['id']}/chat",
            json={"message": "Add Polity revision and delete my important task"},
            headers=auth_headers(tok_a),
        )
        assert res.status_code == 200, res.text
        pending = res.json()["assistant_message"]["pending_actions"]
        assert len(pending) == 2

        create_act = next(a for a in pending if a["action_type"] == "create_task")
        delete_act = next(a for a in pending if a["action_type"] == "delete_task")
        assert create_act["risk_level"] == "normal"
        assert delete_act["risk_level"] == "destructive"

        # DB must NOT have been mutated yet!
        tasks_before = client.get("/api/tasks", headers=auth_headers(tok_a)).json()["tasks"]
        assert len(tasks_before) == 1
        assert tasks_before[0]["id"] == manual_task["id"]

        # Cross-user cannot confirm or reject Alice's pending action
        assert client.post(f"/api/ai/actions/{create_act['id']}/confirm", headers=auth_headers(tok_b)).status_code == 404
        assert client.post(f"/api/ai/actions/{delete_act['id']}/reject", headers=auth_headers(tok_b)).status_code == 404

        # Reject destructive delete — task stays intact!
        rej = client.post(f"/api/ai/actions/{delete_act['id']}/reject", headers=auth_headers(tok_a))
        assert rej.status_code == 200
        assert rej.json()["status"] == "rejected"

        # Confirm create_task — task is committed and record ID returned!
        conf = client.post(f"/api/ai/actions/{create_act['id']}/confirm", headers=auth_headers(tok_a))
        assert conf.status_code == 200
        assert conf.json()["status"] == "confirmed"
        assert conf.json()["result_detail"]["record_id"]

        # Double-confirm returns 409
        assert client.post(f"/api/ai/actions/{create_act['id']}/confirm", headers=auth_headers(tok_a)).status_code == 409

        tasks_after = client.get("/api/tasks", headers=auth_headers(tok_a)).json()["tasks"]
        titles = {t["title"] for t in tasks_after}
        assert titles == {"Keep This Important Task", "Revise Polity Art 32"}
    finally:
        app.dependency_overrides.clear()


def test_confirm_fails_cleanly_when_target_already_deleted(app_ctx, client):
    _, tok = register_and_login(client, "stale@example.com", "Stale User")
    app = app_ctx["app"]
    task = client.post("/api/tasks", json={"title": "Vanishing Task"}, headers=auth_headers(tok)).json()

    app.dependency_overrides[get_ai_provider] = lambda: FakeConfiguredProvider(
        reply="Please confirm completing this task.",
        tool_calls=[ProposedToolCall(name="complete_task", args={"title": "Vanishing Task"})],
    )
    try:
        conv = client.post("/api/ai/conversations", json={}, headers=auth_headers(tok)).json()
        res = client.post(
            f"/api/ai/conversations/{conv['id']}/chat",
            json={"message": "Complete vanishing task"},
            headers=auth_headers(tok),
        ).json()
        act_id = res["assistant_message"]["pending_actions"][0]["id"]

        # Delete the task before user hits Confirm
        client.delete(f"/api/tasks/{task['id']}", headers=auth_headers(tok))
        conf = client.post(f"/api/ai/actions/{act_id}/confirm", headers=auth_headers(tok))
        assert conf.status_code == 200
        assert conf.json()["status"] == "failed"
        assert "No pending task" in conf.json()["result_detail"]["error"]
    finally:
        app.dependency_overrides.clear()


def test_fenced_json_fallback_parser():
    raw = 'Sure, I prepared this.\n```rise_actions\n{"actions": [{"name": "create_habit", "args": {"name": "Walk 30 min"}}]}\n```'
    clean, calls = extract_fenced_actions(raw)
    assert "rise_actions" not in clean
    assert len(calls) == 1
    assert calls[0].name == "create_habit"
    assert calls[0].args["name"] == "Walk 30 min"


def test_generate_quiz_validation_preview(app_ctx, client):
    _, tok = register_and_login(client, "qgen@example.com", "QGen User")
    app = app_ctx["app"]
    subj = client.get("/api/learn/subjects", headers=auth_headers(tok)).json()["subjects"][0]

    app.dependency_overrides[get_ai_provider] = lambda: FakeConfiguredProvider(
        reply='[{"prompt": "What is 10% of 200?", "options": ["10", "20", "30", "40"], "correct_index": 1, "explanation": "200 * 0.1 = 20"}, {"prompt": "Bad Q", "options": ["Only 2", "Opts"], "correct_index": 0}]'
    )
    try:
        res = client.post(
            "/api/ai/generate-quiz",
            json={"subject_id": subj["id"], "difficulty": "easy", "count": 2},
            headers=auth_headers(tok),
        )
        assert res.status_code == 200
        # Invalid 2-option MCQ filtered out; only valid 4-option MCQ kept
        assert len(res.json()["questions_preview"]) == 1
    finally:
        app.dependency_overrides.clear()
