from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import (
    Goal,
    Habit,
    HabitLog,
    Reminder,
    RevisionItem,
    StudySession,
    Task,
    User,
    UserTarget,
)
from app.routers.routines import _goal_out, _reminder_out, _task_out
from app.security import get_current_user
from app.services.analytics import (
    build_daily_insight,
    compute_app_streak,
    compute_habit_streaks,
    get_day_score_breakdown,
    get_topic_performance,
    is_task_overdue,
)
from app.services.timezone import user_today

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("")
def get_dashboard(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    uid = user.id
    today = user_today(user.timezone)
    targets = user.targets or UserTarget(user_id=uid)

    all_pending = db.query(Task).filter(Task.user_id == uid, Task.status == "pending").all()
    today_tasks = (
        db.query(Task)
        .filter(Task.user_id == uid, Task.scheduled_date == today)
        .order_by(Task.start_time.asc(), Task.priority.desc())
        .all()
    )
    overdue_tasks = [t for t in all_pending if is_task_overdue(t, today)]

    # Habits summary
    habits = db.query(Habit).filter(Habit.user_id == uid, Habit.active.is_(True)).order_by(Habit.created_at.asc()).all()
    habit_logs = (
        db.query(HabitLog)
        .filter(HabitLog.user_id == uid, HabitLog.completed.is_(True))
        .all()
    )
    done_by_habit: dict[str, set[str]] = {}
    for l in habit_logs:
        done_by_habit.setdefault(l.habit_id, set()).add(l.log_date)

    habits_out = []
    for h in habits:
        dates = done_by_habit.get(h.id, set())
        cur_s, best_s, unit = compute_habit_streaks(dates, h.target_per_week, today)
        habits_out.append(
            {
                "id": h.id,
                "name": h.name,
                "color": h.color,
                "completed_today": today in dates,
                "current_streak": cur_s,
                "longest_streak": best_s,
                "streak_unit": unit,
            }
        )

    # Top priority active goals
    goals = (
        db.query(Goal)
        .filter(Goal.user_id == uid, Goal.status == "active")
        .order_by(Goal.deadline.asc().nulls_last(), Goal.priority.desc())
        .limit(3)
        .all()
    )

    # Study today & active session
    study_today_sec = sum(
        sec or 0
        for (sec,) in db.query(StudySession.duration_seconds).filter(
            StudySession.user_id == uid,
            StudySession.local_date == today,
            StudySession.ended_at.isnot(None),
        )
    )
    active_sess = (
        db.query(StudySession)
        .filter(StudySession.user_id == uid, StudySession.ended_at.is_(None))
        .first()
    )

    # Upcoming reminders
    reminders = (
        db.query(Reminder)
        .filter(Reminder.user_id == uid, Reminder.dismissed.is_(False))
        .order_by(Reminder.remind_at.asc())
        .limit(5)
        .all()
    )

    # Due revisions
    due_revisions = (
        db.query(RevisionItem)
        .filter(RevisionItem.user_id == uid, RevisionItem.status == "pending", RevisionItem.scheduled_date <= today)
        .count()
    )

    score_data = get_day_score_breakdown(db, user, today)
    current_streak, longest_streak = compute_app_streak(db, uid, today)
    weak_topics, _ = get_topic_performance(db, uid, min_attempts=3)
    pending_today_count = sum(1 for t in today_tasks if t.status == "pending")
    completed_today_count = sum(1 for t in today_tasks if t.status == "completed")

    insight = build_daily_insight(
        pending_tasks_today=pending_today_count,
        overdue_count=len(overdue_tasks),
        study_minutes_today=study_today_sec / 60.0,
        study_target_minutes=targets.daily_study_minutes,
        current_streak=current_streak,
        weak_topics=weak_topics,
        due_revisions=due_revisions,
    )

    return {
        "today": today,
        "timezone": user.timezone,
        "user_name": user.name,
        "productivity_score": score_data["score"],
        "score_breakdown": score_data["components"],
        "current_streak": current_streak,
        "longest_streak": longest_streak,
        "tasks_today": [_task_out(t, today) for t in today_tasks],
        "tasks_today_completed": completed_today_count,
        "tasks_today_total": len(today_tasks),
        "overdue_count": len(overdue_tasks),
        "habits": habits_out,
        "goals": [_goal_out(g) for g in goals],
        "study_today_seconds": study_today_sec,
        "study_target_minutes": targets.daily_study_minutes,
        "due_revisions_count": due_revisions,
        "active_session": (
            {
                "id": active_sess.id,
                "session_type": active_sess.session_type,
                "started_at": active_sess.started_at,
                "subject_id": active_sess.subject_id,
            }
            if active_sess
            else None
        ),
        "reminders": [_reminder_out(r) for r in reminders],
        "insight": insight,
        "weak_topics": weak_topics[:3],
    }
