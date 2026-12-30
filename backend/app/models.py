from __future__ import annotations

import uuid

from sqlalchemy import (
    Boolean,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base
from app.services.timezone import DEFAULT_TIMEZONE, utc_now_iso


def new_id() -> str:
    return uuid.uuid4().hex


# ---------------------------------------------------------------------------
# Users & Preferences
# ---------------------------------------------------------------------------
class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    bio: Mapped[str] = mapped_column(String(400), default="", nullable=False)
    avatar_initials: Mapped[str] = mapped_column(String(4), default="RO", nullable=False)
    avatar_data: Mapped[str | None] = mapped_column(Text, nullable=True)
    token_version: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    timezone: Mapped[str] = mapped_column(String(64), default=DEFAULT_TIMEZONE, nullable=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, nullable=False)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, onupdate=utc_now_iso, nullable=False)

    targets: Mapped["UserTarget"] = relationship(
        "UserTarget", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )


class UserTarget(Base):
    __tablename__ = "user_targets"

    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    daily_tasks_target: Mapped[int] = mapped_column(Integer, default=5, nullable=False)
    daily_habits_target: Mapped[int] = mapped_column(Integer, default=3, nullable=False)
    daily_study_minutes: Mapped[int] = mapped_column(Integer, default=120, nullable=False)
    daily_quiz_questions: Mapped[int] = mapped_column(Integer, default=10, nullable=False)
    theme: Mapped[str] = mapped_column(String(16), default="light", nullable=False)  # light | dark | system
    glass_mode: Mapped[str] = mapped_column(String(16), default="standard", nullable=False)  # standard | subtle | reduced
    language: Mapped[str] = mapped_column(String(16), default="en", nullable=False)
    reminders_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    browser_notifications: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    daily_review_time: Mapped[str] = mapped_column(String(5), default="21:00", nullable=False)
    quiz_reminder_time: Mapped[str] = mapped_column(String(5), default="09:00", nullable=False)
    study_reminder_time: Mapped[str] = mapped_column(String(5), default="18:00", nullable=False)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, onupdate=utc_now_iso, nullable=False)

    user: Mapped[User] = relationship("User", back_populates="targets")


# ---------------------------------------------------------------------------
# Routines Domain
# ---------------------------------------------------------------------------
class Routine(Base):
    __tablename__ = "routines"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    frequency: Mapped[str] = mapped_column(String(16), default="daily", nullable=False)  # daily | weekly | custom
    days_of_week: Mapped[list[int]] = mapped_column(JSON, default=lambda: [0, 1, 2, 3, 4, 5, 6], nullable=False)
    time_of_day: Mapped[str] = mapped_column(String(5), default="07:00", nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    checklist_items: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    category: Mapped[str] = mapped_column(String(32), default="study", nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, nullable=False)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, onupdate=utc_now_iso, nullable=False)


