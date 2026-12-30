export interface User {
  id: string;
  name: string;
  email: string;
  bio: string;
  avatar_initials: string;
  avatar_data?: string | null;
  timezone: string;
  created_at: string;
}

export interface UserTargets {
  daily_tasks_target: number;
  daily_habits_target: number;
  daily_study_minutes: number;
  daily_quiz_questions: number;
  theme: "light" | "dark" | "system";
  glass_mode: "standard" | "subtle" | "reduced";
  language?: string;
  reminders_enabled: boolean;
  browser_notifications: boolean;
  daily_review_time: string;
  quiz_reminder_time: string;
  study_reminder_time: string;
}

export interface ProfilePayload {
  user: User;
  targets: UserTargets;
}

export type Priority = "low" | "medium" | "high";
export type TaskCategory = "study" | "work" | "health" | "personal" | "other";

export interface Task {
  id: string;
  title: string;
  description: string;
  scheduled_date: string;
  start_time: string | null;
  end_time: string | null;
  due_date: string | null;
  priority: Priority;
  category: TaskCategory;
  status: "pending" | "completed";
  completed_at: string | null;
  source: "manual" | "ai" | "routine";
  routine_id: string | null;
  is_overdue: boolean;
  created_at: string;
  updated_at: string;
}

export interface Routine {
  id: string;
  title: string;
  description: string;
  frequency: "daily" | "weekly" | "custom";
  days_of_week: number[];
  time_of_day: string;
  duration_minutes: number;
  checklist_items: string[];
  category: string;
  active: boolean;
  due_on_date: boolean;
  log_date: string;
  checked_items: number[];
  completed: boolean;
  progress_pct: number;
}

export interface Habit {
  id: string;
  name: string;
  description?: string;
  category?: string;
  target_per_week?: number;
  color: string;
  active?: boolean;
  completed_today: boolean;
  current_streak: number;
  longest_streak: number;
  streak_unit: "days" | "weeks";
  total_completions?: number;
  history?: { date: string; completed: boolean }[];
}

export interface Milestone {
  id: string;
  title: string;
  done: boolean;
}

export interface Goal {
  id: string;
  title: string;
  description: string;
  horizon: "short_term" | "long_term";
  category: string;
  target_value: number;
  current_value: number;
  unit: string;
  deadline: string | null;
  priority: Priority;
  milestones: Milestone[];
  status: "active" | "completed" | "archived";
  progress_pct: number;
}

export interface Reminder {
  id: string;
  title: string;
  message: string;
  remind_at: string;
  repeat_rule: "none" | "daily" | "weekly";
  related_type: string;
  related_id: string | null;
  dismissed: boolean;
}

export interface Topic {
  id: string;
  subject_id: string;
  is_system: boolean;
  name: string;
  description: string;
  mastery_status: "not_started" | "learning" | "revising" | "mastered";
  confidence: number;
  last_studied_at: string | null;
  next_review_date: string | null;
  review_count: number;
  attempts: number;
  accuracy: number | null;
}

export interface Subject {
  id: string;
  slug: string | null;
  is_system: boolean;
  name: string;
  short_name: string;
  description: string;
  color: string;
  icon: string;
  study_hours: number;
  mastered_count: number;
  topic_count: number;
  topics: Topic[];
}

export interface Note {
  id: string;
  subject_id: string | null;
  topic_id: string | null;
  title: string;
  content: string;
  tags: string[];
  pinned: boolean;
  ai_summary: string | null;
  is_ai_generated?: boolean;
  structured_content?: {
    summary?: string;
    key_concepts?: string[];
    examples?: string[];
    important_points?: string[];
    revision_summary?: string[];
    model?: string;
  } | null;
  created_at: string;
  updated_at: string;
}

export interface Article {
  id: string;
  is_system: boolean;
  content_type: "static_gk" | "current_affairs";
  title: string;
  summary: string;
  category: string;
  published_date: string;
  source_label: string;
  source_url: string | null;
  is_read: boolean;
  is_bookmarked: boolean;
}

export interface RevisionItem {
  id: string;
  topic_id: string | null;
  note_id: string | null;
  title: string;
  scheduled_date: string;
  interval_days: number;
  ease_step: number;
  status: "pending" | "completed";
  completed_at: string | null;
  is_overdue: boolean;
  is_due_today: boolean;
}

export interface StudySession {
  id: string;
  subject_id: string | null;
  topic_id: string | null;
  session_type: "focus" | "study" | "revision" | "mock";
  started_at: string;
  ended_at: string | null;
  duration_seconds: number;
  local_date: string;
  notes: string;
}

export interface QuizQuestion {
  id: string;
  subject_id: string | null;
  subject_name: string;
  subject_short_name: string;
  topic_id: string | null;
  topic_name: string;
  prompt: string;
  options: string[];
  difficulty: "easy" | "medium" | "hard";
  is_system: boolean;
  deleted?: boolean;
  selected_index?: number | null;
  correct_index?: number | null;
  explanation?: string;
}

export interface SectionBreakdown {
  subject_id: string;
  subject_name: string;
  total: number;
  correct: number;
  wrong: number;
  skipped: number;
  score: number;
  max_score: number;
}

export type QuizMode = "daily" | "practice" | "mock_25" | "mock_50" | "mock_100";

