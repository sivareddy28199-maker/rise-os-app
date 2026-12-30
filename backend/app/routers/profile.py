from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import (
    CurrentAffairsEntry,
    CurrentAffairsState,
    GeneratedDailyQuiz,
    Goal,
    Habit,
    HabitLog,
    HomeInsightCache,
    LearningPreference,
    Note,
    ProgressAnalysisCache,
    Question,
    QuestionHistory,
    QuizAttempt,
    Reminder,
    RevisionItem,
    Routine,
    RoutineLog,
    StudySession,
    Subject,
    Task,
    Topic,
    User,
    UserTarget,
    UserTopicProgress,
)
from app.schemas import ProfileUpdate, ResetDataRequest, TargetsOut, UserOut
from app.security import get_current_user
from app.services.timezone import safe_zoneinfo, utc_now_iso

router = APIRouter(prefix="/api/profile", tags=["profile"])


def _initials(name: str) -> str:
    parts = [p for p in name.strip().split() if p]
    if not parts:
        return "RO"
    if len(parts) == 1:
        return parts[0][:2].upper()
    return (parts[0][0] + parts[-1][0]).upper()


def _serialize_rows(rows: list, exclude: set[str] | None = None) -> list[dict]:
    drop = exclude or set()
    out = []
    for row in rows:
        data = {
            c.name: getattr(row, c.name)
            for c in row.__table__.columns
            if c.name not in drop
        }
        out.append(data)
    return out


