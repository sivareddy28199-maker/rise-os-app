from __future__ import annotations

from collections import defaultdict
from datetime import timedelta

from sqlalchemy.orm import Session

from app.models import (
    Goal,
    Habit,
    HabitLog,
    QuestionHistory,
    QuizAttempt,
    Reminder,
    RevisionItem,
    RoutineLog,
    StudySession,
    Subject,
    Task,
    Topic,
    User,
    UserTarget,
)
from app.services.timezone import add_days, parse_date, user_today, week_start_monday


def compute_habit_streaks(
    completed_dates: set[str], target_per_week: int, today: str
) -> tuple[int, int, str]:
    """Return (current_streak, longest_streak, unit).

    - Daily habits (target_per_week == 7): consecutive completed days anchored on today or yesterday.
    - Flexible habits (< 7/wk): consecutive Mon-Sun calendar weeks meeting target_per_week.
    """
    if target_per_week >= 7:
        if not completed_dates:
            return 0, 0, "days"
        sorted_days = sorted(completed_dates)
        longest = 0
        run = 0
        prev = None
        for d in sorted_days:
            if prev and parse_date(d) == parse_date(prev) + timedelta(days=1):
                run += 1
            else:
                run = 1
            if run > longest:
                longest = run
            prev = d

        anchor = today if today in completed_dates else add_days(today, -1)
        current = 0
        cursor = anchor
        while cursor in completed_dates:
            current += 1
            cursor = add_days(cursor, -1)
        return current, longest, "days"

    # Weekly streak mode
    counts_by_week: dict[str, int] = defaultdict(int)
    for d in completed_dates:
        counts_by_week[week_start_monday(d)] += 1

    qualifying = sorted(w for w, c in counts_by_week.items() if c >= target_per_week)
    if not qualifying:
        return 0, 0, "weeks"

    longest = 0
    run = 0
    prev_w = None
    for w in qualifying:
        if prev_w and parse_date(w) == parse_date(prev_w) + timedelta(days=7):
            run += 1
        else:
            run = 1
        if run > longest:
            longest = run
        prev_w = w

    this_week = week_start_monday(today)
    last_week = add_days(this_week, -7)
    anchor_w = this_week if this_week in qualifying else last_week
    current = 0
    cursor_w = anchor_w
    qual_set = set(qualifying)
    while cursor_w in qual_set:
        current += 1
        cursor_w = add_days(cursor_w, -7)
    return current, longest, "weeks"


def _active_dates_for_user(db: Session, user_id: str) -> set[str]:
    """Days with at least one meaningful action:
    completed task, completed habit, completed routine, quiz attempt, or study session >= 5 min.
    """
    dates: set[str] = set()

    for (d,) in db.query(Task.scheduled_date).filter(
        Task.user_id == user_id, Task.status == "completed"
    ):
        if d:
            dates.add(d)

    for (d,) in db.query(HabitLog.log_date).filter(
        HabitLog.user_id == user_id, HabitLog.completed.is_(True)
    ):
        if d:
            dates.add(d)

    for (d,) in db.query(RoutineLog.log_date).filter(
        RoutineLog.user_id == user_id, RoutineLog.completed.is_(True)
    ):
        if d:
            dates.add(d)

    for (d,) in db.query(QuizAttempt.attempt_date).filter(
        QuizAttempt.user_id == user_id, QuizAttempt.completed_at.isnot(None)
    ):
        if d:
            dates.add(d)

    study_by_day: dict[str, int] = defaultdict(int)
    for d, sec in db.query(StudySession.local_date, StudySession.duration_seconds).filter(
        StudySession.user_id == user_id, StudySession.ended_at.isnot(None)
    ):
        if d:
            study_by_day[d] += sec or 0
    for d, total_sec in study_by_day.items():
        if total_sec >= 300:
            dates.add(d)

    return dates


def compute_app_streak(db: Session, user_id: str, today: str) -> tuple[int, int]:
    active_days = _active_dates_for_user(db, user_id)
    if not active_days:
        return 0, 0
    sorted_days = sorted(active_days)
    longest = 0
    run = 0
    prev = None
    for d in sorted_days:
        if prev and parse_date(d) == parse_date(prev) + timedelta(days=1):
            run += 1
        else:
            run = 1
        longest = max(longest, run)
        prev = d

    anchor = today if today in active_days else add_days(today, -1)
    current = 0
    cursor = anchor
    while cursor in active_days:
        current += 1
        cursor = add_days(cursor, -1)
    return current, longest


