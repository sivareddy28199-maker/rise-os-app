from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models import GeneratedDailyQuiz, Note, Subject, User
from app.routers.quizzes import _build_attempt_detail
from app.schemas import DailyQuizGenerateRequest, LearningPreferencesUpdate, SmartNoteGenerateRequest
from app.security import get_current_user, rate_limiter
from app.services.ai_provider import AIProviderError, GeminiService
from app.services.intelligence import (
    analyze_progress,
    generate_daily_quiz,
    generate_smart_note,
    get_or_create_preferences,
    serialize_generated_quiz,
    serialize_note_out,
    serialize_preferences,
    start_generated_quiz_attempt,
    summarize_existing_note,
)
from app.services.timezone import user_today

router = APIRouter(prefix="/api/intelligence", tags=["intelligence"])


def _check_intel_limit(user_id: str) -> None:
    rate_limiter.check(f"intel:{user_id}", limit=get_settings().rate_limit_ai_per_min, window_seconds=60)


def get_gemini_service() -> GeminiService:
    return GeminiService(get_settings())


@router.get("/status")
def get_intelligence_status(
    _user: User = Depends(get_current_user),
    service: GeminiService = Depends(get_gemini_service),
):
    return service.status_info()


@router.get("/health")
async def get_intelligence_health(
    user: User = Depends(get_current_user),
    service: GeminiService = Depends(get_gemini_service),
):
    """Test the Gemini connection without exposing the API key (auth + rate-limited)."""
    rate_limiter.check(f"intel-health:{user.id}", limit=5, window_seconds=60)
    return await service.check_connection()


