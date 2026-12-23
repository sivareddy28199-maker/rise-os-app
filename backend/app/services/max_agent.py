from __future__ import annotations

from sqlalchemy.orm import Session

from app.models import (
    AIPendingAction,
    Goal,
    Habit,
    HabitLog,
    Note,
    RevisionItem,
    StudySession,
    Task,
    User,
    UserTarget,
)
from app.services.ai_provider import ProposedToolCall
from app.services.analytics import (
    compute_app_streak,
    get_day_score_breakdown,
    get_topic_performance,
    is_task_overdue,
)
from app.services.timezone import add_days, user_today, utc_now, utc_now_iso

DESTRUCTIVE_ACTIONS = {"delete_task", "delete_habit", "delete_goal", "delete_note"}

ALLOWED_ACTION_TOOLS: list[dict] = [
    {
        "type": "function",
        "function": {
            "name": "create_task",
            "description": "Propose creating a task (requires user confirmation).",
            "parameters": {
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "scheduled_date": {"type": "string", "description": "YYYY-MM-DD, 'today', or 'tomorrow'"},
                    "start_time": {"type": "string", "description": "HH:MM"},
                    "priority": {"type": "string", "enum": ["low", "medium", "high"]},
                    "category": {"type": "string", "enum": ["study", "work", "health", "personal", "other"]},
                },
                "required": ["title"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "complete_task",
            "description": "Propose marking a pending task completed by exact or partial title.",
            "parameters": {
                "type": "object",
                "properties": {"title": {"type": "string"}},
                "required": ["title"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "delete_task",
            "description": "Propose deleting a task by title (destructive — requires confirmation).",
            "parameters": {
                "type": "object",
                "properties": {"title": {"type": "string"}},
                "required": ["title"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "create_habit",
            "description": "Propose creating a new habit.",
            "parameters": {
                "type": "object",
                "properties": {
                    "name": {"type": "string"},
                    "category": {"type": "string"},
                    "target_per_week": {"type": "integer", "minimum": 1, "maximum": 7},
                },
                "required": ["name"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "complete_habit",
            "description": "Propose marking a habit done for today.",
            "parameters": {
                "type": "object",
                "properties": {"name": {"type": "string"}},
                "required": ["name"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "delete_habit",
            "description": "Propose deleting a habit (destructive).",
            "parameters": {
                "type": "object",
                "properties": {"name": {"type": "string"}},
                "required": ["name"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "create_goal",
            "description": "Propose creating a short-term or long-term goal.",
            "parameters": {
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "horizon": {"type": "string", "enum": ["short_term", "long_term"]},
                    "target_value": {"type": "number"},
                    "unit": {"type": "string"},
                    "deadline": {"type": "string"},
                },
                "required": ["title"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "update_goal",
            "description": "Propose updating progress on an existing goal.",
            "parameters": {
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "current_value": {"type": "number"},
                },
                "required": ["title", "current_value"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "delete_goal",
            "description": "Propose deleting a goal (destructive).",
            "parameters": {
                "type": "object",
                "properties": {"title": {"type": "string"}},
                "required": ["title"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "create_note",
            "description": "Propose saving a study note.",
            "parameters": {
                "type": "object",
                "properties": {"title": {"type": "string"}, "content": {"type": "string"}},
                "required": ["title", "content"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "delete_note",
            "description": "Propose deleting a note (destructive).",
            "parameters": {
                "type": "object",
                "properties": {"title": {"type": "string"}},
                "required": ["title"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "create_revision",
            "description": "Propose scheduling a spaced-repetition revision item.",
            "parameters": {
                "type": "object",
                "properties": {"title": {"type": "string"}, "scheduled_date": {"type": "string"}},
                "required": ["title"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "start_study_session",
            "description": "Propose starting a focus study timer.",
            "parameters": {
                "type": "object",
                "properties": {"session_type": {"type": "string", "enum": ["focus", "study", "revision"]}},
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "stop_study_session",
            "description": "Propose stopping the currently active study timer.",
            "parameters": {"type": "object", "properties": {}},
        },
    },
]

ALLOWED_ACTION_NAMES = {t["function"]["name"] for t in ALLOWED_ACTION_TOOLS}


def _resolve_date(val: str | None, today: str) -> str:
    if not val:
        return today
    low = val.strip().lower()
    if low in ("", "today"):
        return today
    if low == "tomorrow":
        return add_days(today, 1)
    if len(low) == 10 and low[4] == "-" and low[7] == "-":
        return low
    return today


def build_user_context_snapshot(db: Session, user: User) -> str:
    today = user_today(user.timezone)
    uid = user.id
    targets = user.targets or UserTarget(user_id=uid)
    score = get_day_score_breakdown(db, user, today)
    cur_streak, best_streak = compute_app_streak(db, uid, today)
    weak, strong = get_topic_performance(db, uid, min_attempts=3)

    tasks = db.query(Task).filter(Task.user_id == uid, Task.status == "pending").limit(15).all()
    overdue = [t for t in tasks if is_task_overdue(t, today)]
    habits = db.query(Habit).filter(Habit.user_id == uid, Habit.active.is_(True)).limit(15).all()
    goals = db.query(Goal).filter(Goal.user_id == uid, Goal.status == "active").limit(10).all()

    lines = [
        f"Student: {user.name} | Date: {today} ({user.timezone})",
        f"Daily Targets: {targets.daily_tasks_target} tasks, {targets.daily_habits_target} habits, {targets.daily_study_minutes} study mins, {targets.daily_quiz_questions} quiz Qs",
        f"Today Productivity Score: {score['score']}/100 | Streak: {cur_streak}d (best {best_streak}d)",
        f"Pending tasks ({len(tasks)}, {len(overdue)} overdue): "
        + (", ".join(f"{t.title} [{t.scheduled_date}, {t.priority}]" for t in tasks[:8]) or "none"),
        f"Active habits ({len(habits)}): " + (", ".join(h.name for h in habits) or "none"),
        f"Active goals ({len(goals)}): "
        + (", ".join(f"{g.title} ({g.current_value}/{g.target_value} {g.unit})" for g in goals) or "none"),
        "Weak topics: "
        + (", ".join(f"{w['topic_name']} ({w['accuracy']}%)" for w in weak[:4]) or "insufficient quiz attempts yet"),
        "Strong topics: "
        + (", ".join(f"{s['topic_name']} ({s['accuracy']}%)" for s in strong[:3]) or "insufficient quiz attempts yet"),
    ]
    return "\n".join(lines)


def build_system_prompt(db: Session, user: User) -> str:
    snapshot = build_user_context_snapshot(db, user)
    return (
        "You are MAX, the intelligent personal productivity and SSC CGL study assistant inside RISE OS.\n"
        "You communicate strictly in clear, concise English.\n"
        "CRITICAL SAFETY RULES:\n"
        "- Never invent user stats, streaks, scores, or news.\n"
        "- For any change (creating, completing, updating, deleting tasks/habits/goals/notes/revisions/timer), "
        "emit a tool call proposal. Tell the user that you have prepared a confirmation card and that nothing "
        "is saved until they tap Confirm.\n"
        "- Never claim an action is already saved or deleted.\n"
        "- For daily schedules, provide Morning / Afternoon / Evening blocks grounded in the real context below.\n\n"
        f"LIVE USER CONTEXT:\n{snapshot}"
    )


def describe_action(action_type: str, args: dict, today: str) -> tuple[str, str, dict]:
    """Return (risk_level, human_summary, normalized_payload)."""
    risk = "destructive" if action_type in DESTRUCTIVE_ACTIONS else "normal"
    if action_type == "create_task":
        title = str(args.get("title", "")).strip()[:200]
        sched = _resolve_date(args.get("scheduled_date"), today)
        prio = args.get("priority") if args.get("priority") in {"low", "medium", "high"} else "medium"
        cat = args.get("category") if args.get("category") in {"study", "work", "health", "personal", "other"} else "study"
        norm = {"title": title, "scheduled_date": sched, "start_time": args.get("start_time"), "priority": prio, "category": cat}
        return risk, f"Create task: '{title}' on {sched} ({prio})", norm
    if action_type == "complete_task":
        title = str(args.get("title", "")).strip()[:200]
        return risk, f"Mark task complete: '{title}'", {"title": title}
    if action_type == "delete_task":
        title = str(args.get("title", "")).strip()[:200]
        return risk, f"Permanently delete task: '{title}'", {"title": title}
    if action_type == "create_habit":
        name = str(args.get("name", "")).strip()[:140]
        tpw = int(args.get("target_per_week") or 7)
        tpw = max(1, min(7, tpw))
        norm = {"name": name, "category": str(args.get("category") or "personal")[:32], "target_per_week": tpw}
        return risk, f"Create habit: '{name}' ({tpw}×/week)", norm
    if action_type == "complete_habit":
        name = str(args.get("name", "")).strip()[:140]
        return risk, f"Mark habit done today: '{name}'", {"name": name}
    if action_type == "delete_habit":
        name = str(args.get("name", "")).strip()[:140]
        return risk, f"Permanently delete habit: '{name}'", {"name": name}
    if action_type == "create_goal":
        title = str(args.get("title", "")).strip()[:200]
        horizon = args.get("horizon") if args.get("horizon") in {"short_term", "long_term"} else "short_term"
        target_v = float(args.get("target_value") or 100.0)
        if target_v <= 0:
            target_v = 100.0
        unit = str(args.get("unit") or "%")[:24]
        deadline = _resolve_date(args.get("deadline"), today) if args.get("deadline") else None
        norm = {"title": title, "horizon": horizon, "target_value": target_v, "unit": unit, "deadline": deadline}
        return risk, f"Create goal: '{title}' (target {target_v} {unit})", norm
    if action_type == "update_goal":
        title = str(args.get("title", "")).strip()[:200]
        val = max(0.0, float(args.get("current_value") or 0.0))
        return risk, f"Update goal '{title}' progress to {val}", {"title": title, "current_value": val}
    if action_type == "delete_goal":
        title = str(args.get("title", "")).strip()[:200]
        return risk, f"Permanently delete goal: '{title}'", {"title": title}
    if action_type == "create_note":
        title = str(args.get("title", "")).strip()[:200]
        content = str(args.get("content", "")).strip()[:50000]
        return risk, f"Create study note: '{title}'", {"title": title, "content": content}
    if action_type == "delete_note":
        title = str(args.get("title", "")).strip()[:200]
        return risk, f"Permanently delete note: '{title}'", {"title": title}
    if action_type == "create_revision":
        title = str(args.get("title", "")).strip()[:200]
        sched = _resolve_date(args.get("scheduled_date"), today)
        return risk, f"Schedule revision: '{title}' on {sched}", {"title": title, "scheduled_date": sched}
    if action_type == "start_study_session":
        stype = args.get("session_type") if args.get("session_type") in {"focus", "study", "revision"} else "focus"
        return risk, f"Start {stype} study timer", {"session_type": stype}
    if action_type == "stop_study_session":
        return risk, "Stop active study timer", {}
    return risk, f"Action: {action_type}", args


def create_pending_actions(
    db: Session,
    user: User,
    conversation_id: str,
    message_id: str,
    tool_calls: list[ProposedToolCall],
) -> list[AIPendingAction]:
    today = user_today(user.timezone)
    created: list[AIPendingAction] = []
    for call in tool_calls[:8]:
        if call.name not in ALLOWED_ACTION_NAMES:
            continue
        risk, summary, norm = describe_action(call.name, call.args, today)
        pa = AIPendingAction(
            conversation_id=conversation_id,
            message_id=message_id,
            user_id=user.id,
            action_type=call.name,
            risk_level=risk,
            summary=summary,
            payload=norm,
            status="pending",
        )
        db.add(pa)
        created.append(pa)
    return created


def execute_confirmed_action(db: Session, user: User, action: AIPendingAction) -> dict:
    """Execute an already-confirmed AIPendingAction strictly scoped to user.id.

    Raises ValueError with a clear user-facing message when execution cannot proceed.
    """
    uid = user.id
    today = user_today(user.timezone)
    p = action.payload or {}
    t = action.action_type

    if t == "create_task":
        title = str(p.get("title", "")).strip()
        if not title:
            raise ValueError("Task title is empty.")
        task = Task(
            user_id=uid,
            title=title,
            scheduled_date=p.get("scheduled_date") or today,
            start_time=p.get("start_time"),
            priority=p.get("priority", "medium"),
            category=p.get("category", "study"),
            status="pending",
            source="ai",
        )
        db.add(task)
        db.flush()
        return {"record_type": "task", "record_id": task.id, "message": f"Task saved: {task.title}"}

    if t == "complete_task":
        title = str(p.get("title", "")).strip()
        task = (
            db.query(Task)
            .filter(Task.user_id == uid, Task.status == "pending", Task.title.ilike(f"%{title}%"))
            .order_by(Task.scheduled_date.asc())
            .first()
        )
        if not task:
            raise ValueError(f"No pending task matching '{title}' was found.")
        task.status = "completed"
        task.completed_at = utc_now_iso()
        db.flush()
        return {"record_type": "task", "record_id": task.id, "message": f"Marked completed: {task.title}"}

    if t == "delete_task":
        title = str(p.get("title", "")).strip()
        task = db.query(Task).filter(Task.user_id == uid, Task.title.ilike(f"%{title}%")).first()
        if not task:
            raise ValueError(f"No task matching '{title}' was found.")
        deleted_id = task.id
        deleted_title = task.title
        db.delete(task)
        db.flush()
        return {"record_type": "task", "record_id": deleted_id, "message": f"Deleted task: {deleted_title}"}

    if t == "create_habit":
        name = str(p.get("name", "")).strip()
        if not name:
            raise ValueError("Habit name is empty.")
        habit = Habit(
            user_id=uid,
            name=name,
            category=p.get("category", "personal"),
            target_per_week=int(p.get("target_per_week", 7)),
        )
        db.add(habit)
        db.flush()
        return {"record_type": "habit", "record_id": habit.id, "message": f"Habit saved: {habit.name}"}

    if t == "complete_habit":
        name = str(p.get("name", "")).strip()
        habit = (
            db.query(Habit).filter(Habit.user_id == uid, Habit.active.is_(True), Habit.name.ilike(f"%{name}%")).first()
        )
        if not habit:
            raise ValueError(f"No active habit matching '{name}' was found.")
        existing = db.query(HabitLog).filter(HabitLog.habit_id == habit.id, HabitLog.log_date == today).first()
        if existing:
            existing.completed = True
        else:
            db.add(HabitLog(habit_id=habit.id, user_id=uid, log_date=today, completed=True))
        db.flush()
        return {"record_type": "habit", "record_id": habit.id, "message": f"Completed today: {habit.name}"}

    if t == "delete_habit":
        name = str(p.get("name", "")).strip()
        habit = db.query(Habit).filter(Habit.user_id == uid, Habit.name.ilike(f"%{name}%")).first()
        if not habit:
            raise ValueError(f"No habit matching '{name}' was found.")
        hid, hname = habit.id, habit.name
        db.delete(habit)
        db.flush()
        return {"record_type": "habit", "record_id": hid, "message": f"Deleted habit: {hname}"}

    if t == "create_goal":
        title = str(p.get("title", "")).strip()
        if not title:
            raise ValueError("Goal title is empty.")
        goal = Goal(
            user_id=uid,
            title=title,
            horizon=p.get("horizon", "short_term"),
            target_value=float(p.get("target_value", 100.0)),
            unit=str(p.get("unit", "%")),
            deadline=p.get("deadline"),
        )
        db.add(goal)
        db.flush()
        return {"record_type": "goal", "record_id": goal.id, "message": f"Goal saved: {goal.title}"}

    if t == "update_goal":
        title = str(p.get("title", "")).strip()
        goal = db.query(Goal).filter(Goal.user_id == uid, Goal.status != "archived", Goal.title.ilike(f"%{title}%")).first()
        if not goal:
            raise ValueError(f"No active goal matching '{title}' was found.")
        goal.current_value = max(0.0, float(p.get("current_value", 0.0)))
        if goal.current_value >= goal.target_value:
            goal.status = "completed"
        db.flush()
        return {"record_type": "goal", "record_id": goal.id, "message": f"Updated goal: {goal.title}"}

    if t == "delete_goal":
        title = str(p.get("title", "")).strip()
        goal = db.query(Goal).filter(Goal.user_id == uid, Goal.title.ilike(f"%{title}%")).first()
        if not goal:
            raise ValueError(f"No goal matching '{title}' was found.")
        gid, gtitle = goal.id, goal.title
        db.delete(goal)
        db.flush()
        return {"record_type": "goal", "record_id": gid, "message": f"Deleted goal: {gtitle}"}

    if t == "create_note":
        title = str(p.get("title", "")).strip()
        if not title:
            raise ValueError("Note title is empty.")
        note = Note(user_id=uid, title=title, content=str(p.get("content", "")))
        db.add(note)
        db.flush()
        return {"record_type": "note", "record_id": note.id, "message": f"Note saved: {note.title}"}

    if t == "delete_note":
        title = str(p.get("title", "")).strip()
        note = db.query(Note).filter(Note.user_id == uid, Note.title.ilike(f"%{title}%")).first()
        if not note:
            raise ValueError(f"No note matching '{title}' was found.")
        nid, ntitle = note.id, note.title
        db.delete(note)
        db.flush()
        return {"record_type": "note", "record_id": nid, "message": f"Deleted note: {ntitle}"}

    if t == "create_revision":
        title = str(p.get("title", "")).strip()
        if not title:
            raise ValueError("Revision title is empty.")
        rev = RevisionItem(
            user_id=uid,
            title=title,
            scheduled_date=p.get("scheduled_date") or today,
            interval_days=1,
            ease_step=0,
        )
        db.add(rev)
        db.flush()
        return {"record_type": "revision", "record_id": rev.id, "message": f"Revision scheduled: {rev.title}"}

    if t == "start_study_session":
        existing = db.query(StudySession).filter(StudySession.user_id == uid, StudySession.ended_at.is_(None)).first()
        if existing:
            return {"record_type": "study_session", "record_id": existing.id, "message": "Timer was already running."}
        now = utc_now()
        sess = StudySession(
            user_id=uid,
            session_type=p.get("session_type", "focus"),
            started_at=now.isoformat().replace("+00:00", "Z"),
            local_date=user_today(user.timezone, now),
        )
        db.add(sess)
        db.flush()
        return {"record_type": "study_session", "record_id": sess.id, "message": "Study timer started."}

    if t == "stop_study_session":
        sess = db.query(StudySession).filter(StudySession.user_id == uid, StudySession.ended_at.is_(None)).first()
        if not sess:
            raise ValueError("No running study session was found.")
        from datetime import datetime, timezone

        now = utc_now()
        started = datetime.fromisoformat(sess.started_at.replace("Z", "+00:00"))
        if started.tzinfo is None:
            started = started.replace(tzinfo=timezone.utc)
        sess.ended_at = now.isoformat().replace("+00:00", "Z")
        sess.duration_seconds = max(0, int((now - started).total_seconds()))
        db.flush()
        return {
            "record_type": "study_session",
            "record_id": sess.id,
            "message": f"Timer stopped ({round(sess.duration_seconds / 60)} min saved).",
        }

    raise ValueError(f"Unsupported action type: {t}")