def compute_daily_score(
    *,
    completed_tasks: int,
    daily_tasks_target: int,
    completed_habits: int,
    active_habits_count: int,
    daily_habits_target: int,
    study_minutes: float,
    daily_study_minutes: int,
    quiz_questions_answered: int,
    daily_quiz_questions: int,
) -> dict:
    """Capped weighted 0-100 Daily Productivity Score with transparent breakdown."""
    t_denom = max(1, daily_tasks_target)
    t_pts = min(1.0, completed_tasks / t_denom) * 35.0

    if active_habits_count <= 0:
        h_denom = 0
        h_pts = 0.0
    else:
        h_denom = max(1, min(active_habits_count, daily_habits_target))
        h_pts = min(1.0, completed_habits / h_denom) * 25.0

    s_denom = max(1, daily_study_minutes)
    s_pts = min(1.0, study_minutes / s_denom) * 25.0

    q_denom = max(1, daily_quiz_questions)
    q_pts = min(1.0, quiz_questions_answered / q_denom) * 15.0

    total = round(t_pts + h_pts + s_pts + q_pts)
    return {
        "score": min(100, max(0, total)),
        "components": {
            "tasks": {
                "points": round(t_pts, 1),
                "max_points": 35,
                "completed": completed_tasks,
                "target": t_denom,
            },
            "habits": {
                "points": round(h_pts, 1),
                "max_points": 25,
                "completed": completed_habits,
                "target": h_denom,
            },
            "study": {
                "points": round(s_pts, 1),
                "max_points": 25,
                "completed": round(study_minutes, 1),
                "target": s_denom,
            },
            "quiz": {
                "points": round(q_pts, 1),
                "max_points": 15,
                "completed": quiz_questions_answered,
                "target": q_denom,
            },
        },
    }


def is_task_overdue(task: Task, today: str) -> bool:
    if task.status != "pending":
        return False
    effective = task.due_date or task.scheduled_date
    return bool(effective and effective < today)


def get_day_score_breakdown(db: Session, user: User, target_date: str) -> dict:
    targets = user.targets or UserTarget(user_id=user.id)
    uid = user.id

    completed_tasks = (
        db.query(Task)
        .filter(Task.user_id == uid, Task.scheduled_date == target_date, Task.status == "completed")
        .count()
    )
    active_habits_count = (
        db.query(Habit).filter(Habit.user_id == uid, Habit.active.is_(True)).count()
    )
    completed_habits = (
        db.query(HabitLog)
        .join(Habit, Habit.id == HabitLog.habit_id)
        .filter(
            HabitLog.user_id == uid,
            Habit.active.is_(True),
            HabitLog.log_date == target_date,
            HabitLog.completed.is_(True),
        )
        .count()
    )
    study_seconds = sum(
        sec or 0
        for (sec,) in db.query(StudySession.duration_seconds).filter(
            StudySession.user_id == uid,
            StudySession.local_date == target_date,
            StudySession.ended_at.isnot(None),
        )
    )
    quiz_answered = (
        db.query(QuestionHistory)
        .filter(QuestionHistory.user_id == uid, QuestionHistory.local_date == target_date)
        .count()
    )
    return compute_daily_score(
        completed_tasks=completed_tasks,
        daily_tasks_target=targets.daily_tasks_target,
        completed_habits=completed_habits,
        active_habits_count=active_habits_count,
        daily_habits_target=targets.daily_habits_target,
        study_minutes=study_seconds / 60.0,
        daily_study_minutes=targets.daily_study_minutes,
        quiz_questions_answered=quiz_answered,
        daily_quiz_questions=targets.daily_quiz_questions,
    )


