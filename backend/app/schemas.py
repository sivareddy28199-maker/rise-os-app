from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
TIME_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
MONTH_RE = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")


def validate_date_str(v: str | None) -> str | None:
    if v is None or v == "":
        return None
    if not DATE_RE.match(v):
        raise ValueError("Date must be YYYY-MM-DD.")
    return v


def validate_time_str(v: str | None) -> str | None:
    if v is None or v == "":
        return None
    if not TIME_RE.match(v):
        raise ValueError("Time must be HH:MM (24-hour).")
    return v


# ---------------------------------------------------------------------------
# Auth & Profile
# ---------------------------------------------------------------------------
class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=8, max_length=128)
    timezone: str = Field(default="Asia/Kolkata", max_length=64)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        val = v.strip().lower()
        if "@" not in val or "." not in val.split("@")[-1]:
            raise ValueError("Please enter a valid email address.")
        return val


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=128)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class DeleteAccountRequest(BaseModel):
    password: str = Field(min_length=1, max_length=128)


class ResetDataRequest(BaseModel):
    scope: Literal["progress_only", "everything"] = "progress_only"
    confirm_text: str = Field(min_length=1, max_length=20)


AVATAR_DATA_RE = re.compile(r"^data:image/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$")
MAX_AVATAR_DATA_LEN = 350_000


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    email: str
    bio: str
    avatar_initials: str
    avatar_data: str | None = None
    timezone: str
    created_at: str


class TargetsOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    daily_tasks_target: int
    daily_habits_target: int
    daily_study_minutes: int
    daily_quiz_questions: int
    theme: str
    glass_mode: str
    language: str = "en"
    reminders_enabled: bool
    browser_notifications: bool
    daily_review_time: str
    quiz_reminder_time: str
    study_reminder_time: str


class ProfileUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    bio: str | None = Field(default=None, max_length=400)
    avatar_data: str | None = None
    timezone: str | None = Field(default=None, max_length=64)
    daily_tasks_target: int | None = Field(default=None, ge=1, le=50)
    daily_habits_target: int | None = Field(default=None, ge=1, le=30)
    daily_study_minutes: int | None = Field(default=None, ge=15, le=960)
    daily_quiz_questions: int | None = Field(default=None, ge=1, le=200)
    theme: Literal["light", "dark", "system"] | None = None
    glass_mode: Literal["standard", "subtle", "reduced"] | None = None
    language: Literal["en"] | None = None
    reminders_enabled: bool | None = None
    browser_notifications: bool | None = None
    daily_review_time: str | None = None
    quiz_reminder_time: str | None = None
    study_reminder_time: str | None = None

    @field_validator("avatar_data")
    @classmethod
    def check_avatar_data(cls, v: str | None) -> str | None:
        if v is None or v == "":
            return None
        if len(v) > MAX_AVATAR_DATA_LEN:
            raise ValueError("Profile photo is too large. Please crop or pick a smaller image.")
        if not AVATAR_DATA_RE.match(v):
            raise ValueError("Profile photo must be a JPEG, PNG, or WebP image.")
        return v

    @field_validator("daily_review_time", "quiz_reminder_time", "study_reminder_time")
    @classmethod
    def check_times(cls, v: str | None) -> str | None:
        return validate_time_str(v)


# ---------------------------------------------------------------------------
# Routines Domain
# ---------------------------------------------------------------------------
Priority = Literal["low", "medium", "high"]
TaskCategory = Literal["study", "work", "health", "personal", "other"]


class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=1000)
    scheduled_date: str | None = None
    start_time: str | None = None
    end_time: str | None = None
    due_date: str | None = None
    priority: Priority = "medium"
    category: TaskCategory = "study"

    @field_validator("scheduled_date", "due_date")
    @classmethod
    def check_dates(cls, v: str | None) -> str | None:
        return validate_date_str(v)

    @field_validator("start_time", "end_time")
    @classmethod
    def check_t(cls, v: str | None) -> str | None:
        return validate_time_str(v)


class TaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=1000)
    scheduled_date: str | None = None
    start_time: str | None = None
    end_time: str | None = None
    due_date: str | None = None
    priority: Priority | None = None
    category: TaskCategory | None = None
    status: Literal["pending", "completed"] | None = None

    @field_validator("scheduled_date", "due_date")
    @classmethod
    def check_dates(cls, v: str | None) -> str | None:
        return validate_date_str(v)

    @field_validator("start_time", "end_time")
    @classmethod
    def check_t(cls, v: str | None) -> str | None:
        return validate_time_str(v)


class RoutineCreate(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    description: str = Field(default="", max_length=500)
    frequency: Literal["daily", "weekly", "custom"] = "daily"
    days_of_week: list[int] = Field(default_factory=lambda: [0, 1, 2, 3, 4, 5, 6])
    time_of_day: str = "07:00"
    duration_minutes: int = Field(default=30, ge=5, le=480)
    checklist_items: list[str] = Field(default_factory=list, max_length=25)
    category: str = Field(default="study", max_length=32)
    active: bool = True

    @field_validator("time_of_day")
    @classmethod
    def check_t(cls, v: str) -> str:
        res = validate_time_str(v)
        return res or "07:00"

    @field_validator("days_of_week")
    @classmethod
    def check_days(cls, v: list[int]) -> list[int]:
        return sorted({d for d in v if 0 <= d <= 6}) or [0, 1, 2, 3, 4, 5, 6]


class RoutineUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=500)
    frequency: Literal["daily", "weekly", "custom"] | None = None
    days_of_week: list[int] | None = None
    time_of_day: str | None = None
    duration_minutes: int | None = Field(default=None, ge=5, le=480)
    checklist_items: list[str] | None = None
    category: str | None = Field(default=None, max_length=32)
    active: bool | None = None


class RoutineLogRequest(BaseModel):
    log_date: str | None = None
    checked_items: list[int] = Field(default_factory=list)


class HabitCreate(BaseModel):
    name: str = Field(min_length=1, max_length=140)
    description: str = Field(default="", max_length=400)
    category: str = Field(default="personal", max_length=32)
    target_per_week: int = Field(default=7, ge=1, le=7)
    color: str = Field(default="#007aff", max_length=20)
    active: bool = True


class HabitUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=140)
    description: str | None = Field(default=None, max_length=400)
    category: str | None = Field(default=None, max_length=32)
    target_per_week: int | None = Field(default=None, ge=1, le=7)
    color: str | None = Field(default=None, max_length=20)
    active: bool | None = None


class HabitToggleRequest(BaseModel):
    log_date: str | None = None


class MilestoneSchema(BaseModel):
    id: str = Field(min_length=1, max_length=40)
    title: str = Field(min_length=1, max_length=200)
    done: bool = False


class GoalCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=800)
    horizon: Literal["short_term", "long_term"] = "short_term"
    category: str = Field(default="study", max_length=32)
    target_value: float = Field(default=100.0, gt=0)
    current_value: float = Field(default=0.0, ge=0)
    unit: str = Field(default="%", max_length=24)
    deadline: str | None = None
    priority: Priority = "medium"
    milestones: list[MilestoneSchema] = Field(default_factory=list)

    @field_validator("deadline")
    @classmethod
    def check_d(cls, v: str | None) -> str | None:
        return validate_date_str(v)


class GoalUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=800)
    horizon: Literal["short_term", "long_term"] | None = None
    category: str | None = Field(default=None, max_length=32)
    target_value: float | None = Field(default=None, gt=0)
    current_value: float | None = Field(default=None, ge=0)
    unit: str | None = Field(default=None, max_length=24)
    deadline: str | None = None
    priority: Priority | None = None
    milestones: list[MilestoneSchema] | None = None
    status: Literal["active", "completed", "archived"] | None = None

    @field_validator("deadline")
    @classmethod
    def check_d(cls, v: str | None) -> str | None:
        return validate_date_str(v)


