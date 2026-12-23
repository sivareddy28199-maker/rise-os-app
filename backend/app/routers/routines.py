from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Goal, Habit, HabitLog, Reminder, Routine, RoutineLog, Task, User
from app.schemas import (
    GoalCreate,
    GoalUpdate,
    HabitCreate,
    HabitToggleRequest,
    HabitUpdate,
    MONTH_RE,
    ReminderCreate,
    ReminderSnoozeRequest,
    ReminderUpdate,
    RoutineCreate,
    RoutineLogRequest,
    RoutineUpdate,
    TaskCreate,
    TaskUpdate,
)
from app.security import get_current_user
from app.services.analytics import compute_habit_streaks, is_task_overdue
from app.services.timezone import (
    add_days,
    iso_weekday_zero_mon,
    month_bounds,
    user_today,
    utc_now_iso,
)

router = APIRouter(prefix="/api", tags=["routines"])


def _task_out(task: Task, today: str) -> dict:
    return {
        "id": task.id,
        "title": task.title,
        "description": task.description,
        "scheduled_date": task.scheduled_date,
        "start_time": task.start_time,
        "end_time": task.end_time,
        "due_date": task.due_date,
        "priority": task.priority,
        "category": task.category,
        "status": task.status,
        "completed_at": task.completed_at,
        "source": task.source,
        "routine_id": task.routine_id,
        "is_overdue": is_task_overdue(task, today),
        "created_at": task.created_at,
        "updated_at": task.updated_at,
    }


def _routine_out(routine: Routine, log: RoutineLog | None, log_date: str) -> dict:
    weekday = iso_weekday_zero_mon(log_date)
    due_today = routine.active and (
        routine.frequency == "daily" or weekday in (routine.days_of_week or [])
    )
    checked = list(log.checked_items) if log else []
    total = len(routine.checklist_items or [])
    completed = bool(log.completed) if log else False
    return {
        "id": routine.id,
        "title": routine.title,
        "description": routine.description,
        "frequency": routine.frequency,
        "days_of_week": routine.days_of_week,
        "time_of_day": routine.time_of_day,
        "duration_minutes": routine.duration_minutes,
        "checklist_items": routine.checklist_items,
        "category": routine.category,
        "active": routine.active,
        "due_on_date": due_today,
        "log_date": log_date,
        "checked_items": checked,
        "completed": completed,
        "progress_pct": round((len(checked) / total) * 100) if total else (100 if completed else 0),
        "created_at": routine.created_at,
    }


def _goal_out(goal: Goal) -> dict:
    pct = min(100, round((goal.current_value / goal.target_value) * 100)) if goal.target_value else 0
    return {
        "id": goal.id,
        "title": goal.title,
        "description": goal.description,
        "horizon": goal.horizon,
        "category": goal.category,
        "target_value": goal.target_value,
        "current_value": goal.current_value,
        "unit": goal.unit,
        "deadline": goal.deadline,
        "priority": goal.priority,
        "milestones": goal.milestones or [],
        "status": goal.status,
        "progress_pct": pct,
        "created_at": goal.created_at,
        "updated_at": goal.updated_at,
    }


def _reminder_out(r: Reminder) -> dict:
    return {
        "id": r.id,
        "title": r.title,
        "message": r.message,
        "remind_at": r.remind_at,
        "repeat_rule": r.repeat_rule,
        "related_type": r.related_type,
        "related_id": r.related_id,
        "dismissed": r.dismissed,
        "created_at": r.created_at,
    }