@router.get("")
def get_profile(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if not user.targets:
        user.targets = UserTarget(user_id=user.id)
        db.commit()
        db.refresh(user)
    return {
        "user": UserOut.model_validate(user).model_dump(),
        "targets": TargetsOut.model_validate(user.targets).model_dump(),
    }


@router.put("")
def update_profile(
    payload: ProfileUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if not user.targets:
        user.targets = UserTarget(user_id=user.id)

    data = payload.model_dump(exclude_unset=True)
    if "name" in data and data["name"] is not None:
        user.name = data["name"].strip()
        user.avatar_initials = _initials(user.name)
    if "bio" in data and data["bio"] is not None:
        user.bio = data["bio"].strip()
    if "avatar_data" in data:
        user.avatar_data = data["avatar_data"]
    if "timezone" in data and data["timezone"] is not None:
        user.timezone = str(safe_zoneinfo(data["timezone"]))

    target_fields = (
        "daily_tasks_target",
        "daily_habits_target",
        "daily_study_minutes",
        "daily_quiz_questions",
        "theme",
        "glass_mode",
        "language",
        "reminders_enabled",
        "browser_notifications",
        "daily_review_time",
        "quiz_reminder_time",
        "study_reminder_time",
    )
    for field in target_fields:
        if field in data and data[field] is not None:
            setattr(user.targets, field, data[field])

    db.commit()
    db.refresh(user)
    return {
        "user": UserOut.model_validate(user).model_dump(),
        "targets": TargetsOut.model_validate(user.targets).model_dump(),
    }


@router.get("/export")
def export_user_data(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    uid = user.id
    return {
        "exported_at": utc_now_iso(),
        "schema_version": "1.0",
        "user": UserOut.model_validate(user).model_dump(),
        "targets": TargetsOut.model_validate(user.targets).model_dump() if user.targets else None,
        "tasks": _serialize_rows(db.query(Task).filter(Task.user_id == uid).all()),
        "routines": _serialize_rows(db.query(Routine).filter(Routine.user_id == uid).all()),
        "routine_logs": _serialize_rows(db.query(RoutineLog).filter(RoutineLog.user_id == uid).all()),
        "habits": _serialize_rows(db.query(Habit).filter(Habit.user_id == uid).all()),
        "habit_logs": _serialize_rows(db.query(HabitLog).filter(HabitLog.user_id == uid).all()),
        "goals": _serialize_rows(db.query(Goal).filter(Goal.user_id == uid).all()),
        "reminders": _serialize_rows(db.query(Reminder).filter(Reminder.user_id == uid).all()),
        "custom_subjects": _serialize_rows(
            db.query(Subject).filter(Subject.user_id == uid, Subject.is_system.is_(False)).all()
        ),
        "custom_topics": _serialize_rows(
            db.query(Topic).filter(Topic.user_id == uid, Topic.is_system.is_(False)).all()
        ),
        "topic_progress": _serialize_rows(
            db.query(UserTopicProgress).filter(UserTopicProgress.user_id == uid).all()
        ),
        "notes": _serialize_rows(db.query(Note).filter(Note.user_id == uid).all()),
        "revisions": _serialize_rows(db.query(RevisionItem).filter(RevisionItem.user_id == uid).all()),
        "study_sessions": _serialize_rows(db.query(StudySession).filter(StudySession.user_id == uid).all()),
        "custom_articles": _serialize_rows(
            db.query(CurrentAffairsEntry)
            .filter(CurrentAffairsEntry.user_id == uid, CurrentAffairsEntry.is_system.is_(False))
            .all()
        ),
        "article_states": _serialize_rows(
            db.query(CurrentAffairsState).filter(CurrentAffairsState.user_id == uid).all()
        ),
        "custom_questions": _serialize_rows(
            db.query(Question).filter(Question.user_id == uid, Question.is_system.is_(False)).all()
        ),
        "quiz_attempts": _serialize_rows(db.query(QuizAttempt).filter(QuizAttempt.user_id == uid).all()),
        "question_history": _serialize_rows(
            db.query(QuestionHistory).filter(QuestionHistory.user_id == uid).all()
        ),
        "learning_preferences": _serialize_rows(
            db.query(LearningPreference).filter(LearningPreference.user_id == uid).all()
        ),
        "generated_daily_quizzes": _serialize_rows(
            db.query(GeneratedDailyQuiz).filter(GeneratedDailyQuiz.user_id == uid).all()
        ),
        "progress_analysis_cache": _serialize_rows(
            db.query(ProgressAnalysisCache).filter(ProgressAnalysisCache.user_id == uid).all()
        ),
        "home_insight_cache": _serialize_rows(
            db.query(HomeInsightCache).filter(HomeInsightCache.user_id == uid).all()
        ),
    }


@router.post("/reset")
def reset_user_data(
    payload: ResetDataRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if payload.confirm_text.strip().upper() != "RESET":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail='Please type "RESET" to confirm.',
        )
    uid = user.id
    # Progress-only reset clears execution/activity data while keeping notes & custom curriculum
    progress_models = (
        HomeInsightCache,
        ProgressAnalysisCache,
        GeneratedDailyQuiz,
        QuestionHistory,
        QuizAttempt,
        StudySession,
        RevisionItem,
        Reminder,
        Goal,
        HabitLog,
        Habit,
        RoutineLog,
        Task,
        Routine,
        UserTopicProgress,
        CurrentAffairsState,
    )
    for model in progress_models:
        db.query(model).filter(model.user_id == uid).delete(synchronize_session=False)

    if payload.scope == "everything":
        db.query(Note).filter(Note.user_id == uid).delete(synchronize_session=False)
        db.query(Question).filter(Question.user_id == uid, Question.is_system.is_(False)).delete(
            synchronize_session=False
        )
        db.query(CurrentAffairsEntry).filter(
            CurrentAffairsEntry.user_id == uid, CurrentAffairsEntry.is_system.is_(False)
        ).delete(synchronize_session=False)
        db.query(Topic).filter(Topic.user_id == uid, Topic.is_system.is_(False)).delete(
            synchronize_session=False
        )
        db.query(Subject).filter(Subject.user_id == uid, Subject.is_system.is_(False)).delete(
            synchronize_session=False
        )

    db.commit()
    return {"ok": True, "scope": payload.scope}