class ReminderCreate(BaseModel):
    title: str = Field(min_length=1, max_length=180)
    message: str = Field(default="", max_length=400)
    remind_at: str = Field(min_length=10, max_length=40)
    repeat_rule: Literal["none", "daily", "weekly"] = "none"
    related_type: Literal["task", "habit", "revision", "custom"] = "custom"
    related_id: str | None = None


class ReminderUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=180)
    message: str | None = Field(default=None, max_length=400)
    remind_at: str | None = Field(default=None, min_length=10, max_length=40)
    repeat_rule: Literal["none", "daily", "weekly"] | None = None
    dismissed: bool | None = None


class ReminderSnoozeRequest(BaseModel):
    minutes: int = Field(default=15, ge=5, le=1440)


# ---------------------------------------------------------------------------
# Learn Domain
# ---------------------------------------------------------------------------
class SubjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    short_name: str = Field(min_length=1, max_length=32)
    description: str = Field(default="", max_length=400)
    color: str = Field(default="#007aff", max_length=20)
    icon: str = Field(default="book-open", max_length=32)


class SubjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    short_name: str | None = Field(default=None, min_length=1, max_length=32)
    description: str | None = Field(default=None, max_length=400)
    color: str | None = Field(default=None, max_length=20)
    icon: str | None = Field(default=None, max_length=32)


class TopicCreate(BaseModel):
    subject_id: str
    name: str = Field(min_length=1, max_length=140)
    description: str = Field(default="", max_length=400)


class TopicUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=140)
    description: str | None = Field(default=None, max_length=400)


class TopicProgressUpdate(BaseModel):
    mastery_status: Literal["not_started", "learning", "revising", "mastered"]
    confidence: int = Field(default=3, ge=1, le=5)
    next_review_date: str | None = None

    @field_validator("next_review_date")
    @classmethod
    def check_d(cls, v: str | None) -> str | None:
        return validate_date_str(v)


class NoteCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    content: str = Field(default="", max_length=50000)
    subject_id: str | None = None
    topic_id: str | None = None
    tags: list[str] = Field(default_factory=list, max_length=20)
    pinned: bool = False


class NoteUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    content: str | None = Field(default=None, max_length=50000)
    subject_id: str | None = None
    topic_id: str | None = None
    tags: list[str] | None = None
    pinned: bool | None = None
    ai_summary: str | None = None


class RevisionCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    topic_id: str | None = None
    note_id: str | None = None
    scheduled_date: str | None = None

    @field_validator("scheduled_date")
    @classmethod
    def check_d(cls, v: str | None) -> str | None:
        return validate_date_str(v)


class StudySessionStart(BaseModel):
    subject_id: str | None = None
    topic_id: str | None = None
    session_type: Literal["focus", "study", "revision", "mock"] = "focus"
    notes: str = Field(default="", max_length=500)


class StudySessionStop(BaseModel):
    notes: str | None = Field(default=None, max_length=500)
    duration_seconds_override: int | None = Field(default=None, ge=0, le=86400)


class StudySessionUpdate(BaseModel):
    notes: str | None = Field(default=None, max_length=500)
    subject_id: str | None = None
    topic_id: str | None = None


def _validate_http_url(v: str | None) -> str | None:
    if v is None:
        return None
    cleaned = v.strip()
    if not cleaned:
        return None
    if not re.match(r"^https?://", cleaned, re.IGNORECASE):
        raise ValueError("Source URL must start with http:// or https://")
    return cleaned