# ---------------------------------------------------------------------------
# Tasks
# ---------------------------------------------------------------------------
@router.get("/tasks")
def list_tasks(
    bucket: str = Query(default="all"),
    date: str | None = Query(default=None),
    category: str | None = Query(default=None),
    priority: str | None = Query(default=None),
    q: str | None = Query(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    today = user_today(user.timezone)
    query = db.query(Task).filter(Task.user_id == user.id)
    if category:
        query = query.filter(Task.category == category)
    if priority:
        query = query.filter(Task.priority == priority)
    if date:
        query = query.filter(Task.scheduled_date == date)
    if q and q.strip():
        like = f"%{q.strip()}%"
        query = query.filter((Task.title.ilike(like)) | (Task.description.ilike(like)))

    rows = query.order_by(Task.scheduled_date.asc(), Task.start_time.asc(), Task.created_at.desc()).all()
    if bucket == "today":
        rows = [t for t in rows if t.scheduled_date == today]
    elif bucket == "overdue":
        rows = [t for t in rows if is_task_overdue(t, today)]
    elif bucket == "upcoming":
        rows = [t for t in rows if t.status == "pending" and t.scheduled_date > today]
    elif bucket == "completed":
        rows = [t for t in rows if t.status == "completed"]
    return {"today": today, "tasks": [_task_out(t, today) for t in rows]}


@router.post("/tasks", status_code=status.HTTP_201_CREATED)
def create_task(
    payload: TaskCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    today = user_today(user.timezone)
    end_time = payload.end_time
    if payload.start_time and end_time and end_time <= payload.start_time:
        end_time = None
    task = Task(
        user_id=user.id,
        title=payload.title.strip(),
        description=payload.description.strip(),
        scheduled_date=payload.scheduled_date or today,
        start_time=payload.start_time,
        end_time=end_time,
        due_date=payload.due_date,
        priority=payload.priority,
        category=payload.category,
        status="pending",
        source="manual",
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return _task_out(task, today)


@router.patch("/tasks/{task_id}")
def update_task(
    task_id: str,
    payload: TaskUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    task = db.query(Task).filter(Task.id == task_id, Task.user_id == user.id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        if k == "title" and v is not None:
            setattr(task, k, v.strip())
        elif k == "description" and v is not None:
            setattr(task, k, v.strip())
        elif k == "status" and v is not None:
            task.status = v
            task.completed_at = utc_now_iso() if v == "completed" else None
        else:
            setattr(task, k, v)
    db.commit()
    db.refresh(task)
    return _task_out(task, user_today(user.timezone))


@router.delete("/tasks/{task_id}")
def delete_task(
    task_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    task = db.query(Task).filter(Task.id == task_id, Task.user_id == user.id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    db.delete(task)
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Routines
# ---------------------------------------------------------------------------
@router.get("/routines")
def list_routines(
    date: str | None = Query(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    target_date = date or user_today(user.timezone)
    routines = db.query(Routine).filter(Routine.user_id == user.id).order_by(Routine.time_of_day.asc()).all()
    logs = {
        log.routine_id: log
        for log in db.query(RoutineLog).filter(
            RoutineLog.user_id == user.id, RoutineLog.log_date == target_date
        )
    }
    return {"date": target_date, "routines": [_routine_out(r, logs.get(r.id), target_date) for r in routines]}


@router.post("/routines", status_code=status.HTTP_201_CREATED)
def create_routine(
    payload: RoutineCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    days = [0, 1, 2, 3, 4, 5, 6] if payload.frequency == "daily" else payload.days_of_week
    items = [item.strip() for item in payload.checklist_items if item.strip()]
    routine = Routine(
        user_id=user.id,
        title=payload.title.strip(),
        description=payload.description.strip(),
        frequency=payload.frequency,
        days_of_week=days,
        time_of_day=payload.time_of_day,
        duration_minutes=payload.duration_minutes,
        checklist_items=items,
        category=payload.category,
        active=payload.active,
    )
    db.add(routine)
    db.commit()
    db.refresh(routine)
    return _routine_out(routine, None, user_today(user.timezone))


@router.patch("/routines/{routine_id}")
def update_routine(
    routine_id: str,
    payload: RoutineUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    routine = db.query(Routine).filter(Routine.id == routine_id, Routine.user_id == user.id).first()
    if not routine:
        raise HTTPException(status_code=404, detail="Routine not found.")
    data = payload.model_dump(exclude_unset=True)
    if "checklist_items" in data and data["checklist_items"] is not None:
        data["checklist_items"] = [i.strip() for i in data["checklist_items"] if i.strip()]
    if data.get("frequency") == "daily":
        data["days_of_week"] = [0, 1, 2, 3, 4, 5, 6]
    for k, v in data.items():
        setattr(routine, k, v)
    db.commit()
    db.refresh(routine)
    today = user_today(user.timezone)
    log = (
        db.query(RoutineLog)
        .filter(RoutineLog.routine_id == routine.id, RoutineLog.log_date == today)
        .first()
    )
    return _routine_out(routine, log, today)


@router.delete("/routines/{routine_id}")
def delete_routine(
    routine_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    routine = db.query(Routine).filter(Routine.id == routine_id, Routine.user_id == user.id).first()
    if not routine:
        raise HTTPException(status_code=404, detail="Routine not found.")
    db.delete(routine)
    db.commit()
    return {"ok": True}


@router.post("/routines/{routine_id}/log")
def log_routine(
    routine_id: str,
    payload: RoutineLogRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    routine = db.query(Routine).filter(Routine.id == routine_id, Routine.user_id == user.id).first()
    if not routine:
        raise HTTPException(status_code=404, detail="Routine not found.")
    log_date = payload.log_date or user_today(user.timezone)
    total = len(routine.checklist_items or [])
    valid_indices = sorted({i for i in payload.checked_items if 0 <= i < total})
    completed = (len(valid_indices) == total) if total > 0 else bool(payload.checked_items)

    log = (
        db.query(RoutineLog)
        .filter(RoutineLog.routine_id == routine.id, RoutineLog.log_date == log_date)
        .first()
    )
    if not log:
        log = RoutineLog(
            routine_id=routine.id,
            user_id=user.id,
            log_date=log_date,
            checked_items=valid_indices,
            completed=completed,
        )
        db.add(log)
    else:
        log.checked_items = valid_indices
        log.completed = completed
    db.commit()
    db.refresh(log)
    return _routine_out(routine, log, log_date)


@router.post("/routines/{routine_id}/to-task", status_code=status.HTTP_201_CREATED)
def routine_to_task(
    routine_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    routine = db.query(Routine).filter(Routine.id == routine_id, Routine.user_id == user.id).first()
    if not routine:
        raise HTTPException(status_code=404, detail="Routine not found.")
    today = user_today(user.timezone)
    task = Task(
        user_id=user.id,
        title=routine.title,
        description=routine.description,
        scheduled_date=today,
        start_time=routine.time_of_day,
        priority="medium",
        category=routine.category if routine.category in {"study", "work", "health", "personal", "other"} else "study",
        status="pending",
        source="routine",
        routine_id=routine.id,
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return _task_out(task, today)


# ---------------------------------------------------------------------------
# Habits
# ---------------------------------------------------------------------------
@router.get("/habits")
def list_habits(
    days: int = Query(default=28, ge=7, le=90),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    today = user_today(user.timezone)
    habits = db.query(Habit).filter(Habit.user_id == user.id).order_by(Habit.created_at.asc()).all()
    logs = (
        db.query(HabitLog)
        .filter(HabitLog.user_id == user.id, HabitLog.completed.is_(True))
        .all()
    )
    done_map: dict[str, set[str]] = defaultdict(set)
    for l in logs:
        done_map[l.habit_id].add(l.log_date)

    start_d = add_days(today, -(days - 1))
    out = []
    for h in habits:
        done_dates = done_map[h.id]
        cur_streak, best_streak, unit = compute_habit_streaks(done_dates, h.target_per_week, today)
        history = [
            {"date": add_days(start_d, i), "completed": add_days(start_d, i) in done_dates}
            for i in range(days)
        ]
        out.append(
            {
                "id": h.id,
                "name": h.name,
                "description": h.description,
                "category": h.category,
                "target_per_week": h.target_per_week,
                "color": h.color,
                "active": h.active,
                "completed_today": today in done_dates,
                "current_streak": cur_streak,
                "longest_streak": best_streak,
                "streak_unit": unit,
                "total_completions": len(done_dates),
                "history": history,
                "created_at": h.created_at,
            }
        )
    return {"today": today, "habits": out}


@router.post("/habits", status_code=status.HTTP_201_CREATED)
def create_habit(
    payload: HabitCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    habit = Habit(
        user_id=user.id,
        name=payload.name.strip(),
        description=payload.description.strip(),
        category=payload.category,
        target_per_week=payload.target_per_week,
        color=payload.color,
        active=payload.active,
    )
    db.add(habit)
    db.commit()
    db.refresh(habit)
    return {
        "id": habit.id,
        "name": habit.name,
        "description": habit.description,
        "category": habit.category,
        "target_per_week": habit.target_per_week,
        "color": habit.color,
        "active": habit.active,
        "completed_today": False,
        "current_streak": 0,
        "longest_streak": 0,
        "streak_unit": "days" if habit.target_per_week >= 7 else "weeks",
        "total_completions": 0,
        "history": [],
        "created_at": habit.created_at,
    }


@router.patch("/habits/{habit_id}")
def update_habit(
    habit_id: str,
    payload: HabitUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    habit = db.query(Habit).filter(Habit.id == habit_id, Habit.user_id == user.id).first()
    if not habit:
        raise HTTPException(status_code=404, detail="Habit not found.")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(habit, k, v.strip() if isinstance(v, str) and k in {"name", "description"} else v)
    db.commit()
    db.refresh(habit)
    return {"id": habit.id, "name": habit.name, "active": habit.active, "target_per_week": habit.target_per_week}


@router.delete("/habits/{habit_id}")
def delete_habit(
    habit_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    habit = db.query(Habit).filter(Habit.id == habit_id, Habit.user_id == user.id).first()
    if not habit:
        raise HTTPException(status_code=404, detail="Habit not found.")
    db.delete(habit)
    db.commit()
    return {"ok": True}


@router.post("/habits/{habit_id}/toggle")
def toggle_habit(
    habit_id: str,
    payload: HabitToggleRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    habit = db.query(Habit).filter(Habit.id == habit_id, Habit.user_id == user.id).first()
    if not habit:
        raise HTTPException(status_code=404, detail="Habit not found.")
    log_date = payload.log_date or user_today(user.timezone)
    existing = (
        db.query(HabitLog)
        .filter(HabitLog.habit_id == habit.id, HabitLog.log_date == log_date)
        .first()
    )
    if existing:
        existing.completed = not existing.completed
        completed = existing.completed
    else:
        db.add(HabitLog(habit_id=habit.id, user_id=user.id, log_date=log_date, completed=True))
        completed = True
    db.commit()

    done_dates = {
        d for (d,) in db.query(HabitLog.log_date).filter(
            HabitLog.habit_id == habit.id, HabitLog.completed.is_(True)
        )
    }
    cur_s, best_s, unit = compute_habit_streaks(done_dates, habit.target_per_week, user_today(user.timezone))
    return {
        "habit_id": habit.id,
        "log_date": log_date,
        "completed": completed,
        "current_streak": cur_s,
        "longest_streak": best_s,
        "streak_unit": unit,
    }


# ---------------------------------------------------------------------------
# Goals
# ---------------------------------------------------------------------------
@router.get("/goals")
def list_goals(
    horizon: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    q = db.query(Goal).filter(Goal.user_id == user.id)
    if horizon:
        q = q.filter(Goal.horizon == horizon)
    if status_filter:
        q = q.filter(Goal.status == status_filter)
    rows = q.order_by(Goal.deadline.asc().nulls_last(), Goal.created_at.desc()).all()
    return {"goals": [_goal_out(g) for g in rows]}


@router.post("/goals", status_code=status.HTTP_201_CREATED)
def create_goal(
    payload: GoalCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    status_val = "completed" if payload.current_value >= payload.target_value else "active"
    goal = Goal(
        user_id=user.id,
        title=payload.title.strip(),
        description=payload.description.strip(),
        horizon=payload.horizon,
        category=payload.category,
        target_value=payload.target_value,
        current_value=payload.current_value,
        unit=payload.unit,
        deadline=payload.deadline,
        priority=payload.priority,
        milestones=[m.model_dump() for m in payload.milestones],
        status=status_val,
    )
    db.add(goal)
    db.commit()
    db.refresh(goal)
    return _goal_out(goal)


@router.patch("/goals/{goal_id}")
def update_goal(
    goal_id: str,
    payload: GoalUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    goal = db.query(Goal).filter(Goal.id == goal_id, Goal.user_id == user.id).first()
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found.")
    data = payload.model_dump(exclude_unset=True)
    if "milestones" in data and data["milestones"] is not None:
        data["milestones"] = [m if isinstance(m, dict) else m.model_dump() for m in data["milestones"]]
    for k, v in data.items():
        setattr(goal, k, v.strip() if isinstance(v, str) and k in {"title", "description"} else v)
    if "status" not in data and goal.status != "archived":
        goal.status = "completed" if goal.current_value >= goal.target_value else "active"
    db.commit()
    db.refresh(goal)
    return _goal_out(goal)


@router.delete("/goals/{goal_id}")
def delete_goal(
    goal_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    goal = db.query(Goal).filter(Goal.id == goal_id, Goal.user_id == user.id).first()
    if not goal:
        raise HTTPException(status_code=404, detail="Goal not found.")
    db.delete(goal)
    db.commit()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Calendar Aggregation
# ---------------------------------------------------------------------------
@router.get("/calendar")
def get_calendar(
    month: str | None = Query(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    today = user_today(user.timezone)
    target_month = month or today[:7]
    if not MONTH_RE.match(target_month):
        raise HTTPException(status_code=400, detail="month must be YYYY-MM.")
    start_d, end_d = month_bounds(target_month)

    tasks = (
        db.query(Task)
        .filter(Task.user_id == user.id, Task.scheduled_date >= start_d, Task.scheduled_date <= end_d)
        .order_by(Task.start_time.asc())
        .all()
    )
    goals = (
        db.query(Goal)
        .filter(Goal.user_id == user.id, Goal.deadline.isnot(None), Goal.deadline >= start_d, Goal.deadline <= end_d)
        .all()
    )
    routines = db.query(Routine).filter(Routine.user_id == user.id, Routine.active.is_(True)).all()
    reminders = (
        db.query(Reminder)
        .filter(Reminder.user_id == user.id, Reminder.dismissed.is_(False))
        .all()
    )

    days: dict[str, dict] = {}
    cursor = start_d
    while cursor <= end_d:
        wd = iso_weekday_zero_mon(cursor)
        due_routines = [
            {"id": r.id, "title": r.title, "time_of_day": r.time_of_day, "category": r.category}
            for r in routines
            if r.frequency == "daily" or wd in (r.days_of_week or [])
        ]
        days[cursor] = {
            "tasks": [],
            "goals": [],
            "routines": due_routines,
            "reminders": [],
        }
        cursor = add_days(cursor, 1)

    for t in tasks:
        if t.scheduled_date in days:
            days[t.scheduled_date]["tasks"].append(_task_out(t, today))
    for g in goals:
        if g.deadline and g.deadline in days:
            days[g.deadline]["goals"].append(_goal_out(g))
    for r in reminders:
        r_date = r.remind_at[:10]
        if r_date in days:
            days[r_date]["reminders"].append(_reminder_out(r))

    return {"month": target_month, "today": today, "days": days}


# ---------------------------------------------------------------------------
# Reminders
# ---------------------------------------------------------------------------
@router.get("/reminders")
def list_reminders(
    include_dismissed: bool = Query(default=False),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    q = db.query(Reminder).filter(Reminder.user_id == user.id)
    if not include_dismissed:
        q = q.filter(Reminder.dismissed.is_(False))
    rows = q.order_by(Reminder.remind_at.asc()).all()
    return {"reminders": [_reminder_out(r) for r in rows]}


@router.post("/reminders", status_code=status.HTTP_201_CREATED)
def create_reminder(
    payload: ReminderCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    rem = Reminder(
        user_id=user.id,
        title=payload.title.strip(),
        message=payload.message.strip(),
        remind_at=payload.remind_at,
        repeat_rule=payload.repeat_rule,
        related_type=payload.related_type,
        related_id=payload.related_id,
    )
    db.add(rem)
    db.commit()
    db.refresh(rem)
    return _reminder_out(rem)


@router.patch("/reminders/{reminder_id}")
def update_reminder(
    reminder_id: str,
    payload: ReminderUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    rem = db.query(Reminder).filter(Reminder.id == reminder_id, Reminder.user_id == user.id).first()
    if not rem:
        raise HTTPException(status_code=404, detail="Reminder not found.")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(rem, k, v.strip() if isinstance(v, str) and k in {"title", "message"} else v)
    db.commit()
    db.refresh(rem)
    return _reminder_out(rem)


@router.post("/reminders/{reminder_id}/snooze")
def snooze_reminder(
    reminder_id: str,
    payload: ReminderSnoozeRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    rem = db.query(Reminder).filter(Reminder.id == reminder_id, Reminder.user_id == user.id).first()
    if not rem:
        raise HTTPException(status_code=404, detail="Reminder not found.")
    base = datetime.now(timezone.utc)
    rem.remind_at = (base + timedelta(minutes=payload.minutes)).isoformat().replace("+00:00", "Z")
    rem.dismissed = False
    db.commit()
    db.refresh(rem)
    return _reminder_out(rem)


@router.delete("/reminders/{reminder_id}")
def delete_reminder(
    reminder_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    rem = db.query(Reminder).filter(Reminder.id == reminder_id, Reminder.user_id == user.id).first()
    if not rem:
        raise HTTPException(status_code=404, detail="Reminder not found.")
    db.delete(rem)
    db.commit()
    return {"ok": True}
