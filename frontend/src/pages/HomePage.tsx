import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ChevronRight,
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
    onSuccess: invalidateAll,
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Could not update task."),
  });

  const toggleHabit = useMutation({
    mutationFn: (id: string) => api.post(`/api/habits/${id}/toggle`, {}),
    onSuccess: invalidateAll,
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
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-52 w-full" />
      </div>
    );
  }

  if (error || !dash) {
    return (
      <EmptyState
        icon={<Info className="h-6 w-6" />}
        title="Unable to load your dashboard"
        description={error instanceof ApiError ? error.detail : "Please check your connection and try again."}
        action={<Button onClick={() => qc.invalidateQueries({ queryKey: ["dashboard"] })}>Retry</Button>}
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

  const quickActions = [
    { label: "Add Task", icon: Plus, color: "text-[var(--accent)]", onClick: () => navigate("/routines?tab=tasks&new=1") },
    { label: "Add Habit", icon: Repeat, color: "text-[var(--success)]", onClick: () => navigate("/routines?tab=habits&new=1") },
    { label: "Add Note", icon: FilePlus2, color: "text-indigo-500", onClick: () => navigate("/learn?tab=notes&new=1") },
    {
      label: dash.active_session ? formatClock(activeElapsed) : "Focus",
      icon: dash.active_session ? Square : Play,
      color: dash.active_session ? "text-[var(--danger)]" : "text-[var(--accent)]",
      active: Boolean(dash.active_session),
      onClick: () => (dash.active_session ? stopTimer.mutate(dash.active_session.id) : startTimer.mutate()),
    },
    { label: "Full Mock", icon: Trophy, color: "text-[var(--warning)]", onClick: () => navigate("/learn?tab=practice") },
    { label: "Ask MAX", icon: Sparkles, color: "text-violet-500", onClick: () => navigate("/max") },
  ];

  return (
    <div className="space-y-4">
      {/* Unified Command Center Card: Greeting + Score + Integrated Quick Actions */}
      <SurfaceCard className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--ink-subtle)]">
              <span>{dateLabel}</span>
              <span>•</span>
              <span className="tabular-nums">{clockLabel}</span>
              {dash.overdue_count > 0 && <Badge tone="danger">{dash.overdue_count} overdue</Badge>}
            </div>
            <h2 className="text-[22px] sm:text-[26px] font-extrabold tracking-[-0.025em] leading-tight text-[var(--ink)]">
              {greetingForHour(now.getHours())}, {dash.user_name.split(" ")[0]}
            </h2>
            <p className="text-[13.5px] text-[var(--ink-muted)] leading-relaxed max-w-lg">
              {dash.insight}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setScoreInfoOpen(true)}
            className="surface-inset w-full sm:w-auto flex items-center justify-between sm:justify-start gap-4 rounded-2xl px-4 py-3 hover:border-[var(--line-strong)] transition cursor-pointer shrink-0"
            aria-label="View daily productivity score breakdown"
          >
            <div className="flex items-center gap-3.5">
              <ProgressRing value={dash.productivity_score} size={70} stroke={6.5}>
                <span className="text-[17px] font-extrabold tabular-nums text-[var(--ink)] leading-none">
                  {dash.productivity_score}
                </span>
                <span className="text-[9px] font-semibold uppercase tracking-wide text-[var(--ink-subtle)] mt-0.5">
                  Score
                </span>
              </ProgressRing>
              <div className="text-left space-y-0.5">
                <div className="flex items-center gap-1 text-[13px] font-bold text-[var(--ink)]">
                  <span>Daily Score</span>
                  <Info className="h-3.5 w-3.5 text-[var(--ink-subtle)]" />
                </div>
                <div className="flex items-center gap-1 text-xs font-semibold text-[var(--warning)]">
                  <Flame className="h-3.5 w-3.5" />
                  <span>{dash.current_streak}d streak • Best {dash.longest_streak}d</span>
                </div>
                <div className="text-[11px] text-[var(--ink-subtle)]">Tap for formula breakdown</div>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-[var(--ink-subtle)] sm:hidden shrink-0" />
          </button>
        </div>

        {/* Integrated Quick Actions (clean pill rail instead of 6 competing boxes) */}
        <div className="pt-4 border-t border-[var(--line)]">
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {quickActions.map(({ label, icon: Icon, color, active, onClick }) => (
              <button
                key={label}
                type="button"
                onClick={onClick}
                className={cn(
                  "flex items-center justify-center gap-1.5 min-h-[42px] px-2.5 rounded-xl text-[12px] font-semibold transition cursor-pointer active:scale-[0.98]",
                  active
                    ? "bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/30"
                    : "surface-inset text-[var(--ink)] hover:border-[var(--line-strong)]"
                )}
              >
                <Icon className={cn("h-4 w-4 shrink-0", color)} />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
        </div>
      </SurfaceCard>

      {/* Single Grouped KPI Strip (hairline dividers — zero box clutter) */}
      <SurfaceCard className="p-0 overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--line)]">
          <div className="p-4 space-y-2 border-r lg:border-r-0 border-[var(--line)]">
            <div className="flex items-center justify-between text-[11.5px] font-medium text-[var(--ink-muted)]">
              <span>Tasks Today</span>
              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent)]" />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[22px] font-extrabold tabular-nums tracking-[-0.02em]">
                {dash.tasks_today_completed}/{dash.tasks_today_total}
              </span>
              <span className="text-xs font-semibold text-[var(--ink-subtle)]">{tasksPct}%</span>
            </div>
            <div className="h-1 rounded-full bg-[var(--line)] overflow-hidden">
              <div className="h-full bg-[var(--accent)] rounded-full transition-all" style={{ width: `${tasksPct}%` }} />
            </div>
          </div>

          <div className="p-4 space-y-2">
            <div className="flex items-center justify-between text-[11.5px] font-medium text-[var(--ink-muted)]">
              <span>Habits</span>
              <Flame className="h-3.5 w-3.5 text-[var(--success)]" />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[22px] font-extrabold tabular-nums tracking-[-0.02em]">
                {habitsDoneCount}/{dash.habits.length}
              </span>
              <span className="text-xs text-[var(--ink-subtle)]">done</span>
            </div>
            <div className="text-[11px] text-[var(--ink-muted)]">
              Best streak: {dash.longest_streak}d
            </div>
          </div>

          <div className="p-4 space-y-2 border-r lg:border-r-0 border-[var(--line)]">
            <div className="flex items-center justify-between text-[11.5px] font-medium text-[var(--ink-muted)]">
              <span>Study Focus</span>
              <Timer className="h-3.5 w-3.5 text-indigo-500" />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[22px] font-extrabold tabular-nums tracking-[-0.02em]">
                {formatDuration(dash.study_today_seconds + activeElapsed)}
              </span>
              <span className="text-xs font-semibold text-[var(--ink-subtle)]">{studyPct}%</span>
            </div>
            <div className="text-[11px] text-[var(--ink-muted)]">
              Target: {dash.study_target_minutes} min/day
            </div>
          </div>

          <div className="p-4 space-y-2">
            <div className="flex items-center justify-between text-[11.5px] font-medium text-[var(--ink-muted)]">
              <span>Due Revisions</span>
              <BookOpenCheck className="h-3.5 w-3.5 text-[var(--warning)]" />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[22px] font-extrabold tabular-nums tracking-[-0.02em]">
                {dash.due_revisions_count}
              </span>
              <span className="text-xs text-[var(--ink-subtle)]">due</span>
            </div>
            <Link to="/learn?tab=revision" className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--accent)] hover:underline">
              Open planner <ChevronRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </SurfaceCard>

      {/* Two-Column Main Grid — items-start prevents awkward stretching */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Today's Tasks */}
        <SurfaceCard className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-[14px] font-bold tracking-[-0.01em] text-[var(--ink)]">Today's Tasks</h3>
            <Link to="/routines?tab=tasks" className="text-xs font-semibold text-[var(--accent)] hover:underline">
              Manage all
            </Link>
          </div>
          {dash.tasks_today.length === 0 ? (
            <div className="surface-inset rounded-2xl p-5 text-center space-y-2.5">
              <p className="text-xs text-[var(--ink-muted)]">Nothing scheduled for today yet.</p>
              <Button size="sm" variant="soft" onClick={() => navigate("/routines?tab=tasks&new=1")}>
                <Plus className="h-3.5 w-3.5" /> Add Task
              </Button>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--line)] -mx-1">
              {dash.tasks_today.slice(0, 6).map((t) => (
                <li key={t.id} className="flex items-center gap-3 px-2 py-2.5 rounded-xl hover:bg-[var(--card-hover)] transition">
                  <button
                    type="button"
                    onClick={() =>
                      toggleTask.mutate({
                        id: t.id,
                        next: t.status === "completed" ? "pending" : "completed",
                      })
                    }
                    aria-label={t.status === "completed" ? "Mark task pending" : "Mark task complete"}
                    className="shrink-0 cursor-pointer p-0.5"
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
                        "text-[13.5px] font-semibold truncate",
                        t.status === "completed" && "line-through text-[var(--ink-muted)]"
                      )}
                    >
                      {t.title}
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-[var(--ink-subtle)]">
                      {t.start_time && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {t.start_time}
                        </span>
                      )}
                      <span className="capitalize">{t.category}</span>
                    </div>
                  </div>
                  <Badge tone={t.priority === "high" ? "danger" : t.priority === "medium" ? "warning" : "neutral"}>
                    {t.priority}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </SurfaceCard>

        {/* Right Stack: Habits + Priority Goals */}
        <div className="lg:col-span-5 space-y-4">
          <SurfaceCard className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-bold tracking-[-0.01em] text-[var(--ink)]">Daily Habits</h3>
              <Link to="/routines?tab=habits" className="text-xs font-semibold text-[var(--accent)] hover:underline">
                View history
              </Link>
            </div>
            {dash.habits.length === 0 ? (
              <div className="surface-inset rounded-2xl p-4 text-center space-y-2">
                <p className="text-xs text-[var(--ink-muted)]">Track consistent habits with streaks.</p>
                <Button size="sm" variant="soft" onClick={() => navigate("/routines?tab=habits&new=1")}>
                  <Plus className="h-3.5 w-3.5" /> Add Habit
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
                      "inline-flex items-center gap-2 rounded-xl border px-3 py-2 min-h-[40px] text-xs font-semibold transition cursor-pointer active:scale-[0.98]",
                      h.completed_today
                        ? "bg-[var(--success-soft)] border-[var(--success)]/35 text-[var(--success)]"
                        : "bg-[var(--card-inset)] border-transparent text-[var(--ink)] hover:border-[var(--line-strong)]"
                    )}
                  >
                    {h.completed_today ? <Check className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5 opacity-40" />}
                    <span>{h.name}</span>
                    <span className="text-[10px] opacity-80 tabular-nums">
                      {h.current_streak}{h.streak_unit === "weeks" ? "w" : "d"}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </SurfaceCard>

          <SurfaceCard className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-bold tracking-[-0.01em] text-[var(--ink)]">Priority Goals</h3>
              <Link to="/routines?tab=goals" className="text-xs font-semibold text-[var(--accent)] hover:underline">
                All goals
              </Link>
            </div>
            {dash.goals.length === 0 ? (
              <div className="surface-inset rounded-2xl p-4 flex items-center justify-between gap-2">
                <p className="text-xs text-[var(--ink-muted)]">No active goals yet.</p>
                <Button size="sm" variant="soft" onClick={() => navigate("/routines?tab=goals&new=1")}>
                  Add Goal
                </Button>
              </div>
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
                      <div className="h-full rounded-full bg-[var(--accent)] transition-all" style={{ width: `${g.progress_pct}%` }} />
                    </div>
                    {g.deadline && (
                      <div className="text-[10px] text-[var(--ink-subtle)]">
                        Target: {formatShortDate(g.deadline)}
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
            <h3 className="text-[14px] font-bold flex items-center gap-1.5">
              <Bell className="h-4 w-4 text-[var(--warning)]" /> Upcoming Reminders
            </h3>
            <Link to="/routines?tab=reminders" className="text-xs font-semibold text-[var(--accent)] hover:underline">
              Manage
            </Link>
          </div>
          <div className="divide-y divide-[var(--line)]">
            {dash.reminders.map((r) => (
              <div key={r.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[var(--ink)] truncate">{r.title}</div>
                  <div className="text-[11px] text-[var(--ink-subtle)]">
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
          <div className="pt-3 border-t border-[var(--line)] flex items-center justify-between text-sm font-bold">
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
