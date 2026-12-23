import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  BookOpenCheck,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  FilePlus2,
  Flame,
  Info,
  Play,
  Plus,
  Repeat,
  Sparkles,
  Square,
  Target,
  Timer,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  EmptyState,
  ModalSheet,
  ProgressRing,
  Skeleton,
  SurfaceCard,
} from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";
import { formatClock, formatDuration, formatShortDate, greetingForHour } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DashboardPayload } from "@/types/api";

export function HomePage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [now, setNow] = useState(() => new Date());
  const [scoreInfoOpen, setScoreInfoOpen] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const { data: dash, isLoading, error } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.get<DashboardPayload>("/api/dashboard"),
  });

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["tasks"] });
    qc.invalidateQueries({ queryKey: ["habits"] });
    qc.invalidateQueries({ queryKey: ["analytics"] });
    qc.invalidateQueries({ queryKey: ["sessions"] });
  };

  const toggleTask = useMutation({
    mutationFn: ({ id, next }: { id: string; next: "pending" | "completed" }) =>
      api.patch(`/api/tasks/${id}`, { status: next }),
    onSuccess: () => invalidateAll(),
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Could not update task."),
  });

  const toggleHabit = useMutation({
    mutationFn: (id: string) => api.post(`/api/habits/${id}/toggle`, {}),
    onSuccess: () => invalidateAll(),
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Could not update habit."),
  });

  const startTimer = useMutation({
    mutationFn: () => api.post("/api/learn/sessions/start", { session_type: "focus" }),
    onSuccess: () => {
      toast.success("Focus timer started.");
      invalidateAll();
    },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Could not start timer."),
  });

  const stopTimer = useMutation({
    mutationFn: (id: string) => api.post(`/api/learn/sessions/${id}/stop`, {}),
    onSuccess: () => {
      toast.success("Study session saved.");
      invalidateAll();
    },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Could not stop timer."),
  });

  const dismissReminder = useMutation({
    mutationFn: (id: string) => api.patch(`/api/reminders/${id}`, { dismissed: true }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["reminders"] });
    },
  });

  const snoozeReminder = useMutation({
    mutationFn: (id: string) => api.post(`/api/reminders/${id}/snooze`, { minutes: 30 }),
    onSuccess: () => {
      toast.success("Snoozed for 30 minutes.");
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["reminders"] });
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (error || !dash) {
    return (
      <EmptyState
        icon={<Info className="h-6 w-6" />}
        title="Unable to load your dashboard"
        description={error instanceof ApiError ? error.detail : "Please check your connection and try again."}
        action={
          <Button onClick={() => qc.invalidateQueries({ queryKey: ["dashboard"] })}>Retry</Button>
        }
      />
    );
  }

  const activeElapsed = dash.active_session
    ? Math.max(0, Math.floor((now.getTime() - new Date(dash.active_session.started_at).getTime()) / 1000))
    : 0;
  const studyPct = Math.min(
    100,
    Math.round(((dash.study_today_seconds + activeElapsed) / 60 / Math.max(1, dash.study_target_minutes)) * 100)
  );
  const tasksPct = dash.tasks_today_total
    ? Math.round((dash.tasks_today_completed / dash.tasks_today_total) * 100)
    : 0;
  const habitsDoneCount = dash.habits.filter((h) => h.completed_today).length;
  const dateLabel = now.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const clockLabel = now.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="space-y-4">
      {/* Hero Greeting + Daily Productivity Score */}
      <SurfaceCard className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--ink-muted)]">
              <span>{dateLabel}</span>
              <span>•</span>
              <span className="tabular-nums">{clockLabel}</span>
              {dash.overdue_count > 0 && (
                <Badge tone="danger">{dash.overdue_count} overdue</Badge>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--ink)]">
              {greetingForHour(now.getHours())}, {dash.user_name.split(" ")[0]}
            </h2>
            <p className="text-sm text-[var(--ink-muted)] leading-relaxed max-w-xl">
              {dash.insight}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setScoreInfoOpen(true)}
            className="flex items-center gap-4 self-start sm:self-center rounded-2xl border border-[var(--line)] bg-[var(--bg-canvas)]/70 px-4 py-3 hover:border-[var(--line-strong)] transition cursor-pointer shrink-0"
            aria-label="View daily productivity score breakdown"
          >
            <ProgressRing value={dash.productivity_score} size={78} stroke={7}>
              <span className="text-lg font-extrabold tabular-nums text-[var(--ink)]">
                {dash.productivity_score}
              </span>
              <span className="text-[9px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                Score
              </span>
            </ProgressRing>
            <div className="text-left space-y-1">
              <div className="flex items-center gap-1 text-xs font-bold text-[var(--ink)]">
                <span>Daily Score</span>
                <Info className="h-3.5 w-3.5 text-[var(--ink-subtle)]" />
              </div>
              <div className="flex items-center gap-1 text-xs font-semibold text-[var(--warning)]">
                <Flame className="h-3.5 w-3.5" />
                <span>{dash.current_streak}d streak</span>
              </div>
              <div className="text-[11px] text-[var(--ink-muted)]">Tap for breakdown</div>
            </div>
          </button>
        </div>
      </SurfaceCard>

      {/* Quick Actions Strip */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
        <button
          type="button"
          onClick={() => navigate("/routines?tab=tasks&new=1")}
          className="surface-card rounded-2xl p-3 flex flex-col items-center gap-1.5 min-h-[72px] justify-center hover:border-[var(--accent)] transition cursor-pointer"
        >
          <Plus className="h-5 w-5 text-[var(--accent)]" />
          <span className="text-[11px] font-semibold text-[var(--ink)]">Add Task</span>
        </button>
        <button
          type="button"
          onClick={() => navigate("/routines?tab=habits&new=1")}
          className="surface-card rounded-2xl p-3 flex flex-col items-center gap-1.5 min-h-[72px] justify-center hover:border-[var(--accent)] transition cursor-pointer"
        >
          <Repeat className="h-5 w-5 text-[var(--success)]" />
          <span className="text-[11px] font-semibold text-[var(--ink)]">Add Habit</span>
        </button>
        <button
          type="button"
          onClick={() => navigate("/learn?tab=notes&new=1")}
          className="surface-card rounded-2xl p-3 flex flex-col items-center gap-1.5 min-h-[72px] justify-center hover:border-[var(--accent)] transition cursor-pointer"
        >
          <FilePlus2 className="h-5 w-5 text-indigo-500" />
          <span className="text-[11px] font-semibold text-[var(--ink)]">Add Note</span>
        </button>
        <button
          type="button"
          onClick={() =>
            dash.active_session
              ? stopTimer.mutate(dash.active_session.id)
              : startTimer.mutate()
          }
          className={cn(
            "surface-card rounded-2xl p-3 flex flex-col items-center gap-1.5 min-h-[72px] justify-center hover:border-[var(--accent)] transition cursor-pointer",
            dash.active_session && "border-[var(--accent)] bg-[var(--accent-soft)]"
          )}
        >
          {dash.active_session ? (
            <Square className="h-5 w-5 text-[var(--danger)]" />
          ) : (
            <Play className="h-5 w-5 text-[var(--accent)]" />
          )}
          <span className="text-[11px] font-semibold text-[var(--ink)]">
            {dash.active_session ? formatClock(activeElapsed) : "Focus"}
          </span>
        </button>
        <button
          type="button"
          onClick={() => navigate("/learn?tab=practice")}
          className="surface-card rounded-2xl p-3 flex flex-col items-center gap-1.5 min-h-[72px] justify-center hover:border-[var(--accent)] transition cursor-pointer"
        >
          <Trophy className="h-5 w-5 text-[var(--warning)]" />
          <span className="text-[11px] font-semibold text-[var(--ink)]">Full Mock</span>
        </button>
        <button
          type="button"
          onClick={() => navigate("/max")}
          className="surface-card rounded-2xl p-3 flex flex-col items-center gap-1.5 min-h-[72px] justify-center hover:border-[var(--accent)] transition cursor-pointer"
        >
          <Sparkles className="h-5 w-5 text-violet-500" />
          <span className="text-[11px] font-semibold text-[var(--ink)]">Ask MAX</span>
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <SurfaceCard className="p-4">
          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)] font-medium">
            <span>Tasks Today</span>
            <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-extrabold tabular-nums">
              {dash.tasks_today_completed}/{dash.tasks_today_total}
            </span>
            <span className="text-xs font-semibold text-[var(--ink-muted)]">{tasksPct}%</span>
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-[var(--line)] overflow-hidden">
            <div className="h-full bg-[var(--accent)] rounded-full transition-all" style={{ width: `${tasksPct}%` }} />
          </div>
        </SurfaceCard>

        <SurfaceCard className="p-4">
          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)] font-medium">
            <span>Habits</span>
            <Flame className="h-4 w-4 text-[var(--success)]" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-extrabold tabular-nums">
              {habitsDoneCount}/{dash.habits.length}
            </span>
            <span className="text-xs font-semibold text-[var(--ink-muted)]">done</span>
          </div>
          <div className="mt-2 text-[11px] text-[var(--ink-muted)]">
            Best streak: {dash.longest_streak}d
          </div>
        </SurfaceCard>

        <SurfaceCard className="p-4">
          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)] font-medium">
            <span>Study Focus</span>
            <Timer className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-extrabold tabular-nums">
              {formatDuration(dash.study_today_seconds + activeElapsed)}
            </span>
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-[var(--line)] overflow-hidden">
            <div className="h-full bg-indigo-500 rounded-full transition-all" style={{ width: `${studyPct}%` }} />
          </div>
        </SurfaceCard>

        <SurfaceCard className="p-4">
          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)] font-medium">
            <span>Due Revisions</span>
            <BookOpenCheck className="h-4 w-4 text-[var(--warning)]" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-extrabold tabular-nums">{dash.due_revisions_count}</span>
            <span className="text-xs text-[var(--ink-muted)]">items</span>
          </div>
          <Link to="/learn?tab=revision" className="mt-2 inline-block text-[11px] font-semibold text-[var(--accent)]">
            Open planner →
          </Link>
        </SurfaceCard>
      </div>

      {/* Two-Column Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Today's Tasks */}
        <SurfaceCard className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--ink)]">Today's Tasks</h3>
            <Link to="/routines?tab=tasks" className="text-xs font-semibold text-[var(--accent)]">
              Manage all
            </Link>
          </div>
          {dash.tasks_today.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--line-strong)] p-5 text-center space-y-2">
              <p className="text-xs text-[var(--ink-muted)]">No tasks scheduled for today yet.</p>
              <Button size="sm" variant="soft" onClick={() => navigate("/routines?tab=tasks&new=1")}>
                <Plus className="h-3.5 w-3.5" /> Add first task
              </Button>
            </div>
          ) : (
            <ul className="space-y-2">
              {dash.tasks_today.slice(0, 6).map((t) => (
                <li
                  key={t.id}
                  className="flex items-center gap-3 rounded-xl border border-[var(--line)] px-3 py-2.5 hover:bg-[var(--line)]/40 transition"
                >
                  <button
                    type="button"
                    onClick={() =>
                      toggleTask.mutate({
                        id: t.id,
                        next: t.status === "completed" ? "pending" : "completed",
                      })
                    }
                    aria-label={t.status === "completed" ? "Mark task pending" : "Mark task complete"}
                    className="shrink-0 text-[var(--accent)] cursor-pointer"
                  >
                    {t.status === "completed" ? (
                      <CheckCircle2 className="h-5 w-5 text-[var(--success)]" />
                    ) : (
                      <Circle className="h-5 w-5 text-[var(--ink-subtle)]" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div
                      className={cn(
                        "text-sm font-medium truncate",
                        t.status === "completed" && "line-through text-[var(--ink-muted)]"
                      )}
                    >
                      {t.title}
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-[var(--ink-muted)]">
                      {t.start_time && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {t.start_time}
                        </span>
                      )}
                      <span className="capitalize">{t.category}</span>
                    </div>
                  </div>
                  <Badge
                    tone={t.priority === "high" ? "danger" : t.priority === "medium" ? "warning" : "neutral"}
                  >
                    {t.priority}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </SurfaceCard>

        {/* Habits + Priority Goals */}
        <div className="space-y-4">
          <SurfaceCard className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--ink)]">Daily Habits</h3>
              <Link to="/routines?tab=habits" className="text-xs font-semibold text-[var(--accent)]">
                View history
              </Link>
            </div>
            {dash.habits.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--line-strong)] p-4 text-center space-y-2">
                <p className="text-xs text-[var(--ink-muted)]">Track consistent habits with streaks.</p>
                <Button size="sm" variant="soft" onClick={() => navigate("/routines?tab=habits&new=1")}>
                  <Plus className="h-3.5 w-3.5" /> Add habit
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {dash.habits.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => toggleHabit.mutate(h.id)}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-xl border px-3 py-2 min-h-[42px] text-xs font-semibold transition cursor-pointer",
                      h.completed_today
                        ? "bg-[var(--success-soft)] border-[var(--success)]/40 text-[var(--success)]"
                        : "bg-[var(--card)] border-[var(--line-strong)] text-[var(--ink)] hover:border-[var(--accent)]"
                    )}
                  >
                    {h.completed_today ? <Check className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5 opacity-40" />}
                    <span>{h.name}</span>
                    <span className="text-[10px] opacity-80">
                      {h.current_streak}{h.streak_unit === "weeks" ? "w" : "d"}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </SurfaceCard>

          <SurfaceCard className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--ink)]">Priority Goals</h3>
              <Link to="/routines?tab=goals" className="text-xs font-semibold text-[var(--accent)]">
                All goals
              </Link>
            </div>
            {dash.goals.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)] py-2">
                No active goals yet. Set a short-term or long-term goal in Routines.
              </p>
            ) : (
              <div className="space-y-3">
                {dash.goals.map((g) => (
                  <div key={g.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--ink)] flex items-center gap-1.5 truncate">
                        <Target className="h-3.5 w-3.5 text-[var(--accent)] shrink-0" />
                        <span className="truncate">{g.title}</span>
                      </span>
                      <span className="text-[11px] font-bold tabular-nums text-[var(--ink-muted)] shrink-0">
                        {g.current_value}/{g.target_value} {g.unit}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--line)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--accent)] transition-all"
                        style={{ width: `${g.progress_pct}%` }}
                      />
                    </div>
                    {g.deadline && (
                      <div className="text-[10px] text-[var(--ink-subtle)]">
                        Target date: {formatShortDate(g.deadline)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>
        </div>
      </div>

      {/* Upcoming Reminders */}
      {dash.reminders.length > 0 && (
        <SurfaceCard className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--ink)] flex items-center gap-1.5">
              <Bell className="h-4 w-4 text-[var(--warning)]" /> Upcoming Reminders
            </h3>
            <Link to="/routines?tab=reminders" className="text-xs font-semibold text-[var(--accent)]">
              Manage
            </Link>
          </div>
          <div className="divide-y divide-[var(--line)]">
            {dash.reminders.map((r) => (
              <div key={r.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[var(--ink)] truncate">{r.title}</div>
                  <div className="text-[11px] text-[var(--ink-muted)]">
                    {new Date(r.remind_at).toLocaleString("en-IN", {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button size="sm" variant="secondary" onClick={() => snoozeReminder.mutate(r.id)}>
                    +30m
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => dismissReminder.mutate(r.id)}>
                    Dismiss
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </SurfaceCard>
      )}

      {/* Daily Productivity Score Breakdown Modal */}
      <ModalSheet
        open={scoreInfoOpen}
        onClose={() => setScoreInfoOpen(false)}
        title="Daily Productivity Score"
        subtitle="Computed strictly from today's real progress — capped per category (max 100)."
      >
        <div className="space-y-4">
          {([
            ["Tasks", dash.score_breakdown.tasks, "tasks"],
            ["Habits", dash.score_breakdown.habits, "habits"],
            ["Study Focus", dash.score_breakdown.study, "min"],
            ["Quiz Practice", dash.score_breakdown.quiz, "Qs"],
          ] as const).map(([label, comp, unit]) => {
            const pct = comp.max_points ? Math.round((comp.points / comp.max_points) * 100) : 0;
            return (
              <div key={label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--ink)]">{label}</span>
                  <span className="tabular-nums text-[var(--ink-muted)]">
                    {comp.completed} / {comp.target} {unit} •{" "}
                    <strong className="text-[var(--ink)]">
                      {comp.points}/{comp.max_points} pts
                    </strong>
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--line)] overflow-hidden">
                  <div className="h-full bg-[var(--accent)] rounded-full" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
          <div className="pt-2 border-t border-[var(--line)] flex items-center justify-between text-sm font-bold">
            <span>Total Score</span>
            <span className="text-[var(--accent)] tabular-nums">{dash.productivity_score} / 100</span>
          </div>
          <Button variant="soft" className="w-full" onClick={() => { setScoreInfoOpen(false); navigate("/profile"); }}>
            Customize daily targets in Profile
          </Button>
        </div>
      </ModalSheet>
    </div>
  );
}
