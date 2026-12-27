from __future__ import annotations

import json

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db import get_db
from app.models import (
    AIConversation,
    AIMessage,
    AIPendingAction,
    Note,
    Subject,
    Topic,
    User,
)
from app.schemas import (
    ChatRequest,
    ConversationCreate,
    ConversationUpdate,
    GenerateQuizRequest,
    SummarizeNoteRequest,
)
from app.security import client_ip, get_current_user, rate_limiter
from app.services.ai_provider import AIProviderError, GeminiProvider, LLMProvider
from app.services.max_agent import (
    ALLOWED_ACTION_TOOLS,
    build_system_prompt,
    create_pending_actions,
    execute_confirmed_action,
)
from app.services.timezone import utc_now_iso

router = APIRouter(prefix="/api/ai", tags=["ai"])


def get_ai_provider(settings: Settings = Depends(get_settings)) -> LLMProvider:
    return GeminiProvider(settings)


def _action_out(a: AIPendingAction) -> dict:
    return {
        "id": a.id,
        "conversation_id": a.conversation_id,
        "message_id": a.message_id,
        "action_type": a.action_type,
        "risk_level": a.risk_level,
        "summary": a.summary,
        "payload": a.payload,
        "status": a.status,
        "result_detail": a.result_detail,
        "resolved_at": a.resolved_at,
        "created_at": a.created_at,
    }


def _msg_out(m: AIMessage, actions: list[AIPendingAction]) -> dict:
    return {
        "id": m.id,
        "conversation_id": m.conversation_id,
        "role": m.role,
        "content": m.content,
        "provider_meta": m.provider_meta or {},
        "pending_actions": [_action_out(a) for a in actions],
        "created_at": m.created_at,
    }


@router.get("/status")
def ai_status(provider: LLMProvider = Depends(get_ai_provider)):
    return provider.status_info()


@router.get("/models")
async def ai_models(
    refresh: bool = False,
    _user: User = Depends(get_current_user),
    provider: LLMProvider = Depends(get_ai_provider),
):
    """Dynamically retrieve all chat-capable models available to the configured API key."""
    try:
        return await provider.list_models(force_refresh=refresh)
    except AIProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@router.get("/health")
async def ai_health(
    request: Request,
    user: User = Depends(get_current_user),
    provider: LLMProvider = Depends(get_ai_provider),
    settings: Settings = Depends(get_settings),
):
    """Live connectivity check against Google Gemini without exposing GEMINI_API_KEY."""
    from fastapi.responses import JSONResponse

    rate_limiter.check(f"ai-health:{user.id}:{client_ip(request)}", min(settings.rate_limit_ai_per_min, 10))
    result = await provider.check_connection()
    if result["ok"]:
        return result
    http_status = 503 if not result["configured"] else result.pop("status_code", 502)
    return JSONResponse(status_code=http_status, content=result)