class RoutineLog(Base):
    __tablename__ = "routine_logs"
    __table_args__ = (UniqueConstraint("routine_id", "log_date", name="uq_routine_log_date"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    routine_id: Mapped[str] = mapped_column(String(32), ForeignKey("routines.id", ondelete="CASCADE"), index=True, nullable=False)
    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    log_date: Mapped[str] = mapped_column(String(10), index=True, nullable=False)
    checked_items: Mapped[list[int]] = mapped_column(JSON, default=list, nullable=False)
    completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, onupdate=utc_now_iso, nullable=False)


class Task(Base):
    __tablename__ = "tasks"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(String(1000), default="", nullable=False)
    scheduled_date: Mapped[str] = mapped_column(String(10), index=True, nullable=False)
    start_time: Mapped[str | None] = mapped_column(String(5), nullable=True)
    end_time: Mapped[str | None] = mapped_column(String(5), nullable=True)
    due_date: Mapped[str | None] = mapped_column(String(10), nullable=True)
    priority: Mapped[str] = mapped_column(String(12), default="medium", nullable=False)  # low | medium | high
    category: Mapped[str] = mapped_column(String(32), default="study", nullable=False)  # study | work | health | personal | other
    status: Mapped[str] = mapped_column(String(16), default="pending", index=True, nullable=False)  # pending | completed
    completed_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    source: Mapped[str] = mapped_column(String(16), default="manual", nullable=False)  # manual | ai | routine
    routine_id: Mapped[str | None] = mapped_column(String(32), ForeignKey("routines.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, nullable=False)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, onupdate=utc_now_iso, nullable=False)


class Habit(Base):
    __tablename__ = "habits"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(140), nullable=False)
    description: Mapped[str] = mapped_column(String(400), default="", nullable=False)
    category: Mapped[str] = mapped_column(String(32), default="personal", nullable=False)
    target_per_week: Mapped[int] = mapped_column(Integer, default=7, nullable=False)
    color: Mapped[str] = mapped_column(String(20), default="#007aff", nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, nullable=False)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, onupdate=utc_now_iso, nullable=False)


class HabitLog(Base):
    __tablename__ = "habit_logs"
    __table_args__ = (UniqueConstraint("habit_id", "log_date", name="uq_habit_log_date"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    habit_id: Mapped[str] = mapped_column(String(32), ForeignKey("habits.id", ondelete="CASCADE"), index=True, nullable=False)
    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    log_date: Mapped[str] = mapped_column(String(10), index=True, nullable=False)
    completed: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, onupdate=utc_now_iso, nullable=False)


class Goal(Base):
    __tablename__ = "goals"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(String(800), default="", nullable=False)
    horizon: Mapped[str] = mapped_column(String(16), default="short_term", nullable=False)  # short_term | long_term
    category: Mapped[str] = mapped_column(String(32), default="study", nullable=False)
    target_value: Mapped[float] = mapped_column(Float, default=100.0, nullable=False)
    current_value: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    unit: Mapped[str] = mapped_column(String(24), default="%", nullable=False)
    deadline: Mapped[str | None] = mapped_column(String(10), nullable=True)
    priority: Mapped[str] = mapped_column(String(12), default="medium", nullable=False)
    milestones: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    status: Mapped[str] = mapped_column(String(16), default="active", index=True, nullable=False)  # active | completed | archived
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, nullable=False)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, onupdate=utc_now_iso, nullable=False)


class Reminder(Base):
    __tablename__ = "reminders"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    message: Mapped[str] = mapped_column(String(400), default="", nullable=False)
    remind_at: Mapped[str] = mapped_column(String(40), index=True, nullable=False)  # ISO UTC
    repeat_rule: Mapped[str] = mapped_column(String(16), default="none", nullable=False)  # none | daily | weekly
    related_type: Mapped[str] = mapped_column(String(24), default="custom", nullable=False)
    related_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    dismissed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, nullable=False)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, onupdate=utc_now_iso, nullable=False)


# ---------------------------------------------------------------------------
# Learn Domain
# ---------------------------------------------------------------------------
class Subject(Base):
    __tablename__ = "subjects"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str | None] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=True)
    is_system: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    slug: Mapped[str | None] = mapped_column(String(40), unique=True, nullable=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    short_name: Mapped[str] = mapped_column(String(32), nullable=False)
    description: Mapped[str] = mapped_column(String(400), default="", nullable=False)
    color: Mapped[str] = mapped_column(String(20), default="#007aff", nullable=False)
    icon: Mapped[str] = mapped_column(String(32), default="book-open", nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=10, nullable=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, nullable=False)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, onupdate=utc_now_iso, nullable=False)


class Topic(Base):
    __tablename__ = "topics"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    subject_id: Mapped[str] = mapped_column(String(32), ForeignKey("subjects.id", ondelete="CASCADE"), index=True, nullable=False)
    user_id: Mapped[str | None] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=True)
    is_system: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    slug: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True)
    name: Mapped[str] = mapped_column(String(140), nullable=False)
    description: Mapped[str] = mapped_column(String(400), default="", nullable=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, nullable=False)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, onupdate=utc_now_iso, nullable=False)


class UserTopicProgress(Base):
    __tablename__ = "user_topic_progress"

    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    topic_id: Mapped[str] = mapped_column(String(32), ForeignKey("topics.id", ondelete="CASCADE"), primary_key=True)
    mastery_status: Mapped[str] = mapped_column(String(20), default="not_started", nullable=False)
    confidence: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    last_studied_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    next_review_date: Mapped[str | None] = mapped_column(String(10), nullable=True)
    review_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, onupdate=utc_now_iso, nullable=False)