export interface QuizAttempt {
  id: string;
  mode: QuizMode;
  attempt_date: string;
  subject_id: string | null;
  topic_id: string | null;
  difficulty: string | null;
  total_questions: number;
  time_limit_seconds: number | null;
  correct_count: number;
  wrong_count: number;
  skipped_count: number;
  score: number;
  max_score: number;
  duration_seconds: number;
  started_at: string;
  completed_at: string | null;
  section_breakdown: SectionBreakdown[];
  correct_marks?: number;
  wrong_penalty?: number;
  answers?: Record<string, number | null>;
  marked_review?: string[];
  questions?: QuizQuestion[];
}

export interface ScoreComponent {
  points: number;
  max_points: number;
  completed: number;
  target: number;
}

export interface WeakTopic {
  topic_id: string;
  topic_name: string;
  subject_id: string;
  subject_name: string;
  attempts: number;
  correct: number;
  accuracy: number;
}

export interface DashboardPayload {
  today: string;
  timezone: string;
  user_name: string;
  productivity_score: number;
  score_breakdown: {
    tasks: ScoreComponent;
    habits: ScoreComponent;
    study: ScoreComponent;
    quiz: ScoreComponent;
  };
  current_streak: number;
  longest_streak: number;
  tasks_today: Task[];
  tasks_today_completed: number;
  tasks_today_total: number;
  overdue_count: number;
  habits: Habit[];
  goals: Goal[];
  study_today_seconds: number;
  study_target_minutes: number;
  due_revisions_count: number;
  active_session: {
    id: string;
    session_type: string;
    started_at: string;
    subject_id: string | null;
  } | null;
  reminders: Reminder[];
  insight: string;
  weak_topics: WeakTopic[];
}

export interface AnalyticsPayload {
  range: "daily" | "weekly" | "monthly";
  days: number;
  start_date: string;
  end_date: string;
  kpis: {
    avg_score: number;
    task_completion_rate: number;
    tasks_completed: number;
    tasks_total: number;
    overdue_tasks: number;
    habit_consistency_rate: number;
    study_hours: number;
    quiz_accuracy: number;
    quiz_attempts_count: number;
    current_streak: number;
    longest_streak: number;
    goals_total: number;
    goals_completed: number;
    goals_avg_progress: number;
  };
  daily_trend: {
    date: string;
    score: number;
    study_minutes: number;
    tasks_completed: number;
    habits_completed: number;
    quiz_answered: number;
  }[];
  subject_breakdown: {
    subject_id: string;
    name: string;
    short_name: string;
    color: string;
    attempts: number;
    correct: number;
    accuracy: number;
    study_hours: number;
  }[];
  habit_heatmap: { date: string; completed: number; total: number; ratio: number }[];
  focus_by_type: { type: string; minutes: number }[];
  mock_history: {
    id: string;
    date: string;
    mode: QuizMode;
    score: number;
    max_score: number;
    percentage: number;
  }[];
  weak_topics: WeakTopic[];
  strong_topics: WeakTopic[];
  insights: {
    kind: string;
    title: string;
    detail: string;
    cta: string;
    topic_id?: string;
    subject_id?: string;
  }[];
}

export interface IntelligenceStatus {
  configured: boolean;
  provider: string;
  model: string | null;
  key_set: boolean;
  missing_env: string[];
  message: string;
}

export interface LearningPreferences {
  preferred_subject_ids: string[];
  preferred_difficulty: "mixed" | "easy" | "medium" | "hard";
  daily_quiz_count: number;
  auto_generate_daily: boolean;
  updated_at?: string;
}

export interface GeneratedDailyQuiz {
  id: string;
  quiz_date: string;
  title: string;
  subject_ids: string[];
  subject_names: string[];
  difficulty: "mixed" | "easy" | "medium" | "hard";
  question_count: number;
  question_ids: string[];
  is_auto_daily: boolean;
  source: string;
  model: string;
  created_at: string;
}

export interface DailyQuizResponse {
  today: string;
  configured: boolean;
  status: IntelligenceStatus;
  preferences: LearningPreferences;
  today_quiz: GeneratedDailyQuiz | null;
  history: GeneratedDailyQuiz[];
  error?: string | null;
}

export interface AnalysisPoint {
  title: string;
  detail: string;
  action?: string;
}

export interface ProgressAnalysisData {
  range: "daily" | "weekly" | "monthly";
  analysis_date: string;
  summary: string;
  strengths: AnalysisPoint[];
  weak_areas: AnalysisPoint[];
  actionable_improvements: string[];
  focus_next: string;
  model: string;
  created_at: string;
  cached: boolean;
}

export interface ProgressAnalysisResponse {
  configured: boolean;
  analysis: ProgressAnalysisData | null;
  needs_data?: boolean;
  message?: string;
  error?: string | null;
}

export type HomeInsightCategory =
  | "Performance"
  | "Study"
  | "Consistency"
  | "Recommendation"
  | "Focus"
  | "Goals";

export interface HomeInsight {
  category: HomeInsightCategory;
  message: string;
  tone: "positive" | "attention" | "neutral";
  highlights?: string[];
  improvements?: string[];
}

export interface HomeInsightsResponse {
  configured: boolean;
  needs_data?: boolean;
  insights: HomeInsight[];
  cached: boolean;
  model?: string;
  generated_at?: string | null;
  message?: string;
  error?: string | null;
}