@router.get("/conversations")
def list_conversations(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    # Never display empty conversations with zero messages in chat history
    has_messages = (
        db.query(AIMessage.id)
        .filter(AIMessage.conversation_id == AIConversation.id, AIMessage.user_id == user.id)
        .exists()
    )
    convs = (
        db.query(AIConversation)
        .filter(AIConversation.user_id == user.id, has_messages)
        .order_by(AIConversation.updated_at.desc())
        .all()
    )
    return {
        "conversations": [
            {
                "id": c.id,
                "title": c.title,
                "created_at": c.created_at,
                "updated_at": c.updated_at,
            }
            for c in convs
        ]
    }


@router.post("/conversations", status_code=status.HTTP_201_CREATED)
def create_conversation(
    payload: ConversationCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    conv = AIConversation(user_id=user.id, title=payload.title.strip())
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return {"id": conv.id, "title": conv.title, "created_at": conv.created_at, "updated_at": conv.updated_at}


@router.patch("/conversations/{conv_id}")
def rename_conversation(
    conv_id: str,
    payload: ConversationUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    conv = db.query(AIConversation).filter(AIConversation.id == conv_id, AIConversation.user_id == user.id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    conv.title = payload.title.strip()
    db.commit()
    return {"ok": True, "id": conv.id, "title": conv.title}


@router.delete("/conversations/{conv_id}")
def delete_conversation(
    conv_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    conv = db.query(AIConversation).filter(AIConversation.id == conv_id, AIConversation.user_id == user.id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    db.delete(conv)
    db.commit()
    return {"ok": True}


@router.get("/conversations/{conv_id}")
def get_conversation(conv_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    conv = db.query(AIConversation).filter(AIConversation.id == conv_id, AIConversation.user_id == user.id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    messages = (
        db.query(AIMessage)
        .filter(AIMessage.conversation_id == conv.id, AIMessage.user_id == user.id)
        .order_by(AIMessage.created_at.asc())
        .all()
    )
    actions_by_msg: dict[str, list[AIPendingAction]] = {}
    for act in (
        db.query(AIPendingAction)
        .filter(AIPendingAction.conversation_id == conv.id, AIPendingAction.user_id == user.id)
        .order_by(AIPendingAction.created_at.asc())
        .all()
    ):
        actions_by_msg.setdefault(act.message_id, []).append(act)

    return {
        "conversation": {"id": conv.id, "title": conv.title, "created_at": conv.created_at, "updated_at": conv.updated_at},
        "messages": [_msg_out(m, actions_by_msg.get(m.id, [])) for m in messages],
    }


@router.post("/conversations/{conv_id}/chat")
async def chat_with_max(
    conv_id: str,
    payload: ChatRequest,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    provider: LLMProvider = Depends(get_ai_provider),
    settings: Settings = Depends(get_settings),
):
    rate_limiter.check(f"ai:{user.id}:{client_ip(request)}", settings.rate_limit_ai_per_min)
    conv = db.query(AIConversation).filter(AIConversation.id == conv_id, AIConversation.user_id == user.id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")

    # Dynamically validate optional model selection against models available for this API key
    active_provider = provider
    if payload.model and isinstance(provider, GeminiProvider):
        requested_model = payload.model.strip()
        catalog = await provider.list_models(force_refresh=False)
        valid_ids = {m["id"] for m in catalog.get("models", [])}
        if valid_ids and requested_model not in valid_ids:
            raise HTTPException(
                status_code=400,
                detail=f"Model '{requested_model}' is not available for the configured API key.",
            )
        override_settings = settings.model_copy(update={"gemini_model": requested_model})
        active_provider = GeminiProvider(override_settings)

    # Fail honestly before persisting fake turns when provider is not configured
    st = active_provider.status_info()
    if not st["configured"]:
        raise HTTPException(status_code=503, detail=st["message"])

    history = (
        db.query(AIMessage)
        .filter(AIMessage.conversation_id == conv.id, AIMessage.user_id == user.id)
        .order_by(AIMessage.created_at.asc())
        .all()
    )
    sys_prompt = build_system_prompt(db, user)
    if payload.effort == "Quick":
        sys_prompt += "\n\nResponse style: Keep the reply concise (2–4 bullet points or 2 short sentences)."
    elif payload.effort == "Deep":
        sys_prompt += (
            "\n\nResponse style: Give a thorough, structured, step-by-step explanation with examples "
            "and practical tips where helpful."
        )
    llm_messages = [{"role": "system", "content": sys_prompt}]
    for m in history[-16:]:
        llm_messages.append({"role": m.role, "content": m.content})
    llm_messages.append({"role": "user", "content": payload.message.strip()})

    try:
        result = await active_provider.complete(llm_messages, tools=ALLOWED_ACTION_TOOLS, temperature=0.3)
    except AIProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    user_msg = AIMessage(
        conversation_id=conv.id,
        user_id=user.id,
        role="user",
        content=payload.message.strip(),
        provider_meta={},
    )
    db.add(user_msg)
    if conv.title == "New Conversation":
        conv.title = payload.message.strip()[:56]
    conv.updated_at = utc_now_iso()

    assistant_content = result.content.strip()
    if not assistant_content and result.tool_calls:
        assistant_content = "I prepared the action(s) below. Nothing has been saved yet — please review and confirm."

    assistant_msg = AIMessage(
        conversation_id=conv.id,
        user_id=user.id,
        role="assistant",
        content=assistant_content or "I could not generate a response. Please try rephrasing.",
        provider_meta={"provider": result.provider, "model": result.model},
    )
    db.add(assistant_msg)
    db.flush()

    pending_actions = create_pending_actions(db, user, conv.id, assistant_msg.id, result.tool_calls)
    db.commit()
    db.refresh(user_msg)
    db.refresh(assistant_msg)
    for pa in pending_actions:
        db.refresh(pa)

    return {
        "user_message": _msg_out(user_msg, []),
        "assistant_message": _msg_out(assistant_msg, pending_actions),
    }


@router.post("/actions/{action_id}/confirm")
def confirm_action(action_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    action = (
        db.query(AIPendingAction)
        .filter(AIPendingAction.id == action_id, AIPendingAction.user_id == user.id)
        .first()
    )
    if not action:
        raise HTTPException(status_code=404, detail="Pending action not found.")
    if action.status != "pending":
        raise HTTPException(status_code=409, detail=f"Action is already {action.status}.")

    try:
        detail = execute_confirmed_action(db, user, action)
        action.status = "confirmed"
        action.result_detail = detail
        action.resolved_at = utc_now_iso()
        db.commit()
        db.refresh(action)
        return _action_out(action)
    except ValueError as exc:
        db.rollback()
        # Re-fetch cleanly to record honest failure status
        action = db.query(AIPendingAction).filter(AIPendingAction.id == action_id, AIPendingAction.user_id == user.id).first()
        if action:
            action.status = "failed"
            action.result_detail = {"error": str(exc)}
            action.resolved_at = utc_now_iso()
            db.commit()
            db.refresh(action)
            return _action_out(action)
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail="Could not execute action safely.") from exc


@router.post("/actions/{action_id}/reject")
def reject_action(action_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    action = (
        db.query(AIPendingAction)
        .filter(AIPendingAction.id == action_id, AIPendingAction.user_id == user.id)
        .first()
    )
    if not action:
        raise HTTPException(status_code=404, detail="Pending action not found.")
    if action.status != "pending":
        raise HTTPException(status_code=409, detail=f"Action is already {action.status}.")
    action.status = "rejected"
    action.result_detail = {"message": "Cancelled by user — no database changes were made."}
    action.resolved_at = utc_now_iso()
    db.commit()
    db.refresh(action)
    return _action_out(action)


@router.post("/summarize-note")
async def summarize_note(
    payload: SummarizeNoteRequest,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    provider: LLMProvider = Depends(get_ai_provider),
    settings: Settings = Depends(get_settings),
):
    rate_limiter.check(f"ai:{user.id}:{client_ip(request)}", settings.rate_limit_ai_per_min)
    st = provider.status_info()
    if not st["configured"]:
        raise HTTPException(status_code=503, detail=st["message"])

    note = db.query(Note).filter(Note.id == payload.note_id, Note.user_id == user.id).first()
    if not note:
        raise HTTPException(status_code=404, detail="Note not found.")

    messages = [
        {"role": "system", "content": "Summarize the student's study note into 3–6 crisp bullet points in plain English for quick SSC CGL revision."},
        {"role": "user", "content": f"Title: {note.title}\n\n{note.content[:12000]}"},
    ]
    try:
        result = await provider.complete(messages, temperature=0.2)
    except AIProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    # Return preview only; frontend saves via PATCH /api/learn/notes/{id} after user approval
    return {"note_id": note.id, "summary_preview": result.content, "model": result.model}


@router.post("/generate-quiz")
async def generate_quiz(
    payload: GenerateQuizRequest,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    provider: LLMProvider = Depends(get_ai_provider),
    settings: Settings = Depends(get_settings),
):
    rate_limiter.check(f"ai:{user.id}:{client_ip(request)}", settings.rate_limit_ai_per_min)
    st = provider.status_info()
    if not st["configured"]:
        raise HTTPException(status_code=503, detail=st["message"])

    subj = (
        db.query(Subject)
        .filter(Subject.id == payload.subject_id, (Subject.is_system.is_(True)) | (Subject.user_id == user.id))
        .first()
    )
    if not subj:
        raise HTTPException(status_code=404, detail="Subject not found.")

    topic = None
    if payload.topic_id:
        topic = (
            db.query(Topic)
            .filter(Topic.id == payload.topic_id, (Topic.is_system.is_(True)) | (Topic.user_id == user.id))
            .first()
        )
    if not topic:
        topic = (
            db.query(Topic)
            .filter(Topic.subject_id == subj.id, (Topic.is_system.is_(True)) | (Topic.user_id == user.id))
            .first()
        )
    if not topic:
        raise HTTPException(status_code=400, detail="Selected subject has no topics yet.")

    prompt = (
        f"Generate exactly {payload.count} accurate SSC CGL Tier-I MCQs in English "
        f"for Subject: {subj.name}, Topic: {topic.name}, Difficulty: {payload.difficulty}.\n"
        'Return ONLY a JSON array where each element has: '
        '{"prompt": "...", "options": ["A", "B", "C", "D"], "correct_index": 0, "explanation": "..."}.'
    )
    try:
        result = await provider.complete(
            [{"role": "system", "content": "Output valid JSON only."}, {"role": "user", "content": prompt}],
            temperature=0.3,
        )
    except AIProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    raw = result.content.strip()
    if raw.startswith("```"):
        raw = raw.strip("`").removeprefix("json").strip()
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=502, detail="AI returned invalid quiz JSON. Please try again.") from exc

    valid_questions = []
    if isinstance(parsed, list):
        for item in parsed:
            if not isinstance(item, dict):
                continue
            opts = item.get("options")
            ci = item.get("correct_index")
            pr = item.get("prompt")
            if (
                isinstance(pr, str)
                and pr.strip()
                and isinstance(opts, list)
                and len(opts) == 4
                and all(isinstance(o, str) and o.strip() for o in opts)
                and isinstance(ci, int)
                and 0 <= ci <= 3
            ):
                valid_questions.append(
                    {
                        "subject_id": subj.id,
                        "topic_id": topic.id,
                        "prompt": pr.strip(),
                        "options": [o.strip() for o in opts],
                        "correct_index": ci,
                        "explanation": str(item.get("explanation") or "").strip(),
                        "difficulty": payload.difficulty,
                    }
                )

    if not valid_questions:
        raise HTTPException(status_code=502, detail="No valid 4-option MCQs were returned by the AI provider.")
    return {"questions_preview": valid_questions, "model": result.model}