class Note(Base):
    __tablename__ = "notes"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    subject_id: Mapped[str | None] = mapped_column(String(32), ForeignKey("subjects.id", ondelete="SET NULL"), nullable=True)
    topic_id: Mapped[str | None] = mapped_column(String(32), ForeignKey("topics.id", ondelete="SET NULL"), nullable=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    content: Mapped[str] = mapped_column(Text, default="", nullable=False)
    tags: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    pinned: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    ai_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_ai_generated: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    structured_content: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, nullable=False)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, onupdate=utc_now_iso, nullable=False)


class RevisionItem(Base):
    __tablename__ = "revision_items"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    topic_id: Mapped[str | None] = mapped_column(String(32), ForeignKey("topics.id", ondelete="SET NULL"), nullable=True)
    note_id: Mapped[str | None] = mapped_column(String(32), ForeignKey("notes.id", ondelete="SET NULL"), nullable=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    scheduled_date: Mapped[str] = mapped_column(String(10), index=True, nullable=False)
    interval_days: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    ease_step: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status: Mapped[str] = mapped_column(String(16), default="pending", index=True, nullable=False)  # pending | completed
    completed_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, nullable=False)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, onupdate=utc_now_iso, nullable=False)


class StudySession(Base):
    __tablename__ = "study_sessions"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    subject_id: Mapped[str | None] = mapped_column(String(32), ForeignKey("subjects.id", ondelete="SET NULL"), nullable=True)
    topic_id: Mapped[str | None] = mapped_column(String(32), ForeignKey("topics.id", ondelete="SET NULL"), nullable=True)
    session_type: Mapped[str] = mapped_column(String(16), default="focus", nullable=False)  # focus | study | revision | mock
    started_at: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    ended_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    duration_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    local_date: Mapped[str] = mapped_column(String(10), index=True, nullable=False)
    notes: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, nullable=False)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, onupdate=utc_now_iso, nullable=False)


class CurrentAffairsEntry(Base):
    __tablename__ = "current_affairs"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str | None] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=True)
    is_system: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    seed_key: Mapped[str | None] = mapped_column(String(80), unique=True, nullable=True)
    content_type: Mapped[str] = mapped_column(String(24), default="current_affairs", index=True, nullable=False)  # static_gk | current_affairs
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    summary: Mapped[str] = mapped_column(Text, default="", nullable=False)
    category: Mapped[str] = mapped_column(String(60), default="General", nullable=False)
    published_date: Mapped[str] = mapped_column(String(10), nullable=False)
    source_label: Mapped[str] = mapped_column(String(120), default="Personal Note", nullable=False)
    source_url: Mapped[str | None] = mapped_column(String(400), nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, nullable=False)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, onupdate=utc_now_iso, nullable=False)


class CurrentAffairsState(Base):
    __tablename__ = "current_affairs_state"

    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    article_id: Mapped[str] = mapped_column(String(32), ForeignKey("current_affairs.id", ondelete="CASCADE"), primary_key=True)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_bookmarked: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    read_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, onupdate=utc_now_iso, nullable=False)


# ---------------------------------------------------------------------------
# Quizzes & Mock Tests
# ---------------------------------------------------------------------------
class Question(Base):
    __tablename__ = "questions"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str | None] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=True)
    is_system: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    seed_key: Mapped[str | None] = mapped_column(String(80), unique=True, nullable=True)
    subject_id: Mapped[str] = mapped_column(String(32), ForeignKey("subjects.id", ondelete="CASCADE"), index=True, nullable=False)
    topic_id: Mapped[str] = mapped_column(String(32), ForeignKey("topics.id", ondelete="CASCADE"), index=True, nullable=False)
    prompt: Mapped[str] = mapped_column(Text, nullable=False)
    options: Mapped[list[str]] = mapped_column(JSON, nullable=False)
    correct_index: Mapped[int] = mapped_column(Integer, nullable=False)
    explanation: Mapped[str] = mapped_column(Text, default="", nullable=False)
    difficulty: Mapped[str] = mapped_column(String(12), default="medium", index=True, nullable=False)  # easy | medium | hard
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, nullable=False)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, onupdate=utc_now_iso, nullable=False)