def get_topic_performance(db: Session, user_id: str, min_attempts: int = 3) -> tuple[list[dict], list[dict]]:
    """Return (weak_topics, strong_topics) computed strictly from QuestionHistory."""
    stats: dict[str, dict] = {}
    rows = (
        db.query(QuestionHistory.topic_id, QuestionHistory.subject_id, QuestionHistory.is_correct)
        .filter(QuestionHistory.user_id == user_id, QuestionHistory.topic_id.isnot(None))
        .all()
    )
    if not rows:
        return [], []

    for topic_id, subject_id, is_correct in rows:
        if topic_id not in stats:
            stats[topic_id] = {"topic_id": topic_id, "subject_id": subject_id, "attempts": 0, "correct": 0}
        stats[topic_id]["attempts"] += 1
        if is_correct:
            stats[topic_id]["correct"] += 1

    topic_map = {t.id: t for t in db.query(Topic).filter(Topic.id.in_(list(stats.keys()))).all()}
    subject_map = {s.id: s for s in db.query(Subject).all()}

    items = []
    for tid, st in stats.items():
        if st["attempts"] < min_attempts:
            continue
        t = topic_map.get(tid)
        if not t:
            continue
        s = subject_map.get(t.subject_id)
        accuracy = round((st["correct"] / st["attempts"]) * 100, 1)
        items.append(
            {
                "topic_id": tid,
                "topic_name": t.name,
                "subject_id": t.subject_id,
                "subject_name": s.name if s else "Unknown",
                "attempts": st["attempts"],
                "correct": st["correct"],
                "accuracy": accuracy,
            }
        )

    weak = sorted(items, key=lambda x: (x["accuracy"], -x["attempts"]))[:5]
    strong = sorted(items, key=lambda x: (-x["accuracy"], -x["attempts"]))[:5]
    return weak, strong


def build_daily_insight(
    *,
    pending_tasks_today: int,
    overdue_count: int,
    study_minutes_today: float,
    study_target_minutes: int,
    current_streak: int,
    weak_topics: list[dict],
    due_revisions: int,
) -> str:
    if overdue_count > 0:
        return f"You have {overdue_count} overdue task{'s' if overdue_count != 1 else ''}. Clearing the highest-priority one first builds instant momentum."
    if due_revisions > 0:
        return f"{due_revisions} spaced-repetition revision item{'s are' if due_revisions != 1 else ' is'} due today — quick recall locks concepts into long-term memory."
    if weak_topics and weak_topics[0]["accuracy"] < 65:
        w = weak_topics[0]
        return f"Focus spotlight: {w['topic_name']} is at {w['accuracy']}% accuracy ({w['attempts']} attempts). A short practice set today will raise it fastest."
    remaining = max(0, round(study_target_minutes - study_minutes_today))
    if study_minutes_today > 0 and remaining > 0:
        return f"You're {remaining} minutes away from today's study target. One focused session will close the gap."
    if study_minutes_today >= study_target_minutes and pending_tasks_today == 0:
        return f"Strong day — study target met and today's task list is clear. Current streak: {current_streak} day{'s' if current_streak != 1 else ''}."
    if pending_tasks_today > 0:
        return f"You have {pending_tasks_today} task{'s' if pending_tasks_today != 1 else ''} planned today. Start with one focused 25-minute block."
    return "Start fresh by adding today's top task, a daily habit, or launching a focused study session."