class ArticleCreate(BaseModel):
    content_type: Literal["static_gk", "current_affairs"] = "current_affairs"
    title: str = Field(min_length=1, max_length=240)
    summary: str = Field(default="", max_length=10000)
    category: str = Field(default="General", max_length=60)
    published_date: str | None = None
    source_label: str = Field(default="Personal Note", max_length=120)
    source_url: str | None = Field(default=None, max_length=400)

    @field_validator("published_date")
    @classmethod
    def check_d(cls, v: str | None) -> str | None:
        return validate_date_str(v)

    @field_validator("source_url")
    @classmethod
    def check_url(cls, v: str | None) -> str | None:
        return _validate_http_url(v)


class ArticleUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=240)
    summary: str | None = Field(default=None, max_length=10000)
    category: str | None = Field(default=None, max_length=60)
    published_date: str | None = None
    source_label: str | None = Field(default=None, max_length=120)
    source_url: str | None = Field(default=None, max_length=400)

    @field_validator("published_date")
    @classmethod
    def check_d(cls, v: str | None) -> str | None:
        return validate_date_str(v)

    @field_validator("source_url")
    @classmethod
    def check_url(cls, v: str | None) -> str | None:
        return _validate_http_url(v)


class ArticleStateUpdate(BaseModel):
    is_read: bool | None = None
    is_bookmarked: bool | None = None


# ---------------------------------------------------------------------------
# Quizzes & Mock Tests
# ---------------------------------------------------------------------------
class QuestionCreate(BaseModel):
    subject_id: str
    topic_id: str
    prompt: str = Field(min_length=3, max_length=2000)
    options: list[str] = Field(min_length=4, max_length=4)
    correct_index: int = Field(ge=0, le=3)
    explanation: str = Field(default="", max_length=2000)
    difficulty: Literal["easy", "medium", "hard"] = "medium"


class QuestionUpdate(BaseModel):
    prompt: str | None = Field(default=None, min_length=3, max_length=2000)
    options: list[str] | None = Field(default=None, min_length=4, max_length=4)
    correct_index: int | None = Field(default=None, ge=0, le=3)
    explanation: str | None = Field(default=None, max_length=2000)
    difficulty: Literal["easy", "medium", "hard"] | None = None


class BulkQuestionsCreate(BaseModel):
    questions: list[QuestionCreate] = Field(min_length=1, max_length=25)


class QuizStartRequest(BaseModel):
    mode: Literal["daily", "practice", "mock_25", "mock_50", "mock_100"] = "practice"
    subject_id: str | None = None
    topic_id: str | None = None
    difficulty: Literal["easy", "medium", "hard"] | None = None
    count: int = Field(default=10, ge=1, le=100)


class QuizProgressSave(BaseModel):
    answers: dict[str, int | None] = Field(default_factory=dict)
    marked_review: list[str] = Field(default_factory=list)
    duration_seconds: int = Field(default=0, ge=0, le=28800)


class QuizSubmitRequest(BaseModel):
    answers: dict[str, int | None] = Field(default_factory=dict)
    marked_review: list[str] = Field(default_factory=list)
    duration_seconds: int = Field(default=0, ge=0, le=28800)


# ---------------------------------------------------------------------------
# Intelligent Learning & Analytics (Gemini-powered)
# ---------------------------------------------------------------------------
class LearningPreferencesUpdate(BaseModel):
    preferred_subject_ids: list[str] | None = Field(default=None, max_length=12)
    preferred_difficulty: Literal["mixed", "easy", "medium", "hard"] | None = None
    daily_quiz_count: int | None = Field(default=None, ge=3, le=20)
    auto_generate_daily: bool | None = None


class DailyQuizGenerateRequest(BaseModel):
    subject_ids: list[str] | None = Field(default=None, max_length=12)
    difficulty: Literal["mixed", "easy", "medium", "hard"] | None = None
    count: int | None = Field(default=None, ge=3, le=20)
    force: bool = False


class SmartNoteGenerateRequest(BaseModel):
    subject_id: str | None = None
    topic_id: str | None = None
    custom_topic: str | None = Field(default=None, min_length=2, max_length=160)
    force: bool = False