class QuizAttempt(Base):
    __tablename__ = "quiz_attempts"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    mode: Mapped[str] = mapped_column(String(20), index=True, nullable=False)  # daily | practice | mock_25 | mock_50 | mock_100
    attempt_date: Mapped[str] = mapped_column(String(10), index=True, nullable=False)
    subject_id: Mapped[str | None] = mapped_column(String(32), ForeignKey("subjects.id", ondelete="SET NULL"), nullable=True)
    topic_id: Mapped[str | None] = mapped_column(String(32), ForeignKey("topics.id", ondelete="SET NULL"), nullable=True)
    difficulty: Mapped[str | None] = mapped_column(String(12), nullable=True)
    total_questions: Mapped[int] = mapped_column(Integer, nullable=False)
    time_limit_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    correct_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    wrong_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    skipped_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    max_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    duration_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    started_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, nullable=False)
    completed_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    question_ids: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    answers: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    marked_review: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    section_breakdown: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)


class QuestionHistory(Base):
    __tablename__ = "question_history"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    attempt_id: Mapped[str] = mapped_column(String(32), ForeignKey("quiz_attempts.id", ondelete="CASCADE"), index=True, nullable=False)
    question_id: Mapped[str | None] = mapped_column(String(32), ForeignKey("questions.id", ondelete="SET NULL"), index=True, nullable=True)
    subject_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    topic_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    selected_index: Mapped[int | None] = mapped_column(Integer, nullable=True)
    is_correct: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    answered_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, nullable=False)
    local_date: Mapped[str] = mapped_column(String(10), index=True, nullable=False)


# ---------------------------------------------------------------------------
# Intelligent Learning & Progress Analysis (Gemini-powered)
# ---------------------------------------------------------------------------
class LearningPreference(Base):
    __tablename__ = "learning_preferences"

    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    preferred_subject_ids: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    preferred_difficulty: Mapped[str] = mapped_column(String(16), default="mixed", nullable=False)  # mixed | easy | medium | hard
    daily_quiz_count: Mapped[int] = mapped_column(Integer, default=10, nullable=False)
    auto_generate_daily: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    updated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, onupdate=utc_now_iso, nullable=False)


class GeneratedDailyQuiz(Base):
    __tablename__ = "generated_daily_quizzes"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    quiz_date: Mapped[str] = mapped_column(String(10), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    subject_ids: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    difficulty: Mapped[str] = mapped_column(String(16), default="mixed", nullable=False)
    question_ids: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    is_auto_daily: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    source: Mapped[str] = mapped_column(String(24), default="gemini", nullable=False)
    model: Mapped[str] = mapped_column(String(80), default="", nullable=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, nullable=False)


class ProgressAnalysisCache(Base):
    __tablename__ = "progress_analysis_cache"
    __table_args__ = (UniqueConstraint("user_id", "range_key", name="uq_progress_analysis_user_range"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    range_key: Mapped[str] = mapped_column(String(16), index=True, nullable=False)  # daily | weekly | monthly
    analysis_date: Mapped[str] = mapped_column(String(10), nullable=False)
    data_fingerprint: Mapped[str] = mapped_column(String(64), nullable=False)
    summary: Mapped[str] = mapped_column(Text, default="", nullable=False)
    strengths: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    weak_areas: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    actionable_improvements: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    focus_next: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    model: Mapped[str] = mapped_column(String(80), default="", nullable=False)
    created_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, nullable=False)


class HomeInsightCache(Base):
    __tablename__ = "home_insight_cache"

    user_id: Mapped[str] = mapped_column(String(32), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    insight_date: Mapped[str] = mapped_column(String(10), nullable=False)
    data_fingerprint: Mapped[str] = mapped_column(String(64), nullable=False)
    insights: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    model: Mapped[str] = mapped_column(String(80), default="", nullable=False)
    generated_at: Mapped[str] = mapped_column(String(40), default=utc_now_iso, nullable=False)