def build_analytics_report(db: Session, user: User, range_key: str) -> dict:
    today = user_today(user.timezone)
    uid = user.id
    targets = user.targets or UserTarget(user_id=uid)

    if range_key == "daily":
        days = 7
    elif range_key == "monthly":
        days = 30
    else:
        days = 14

    start_date = add_days(today, -(days - 1))
    date_list = [add_days(start_date, i) for i in range(days)]

    # Fetch tasks in window
    tasks_in_range = (
        db.query(Task)
        .filter(Task.user_id == uid, Task.scheduled_date >= start_date, Task.scheduled_date <= today)
        .all()
    )
    overdue_tasks = [
        t for t in db.query(Task).filter(Task.user_id == uid, Task.status == "pending").all()
        if is_task_overdue(t, today)
    ]

    # Habits
    habits = db.query(Habit).filter(Habit.user_id == uid, Habit.active.is_(True)).all()
    habit_ids = {h.id for h in habits}
    heatmap_start = add_days(today, -27)
    habit_logs = (
        db.query(HabitLog)
        .filter(
            HabitLog.user_id == uid,
            HabitLog.log_date >= min(start_date, heatmap_start),
            HabitLog.log_date <= today,
            HabitLog.completed.is_(True),
        )
        .all()
    )
    habit_done_by_day: dict[str, set[str]] = defaultdict(set)
    for hl in habit_logs:
        if hl.habit_id in habit_ids:
            habit_done_by_day[hl.log_date].add(hl.habit_id)

    # Study sessions
    sessions = (
        db.query(StudySession)
        .filter(
            StudySession.user_id == uid,
            StudySession.local_date >= start_date,
            StudySession.local_date <= today,
            StudySession.ended_at.isnot(None),
        )
        .all()
    )
    study_sec_by_day: dict[str, int] = defaultdict(int)
    study_sec_by_type: dict[str, int] = defaultdict(int)
    study_sec_by_subject: dict[str, int] = defaultdict(int)
    for s in sessions:
        sec = s.duration_seconds or 0
        study_sec_by_day[s.local_date] += sec
        study_sec_by_type[s.session_type] += sec
        if s.subject_id:
            study_sec_by_subject[s.subject_id] += sec

    # Quiz history in window
    qh_rows = (
        db.query(QuestionHistory)
        .filter(
            QuestionHistory.user_id == uid,
            QuestionHistory.local_date >= start_date,
            QuestionHistory.local_date <= today,
        )
        .all()
    )
    qh_by_day: dict[str, int] = defaultdict(int)
    for r in qh_rows:
        qh_by_day[r.local_date] += 1

    # Daily trend series
    daily_trend = []
    score_sum = 0
    for d in date_list:
        t_comp = sum(1 for t in tasks_in_range if t.scheduled_date == d and t.status == "completed")
        h_comp = len(habit_done_by_day.get(d, set()))
        s_min = study_sec_by_day.get(d, 0) / 60.0
        q_ans = qh_by_day.get(d, 0)
        sc = compute_daily_score(
            completed_tasks=t_comp,
            daily_tasks_target=targets.daily_tasks_target,
            completed_habits=h_comp,
            active_habits_count=len(habits),
            daily_habits_target=targets.daily_habits_target,
            study_minutes=s_min,
            daily_study_minutes=targets.daily_study_minutes,
            quiz_questions_answered=q_ans,
            daily_quiz_questions=targets.daily_quiz_questions,
        )["score"]
        score_sum += sc
        daily_trend.append(
            {
                "date": d,
                "score": sc,
                "study_minutes": round(s_min, 1),
                "tasks_completed": t_comp,
                "habits_completed": h_comp,
                "quiz_answered": q_ans,
            }
        )

    # KPI aggregates
    total_tasks = len(tasks_in_range)
    completed_tasks = sum(1 for t in tasks_in_range if t.status == "completed")
    task_completion_rate = round((completed_tasks / total_tasks) * 100, 1) if total_tasks else 0.0

    habit_opportunities = len(habits) * days
    habit_done_total = sum(len(habit_done_by_day.get(d, set())) for d in date_list)
    habit_consistency_rate = (
        round((habit_done_total / habit_opportunities) * 100, 1) if habit_opportunities else 0.0
    )

    total_study_hours = round(sum(study_sec_by_day.values()) / 3600.0, 2)
    quiz_correct = sum(1 for r in qh_rows if r.is_correct)
    quiz_accuracy = round((quiz_correct / len(qh_rows)) * 100, 1) if qh_rows else 0.0

    # All-time subject accuracy & study hours
    subjects = (
        db.query(Subject)
        .filter((Subject.is_system.is_(True)) | (Subject.user_id == uid))
        .order_by(Subject.sort_order, Subject.name)
        .all()
    )
    all_qh = db.query(QuestionHistory).filter(QuestionHistory.user_id == uid).all()
    subj_q_stats: dict[str, dict] = defaultdict(lambda: {"attempts": 0, "correct": 0})
    for r in all_qh:
        if r.subject_id:
            subj_q_stats[r.subject_id]["attempts"] += 1
            if r.is_correct:
                subj_q_stats[r.subject_id]["correct"] += 1

    subject_breakdown = []
    for subj in subjects:
        st = subj_q_stats[subj.id]
        subject_breakdown.append(
            {
                "subject_id": subj.id,
                "name": subj.name,
                "short_name": subj.short_name,
                "color": subj.color,
                "attempts": st["attempts"],
                "correct": st["correct"],
                "accuracy": round((st["correct"] / st["attempts"]) * 100, 1) if st["attempts"] else 0.0,
                "study_hours": round(study_sec_by_subject.get(subj.id, 0) / 3600.0, 2),
            }
        )

    # 28-day habit heatmap
    heatmap = []
    for i in range(28):
        d = add_days(heatmap_start, i)
        done = len(habit_done_by_day.get(d, set()))
        total = len(habits)
        heatmap.append(
            {
                "date": d,
                "completed": done,
                "total": total,
                "ratio": round(done / total, 2) if total else 0.0,
            }
        )

    # Mock score history
    mocks = (
        db.query(QuizAttempt)
        .filter(
            QuizAttempt.user_id == uid,
            QuizAttempt.mode.in_(["mock_25", "mock_50", "mock_100", "daily"]),
            QuizAttempt.completed_at.isnot(None),
        )
        .order_by(QuizAttempt.completed_at.asc())
        .limit(20)
        .all()
    )
    mock_history = [
        {
            "id": m.id,
            "date": m.attempt_date,
            "mode": m.mode,
            "score": m.score,
            "max_score": m.max_score,
            "percentage": round((m.score / m.max_score) * 100, 1) if m.max_score else 0.0,
        }
        for m in mocks
    ]

    # Goals summary
    goals = db.query(Goal).filter(Goal.user_id == uid, Goal.status != "archived").all()
    goals_completed = sum(1 for g in goals if g.status == "completed")
    goals_avg_progress = (
        round(
            sum(min(1.0, (g.current_value / g.target_value) if g.target_value else 0.0) for g in goals)
            / len(goals)
            * 100,
            1,
        )
        if goals
        else 0.0
    )

    current_streak, longest_streak = compute_app_streak(db, uid, today)
    weak_topics, strong_topics = get_topic_performance(db, uid, min_attempts=3)

    insights = []
    if overdue_tasks:
        insights.append(
            {
                "kind": "warning",
                "title": f"{len(overdue_tasks)} overdue task{'s' if len(overdue_tasks) != 1 else ''}",
                "detail": "Reschedule or complete overdue tasks to keep your daily plan realistic.",
                "cta": "routines",
            }
        )
    if weak_topics:
        top_weak = weak_topics[0]
        if top_weak["accuracy"] < 70:
            insights.append(
                {
                    "kind": "weakness",
                    "title": f"Strengthen {top_weak['topic_name']}",
                    "detail": f"{top_weak['accuracy']}% accuracy across {top_weak['attempts']} attempts.",
                    "cta": "practice",
                    "topic_id": top_weak["topic_id"],
                    "subject_id": top_weak["subject_id"],
                }
            )
    if strong_topics and strong_topics[0]["accuracy"] >= 75:
        best = strong_topics[0]
        insights.append(
            {
                "kind": "strength",
                "title": f"Strong in {best['topic_name']}",
                "detail": f"{best['accuracy']}% accuracy across {best['attempts']} attempts.",
                "cta": "revision",
            }
        )
    if habits and habit_consistency_rate < 50:
        insights.append(
            {
                "kind": "habit",
                "title": "Habit consistency has room to grow",
                "detail": f"{habit_consistency_rate}% completion across the last {days} days. Aim for small daily wins.",
                "cta": "habits",
            }
        )

    pending_revisions = (
        db.query(RevisionItem)
        .filter(RevisionItem.user_id == uid, RevisionItem.status == "pending", RevisionItem.scheduled_date <= today)
        .count()
    )
    if pending_revisions:
        insights.append(
            {
                "kind": "revision",
                "title": f"{pending_revisions} revision{'s' if pending_revisions != 1 else ''} due",
                "detail": "Reviewing due items now keeps spaced-repetition intervals on track.",
                "cta": "revision",
            }
        )

    return {
        "range": range_key,
        "days": days,
        "start_date": start_date,
        "end_date": today,
        "kpis": {
            "avg_score": round(score_sum / days, 1),
            "task_completion_rate": task_completion_rate,
            "tasks_completed": completed_tasks,
            "tasks_total": total_tasks,
            "overdue_tasks": len(overdue_tasks),
            "habit_consistency_rate": habit_consistency_rate,
            "study_hours": total_study_hours,
            "quiz_accuracy": quiz_accuracy,
            "quiz_attempts_count": len(qh_rows),
            "current_streak": current_streak,
            "longest_streak": longest_streak,
            "goals_total": len(goals),
            "goals_completed": goals_completed,
            "goals_avg_progress": goals_avg_progress,
        },
        "daily_trend": daily_trend,
        "subject_breakdown": subject_breakdown,
        "habit_heatmap": heatmap,
        "focus_by_type": [
            {"type": k, "minutes": round(v / 60.0, 1)} for k, v in study_sec_by_type.items()
        ],
        "mock_history": mock_history,
        "weak_topics": weak_topics,
        "strong_topics": strong_topics,
        "insights": insights,
    }