@router.get("/preferences")
def get_preferences(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    prefs = get_or_create_preferences(db, user)
    return {"preferences": serialize_preferences(prefs)}


@router.put("/preferences")
def update_preferences(
    payload: LearningPreferencesUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    prefs = get_or_create_preferences(db, user)
    data = payload.model_dump(exclude_unset=True)
    if "preferred_subject_ids" in data and data["preferred_subject_ids"] is not None:
        visible_ids = {
            row[0]
            for row in db.query(Subject.id)
            .filter((Subject.is_system.is_(True)) | (Subject.user_id == user.id))
            .all()
        }
        prefs.preferred_subject_ids = [sid for sid in data["preferred_subject_ids"] if sid in visible_ids]
    if "preferred_difficulty" in data and data["preferred_difficulty"] is not None:
        prefs.preferred_difficulty = data["preferred_difficulty"]
    if "daily_quiz_count" in data and data["daily_quiz_count"] is not None:
        prefs.daily_quiz_count = data["daily_quiz_count"]
    if "auto_generate_daily" in data and data["auto_generate_daily"] is not None:
        prefs.auto_generate_daily = data["auto_generate_daily"]
    db.commit()
    db.refresh(prefs)
    return {"preferences": serialize_preferences(prefs)}


# ---------------------------------------------------------------------------
# Daily Quizzes
# ---------------------------------------------------------------------------
@router.get("/daily-quiz")
async def get_daily_quiz(
    auto: bool = Query(default=False),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    service: GeminiService = Depends(get_gemini_service),
):
    today = user_today(user.timezone)
    prefs = get_or_create_preferences(db, user)
    subjects = (
        db.query(Subject)
        .filter((Subject.is_system.is_(True)) | (Subject.user_id == user.id))
        .all()
    )
    subj_map = {s.id: s for s in subjects}

    today_quiz = (
        db.query(GeneratedDailyQuiz)
        .filter(GeneratedDailyQuiz.user_id == user.id, GeneratedDailyQuiz.quiz_date == today)
        .order_by(GeneratedDailyQuiz.created_at.desc())
        .first()
    )

    gen_error: str | None = None
    if not today_quiz and auto and prefs.auto_generate_daily and service.is_configured:
        try:
            _check_intel_limit(user.id)
            result = await generate_daily_quiz(db, user, service, force=False, is_auto=True)
            if result.get("quiz"):
                today_quiz = (
                    db.query(GeneratedDailyQuiz)
                    .filter(GeneratedDailyQuiz.id == result["quiz"]["id"])
                    .first()
                )
        except AIProviderError as exc:
            gen_error = exc.message
        except HTTPException:
            gen_error = "Daily quiz auto-generation paused briefly. Try again shortly."

    history_rows = (
        db.query(GeneratedDailyQuiz)
        .filter(GeneratedDailyQuiz.user_id == user.id)
        .order_by(GeneratedDailyQuiz.created_at.desc())
        .limit(15)
        .all()
    )

    return {
        "today": today,
        "configured": service.is_configured,
        "status": service.status_info(),
        "preferences": serialize_preferences(prefs),
        "today_quiz": serialize_generated_quiz(today_quiz, subj_map) if today_quiz else None,
        "history": [serialize_generated_quiz(q, subj_map) for q in history_rows],
        "error": gen_error,
    }


@router.post("/daily-quiz/generate", status_code=status.HTTP_201_CREATED)
async def create_daily_quiz(
    payload: DailyQuizGenerateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    service: GeminiService = Depends(get_gemini_service),
):
    _check_intel_limit(user.id)
    try:
        return await generate_daily_quiz(
            db,
            user,
            service,
            subject_ids=payload.subject_ids,
            difficulty=payload.difficulty,
            count=payload.count,
            force=payload.force,
            is_auto=False,
        )
    except AIProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@router.post("/daily-quiz/{quiz_id}/start", status_code=status.HTTP_201_CREATED)
def start_daily_quiz(
    quiz_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    attempt = start_generated_quiz_attempt(db, user, quiz_id)
    return _build_attempt_detail(db, attempt, user.id)


@router.delete("/daily-quiz/{quiz_id}")
def delete_daily_quiz(
    quiz_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    quiz = (
        db.query(GeneratedDailyQuiz)
        .filter(GeneratedDailyQuiz.id == quiz_id, GeneratedDailyQuiz.user_id == user.id)
        .first()
    )
    if not quiz:
        raise HTTPException(status_code=404, detail="Generated quiz not found.")
    db.delete(quiz)
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Smart Notes
# ---------------------------------------------------------------------------
@router.get("/smart-notes")
def list_smart_notes(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    service: GeminiService = Depends(get_gemini_service),
):
    rows = (
        db.query(Note)
        .filter(Note.user_id == user.id, Note.is_ai_generated.is_(True))
        .order_by(Note.updated_at.desc())
        .limit(50)
        .all()
    )
    return {
        "configured": service.is_configured,
        "notes": [serialize_note_out(n) for n in rows],
    }


@router.post("/smart-notes/generate", status_code=status.HTTP_201_CREATED)
async def create_smart_note(
    payload: SmartNoteGenerateRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    service: GeminiService = Depends(get_gemini_service),
):
    _check_intel_limit(user.id)
    try:
        return await generate_smart_note(
            db,
            user,
            service,
            subject_id=payload.subject_id,
            topic_id=payload.topic_id,
            custom_topic=payload.custom_topic,
            force=payload.force,
        )
    except AIProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@router.post("/smart-notes/{note_id}/summarize")
async def summarize_note_endpoint(
    note_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    service: GeminiService = Depends(get_gemini_service),
):
    _check_intel_limit(user.id)
    try:
        return await summarize_existing_note(db, user, service, note_id)
    except AIProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


# ---------------------------------------------------------------------------
# Progress Analysis
# ---------------------------------------------------------------------------
@router.get("/progress-analysis")
async def get_progress_analysis(
    range_key: str = Query(default="weekly", alias="range"),
    auto: bool = Query(default=False),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    service: GeminiService = Depends(get_gemini_service),
):
    if range_key not in {"daily", "weekly", "monthly"}:
        range_key = "weekly"
    try:
        if auto:
            _check_intel_limit(user.id)
        return await analyze_progress(db, user, service, range_key=range_key, force=False, auto=auto)
    except AIProviderError as exc:
        return {
            "configured": service.is_configured,
            "analysis": None,
            "error": exc.message,
        }


@router.post("/progress-analysis/refresh")
async def refresh_progress_analysis(
    range_key: str = Query(default="weekly", alias="range"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    service: GeminiService = Depends(get_gemini_service),
):
    if range_key not in {"daily", "weekly", "monthly"}:
        range_key = "weekly"
    _check_intel_limit(user.id)
    try:
        return await analyze_progress(db, user, service, range_key=range_key, force=True, auto=False)
    except AIProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


# ---------------------------------------------------------------------------
# Proactive Home AI Insights
# ---------------------------------------------------------------------------
@router.get("/home-insights")
async def get_home_insights_endpoint(
    auto: bool = Query(default=True),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    service: GeminiService = Depends(get_gemini_service),
):
    from app.services.intelligence import get_home_insights

    try:
        if auto:
            _check_intel_limit(user.id)
        return await get_home_insights(db, user, service, force=False, auto=auto)
    except AIProviderError as exc:
        return {
            "configured": service.is_configured,
            "insights": [],
            "cached": False,
            "generated_at": None,
            "error": exc.message,
        }


@router.post("/home-insights/refresh")
async def refresh_home_insights_endpoint(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    service: GeminiService = Depends(get_gemini_service),
):
    from app.services.intelligence import get_home_insights

    _check_intel_limit(user.id)
    try:
        return await get_home_insights(db, user, service, force=True, auto=False)
    except AIProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
