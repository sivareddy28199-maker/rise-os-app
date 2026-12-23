from __future__ import annotations

from types import SimpleNamespace

import pytest

from app.config import Settings
from app.routers.ai import get_ai_provider
from app.services.ai_provider import (
    GeminiProvider,
    LLMResult,
    ProposedToolCall,
    _build_interaction_payload,
    _to_gemini_tool_declarations,
    extract_fenced_actions,
)
from tests.conftest import auth_headers, register_and_login


class FakeConfiguredProvider:
    name = "Google Gemini (Mock)"

    def __init__(self, reply: str, tool_calls: list[ProposedToolCall] | None = None):
        self.reply = reply
        self.tool_calls = tool_calls or []

    def status_info(self) -> dict:
        return {
            "configured": True,
            "provider": self.name,
            "model": "gemini-4-hydrogen",
            "key_set": True,
            "missing_env": [],
            "recommended_models": ["gemini-4-hydrogen", "gemini-3.5-flash-lite"],
            "message": "Connected (test).",
        }

    async def complete(self, messages, tools=None, temperature=0.3) -> LLMResult:
        return LLMResult(content=self.reply, tool_calls=self.tool_calls, model="gemini-4-hydrogen", provider=self.name)

    async def check_connection(self) -> dict:
        return {
            "ok": True,
            "configured": True,
            "connected": True,
            "provider": self.name,
            "model": "gemini-4-hydrogen",
            "latency_ms": 12,
            "reply_preview": "OK",
            "message": "Connected (test).",
        }


def test_ai_status_never_leaks_api_key_and_unconfigured_returns_503(client):
    _, tok = register_and_login(client, "ai0@example.com", "AI Zero")
    st = client.get("/api/ai/status", headers=auth_headers(tok))
    assert st.status_code == 200
    body = st.json()
    assert body["configured"] is False
    assert body["provider"] == "Google Gemini"
    assert "GEMINI_API_KEY" in body["missing_env"]
    assert "api_key" not in body

    health = client.get("/api/ai/health", headers=auth_headers(tok))
    assert health.status_code == 503
    hbody = health.json()
    assert hbody["ok"] is False
    assert hbody["configured"] is False
    assert hbody["connected"] is False
    assert hbody["error_code"] == "unconfigured"
    assert "api_key" not in hbody

    conv = client.post("/api/ai/conversations", json={"title": "Test"}, headers=auth_headers(tok)).json()
    chat = client.post(
        f"/api/ai/conversations/{conv['id']}/chat",
        json={"message": "Plan my day"},
        headers=auth_headers(tok),
    )
    assert chat.status_code == 503
    assert "GEMINI_API_KEY" in chat.json()["detail"]


def test_ai_health_requires_auth_and_reports_connected_without_key(app_ctx, client):
    assert client.get("/api/ai/health").status_code == 401

    _, tok = register_and_login(client, "aihealth@example.com", "AI Health")
    app = app_ctx["app"]
    app.dependency_overrides[get_ai_provider] = lambda: FakeConfiguredProvider(reply="OK")
    try:
        res = client.get("/api/ai/health", headers=auth_headers(tok))
        assert res.status_code == 200
        body = res.json()
        assert body["ok"] is True
        assert body["connected"] is True
        assert body["model"] == "gemini-4-hydrogen"
        assert "api_key" not in body
        assert "GEMINI_API_KEY" not in str(body)
    finally:
        app.dependency_overrides.clear()


def test_gemini_payload_and_tool_declaration_conversion():
    system_inst, steps = _build_interaction_payload(
        [
            {"role": "system", "content": "Be helpful."},
            {"role": "user", "content": "Hi"},
            {"role": "assistant", "content": "Hello!"},
        ]
    )
    assert system_inst == "Be helpful."
    assert steps == [
        {"type": "user_input", "content": [{"type": "text", "text": "Hi"}]},
        {"type": "model_output", "content": [{"type": "text", "text": "Hello!"}]},
    ]

    decls = _to_gemini_tool_declarations(
        [
            {
                "type": "function",
                "function": {
                    "name": "create_task",
                    "description": "Create task",
                    "parameters": {"type": "object", "properties": {"title": {"type": "string"}}},
                },
            }
        ]
    )
    assert decls == [
        {
            "type": "function",
            "name": "create_task",
            "description": "Create task",
            "parameters": {"type": "object", "properties": {"title": {"type": "string"}}},
        }
    ]


@pytest.mark.anyio
async def test_gemini_provider_parses_interactions_output_and_function_call(monkeypatch):
    import google.genai as genai_mod

    captured = {}

    class FakeInteractions:
        def create(self, **kwargs):
            captured.update(kwargs)
            return SimpleNamespace(
                model="gemini-4-hydrogen",
                output_text="Prepared your task confirmation card.",
                steps=[
                    SimpleNamespace(
                        type="function_call",
                        name="create_task",
                        arguments={"title": "Mock test review", "priority": "high"},
                    )
                ],
            )

    class FakeClient:
        def __init__(self, api_key, http_options=None):
            captured["api_key"] = api_key
            captured["http_options"] = http_options
            self.interactions = FakeInteractions()

    monkeypatch.setattr(genai_mod, "Client", FakeClient)

    settings = Settings(gemini_api_key="test-key-xyz", gemini_model="gemini-4-hydrogen")
    provider = GeminiProvider(settings)
    assert provider.is_configured is True

    res = await provider.complete(
        [
            {"role": "system", "content": "You are MAX."},
            {"role": "user", "content": "Add mock test review task"},
        ],
        tools=[{"type": "function", "function": {"name": "create_task", "description": "Add", "parameters": {"type": "object"}}}],
    )
    assert captured["api_key"] == "test-key-xyz"
    assert captured["model"] == "gemini-4-hydrogen"
    assert captured["store"] is False
    assert captured["system_instruction"] == "You are MAX."
    assert res.content == "Prepared your task confirmation card."
    assert len(res.tool_calls) == 1
    assert res.tool_calls[0].name == "create_task"
    assert res.tool_calls[0].args == {"title": "Mock test review", "priority": "high"}


def test_chat_proposes_pending_actions_without_mutating_db_then_confirm_and_reject(app_ctx, client):
    _, tok_a = register_and_login(client, "aia@example.com", "AI Alice")
    _, tok_b = register_and_login(client, "aib@example.com", "AI Bob")
    app = app_ctx["app"]

    manual_task = client.post(
        "/api/tasks",
        json={"title": "Keep This Important Task"},
        headers=auth_headers(tok_a),
    ).json()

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

        tasks_before = client.get("/api/tasks", headers=auth_headers(tok_a)).json()["tasks"]
        assert len(tasks_before) == 1
        assert tasks_before[0]["id"] == manual_task["id"]

        assert client.post(f"/api/ai/actions/{create_act['id']}/confirm", headers=auth_headers(tok_b)).status_code == 404
        assert client.post(f"/api/ai/actions/{delete_act['id']}/reject", headers=auth_headers(tok_b)).status_code == 404

        rej = client.post(f"/api/ai/actions/{delete_act['id']}/reject", headers=auth_headers(tok_a))
        assert rej.status_code == 200
        assert rej.json()["status"] == "rejected"

        conf = client.post(f"/api/ai/actions/{create_act['id']}/confirm", headers=auth_headers(tok_a))
        assert conf.status_code == 200
        assert conf.json()["status"] == "confirmed"
        assert conf.json()["result_detail"]["record_id"]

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
        assert len(res.json()["questions_preview"]) == 1
    finally:
        app.dependency_overrides.clear()
