import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  BookOpen,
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
  TrendingUp,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import CometDial from "@/components/home/CometDial";
import {
  Badge,
  Button,
  EmptyState,
  ModalSheet,
  Skeleton,
  SurfaceCard,
} from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";
import { formatClock, formatDuration, formatShortDate, greetingForHour } from "@/lib/format";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import type { DashboardPayload } from "@/types/api";

export function HomePage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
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

  const markAllDone = useMutation({
    mutationFn: async (ids: string[]) => {
      await Promise.all(ids.map((id) => api.patch(`/api/tasks/${id}`, { status: "completed" })));
    },
    onSuccess: () => {
      toast.success("All today's tasks marked complete.");
      invalidateAll();
    },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Could not update tasks."),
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
  const habitsDoneCount = dash.habits.filter((h) => h.completed_today).length;
  const pendingTaskIds = dash.tasks_today.filter((t) => t.status !== "completed").map((t) => t.id);

  const scoreLabel =
    dash.productivity_score >= 80
      ? "Excellent!"
      : dash.productivity_score >= 50
      ? "On track!"
      : dash.productivity_score > 0
      ? "Good start!"
      : "Let's begin!";

  const scoreSub =
    dash.productivity_score >= 80
      ? "Keep going!"
      : dash.current_streak > 0
      ? `${dash.current_streak}d streak • Best ${dash.longest_streak}d`
      : "Complete a task to build momentum";

  const firstName = dash.user_name.split(" ")[0];
  const dateLabel = now.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });

  const quickActions = [
    { label: "Add Task", icon: Plus, color: "text-[#2575fc]", bg: "bg-[#e8f1ff] dark:bg-[#2575fc]/20", onClick: () => navigate("/routines?tab=tasks&new=1") },
    { label: "Add Habit", icon: Repeat, color: "text-[#0ea371]", bg: "bg-[#e6f7f1] dark:bg-[#0ea371]/20", onClick: () => navigate("/routines?tab=habits&new=1") },
    { label: "Add Note", icon: FilePlus2, color: "text-[#7c5dfa]", bg: "bg-[#f0ecff] dark:bg-[#7c5dfa]/20", onClick: () => navigate("/learn?tab=notes&new=1") },
    {
      label: dash.active_session ? formatClock(activeElapsed) : "Focus",
      icon: dash.active_session ? Square : Play,
      color: dash.active_session ? "text-[#e03c48]" : "text-[#2575fc]",
      bg: dash.active_session ? "bg-[#fdecef] dark:bg-[#e03c48]/20" : "bg-[#e8f1ff] dark:bg-[#2575fc]/20",
      active: Boolean(dash.active_session),
      onClick: () => (dash.active_session ? stopTimer.mutate(dash.active_session.id) : startTimer.mutate()),
    },
    { label: "Full Mock", icon: Trophy, color: "text-[#e08209]", bg: "bg-[#fff4e5] dark:bg-[#e08209]/20", onClick: () => navigate("/learn?tab=practice") },
    { label: "Ask MAX", icon: Sparkles, color: "text-[#7c5dfa]", bg: "bg-[#f0ecff] dark:bg-[#7c5dfa]/20", onClick: () => navigate("/max") },
  ];

  const overviewTiles = [
    {
      label: "Tasks",
      value: `${dash.tasks_today_completed}/${dash.tasks_today_total}`,
      icon: CheckCircle2,
      iconBg: "bg-gradient-to-br from-[#34d399] to-[#0ea371]",
      to: "/routines?tab=tasks",
    },
    {
      label: "Habits",
      value: `${habitsDoneCount}/${dash.habits.length}`,
      icon: Repeat,
      iconBg: "bg-gradient-to-br from-[#2dd4bf] to-[#0ea5e9]",
      to: "/routines?tab=habits",
    },
    {
      label: "Study",
      value: formatDuration(dash.study_today_seconds + activeElapsed),
      icon: Clock,
      iconBg: "bg-gradient-to-br from-[#60a5fa] to-[#2575fc]",
      to: "/learn?tab=timer",
    },
    {
      label: "Goals",
      value: String(dash.goals.length),
      icon: Trophy,
      iconBg: "bg-gradient-to-br from-[#fbbf24] to-[#f59e0b]",
      to: "/routines?tab=goals",
    },
  ];

  return (
    <div className="space-y-4">
      {/* Greeting Header directly on the luminous glass backdrop */}
      <div className="flex items-start justify-between gap-3 px-0.5">
        <div className="space-y-0.5 min-w-0">
          <h2 className="text-[24px] sm:text-[28px] font-extrabold tracking-[-0.03em] leading-tight text-[var(--ink)]">
            {greetingForHour(now.getHours())}, {firstName}!
          </h2>
          <p className="text-[13.5px] font-medium text-[var(--ink-muted)] flex flex-wrap items-center gap-1.5">
            <span>Let&apos;s make today productive</span>
            <span className="text-[var(--ink-subtle)]">• {dateLabel}</span>
            {dash.overdue_count > 0 && <Badge tone="danger">{dash.overdue_count} overdue</Badge>}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate("/routines?tab=reminders")}
          aria-label="Open reminders"
          className="relative h-10 w-10 rounded-full surface-card flex items-center justify-center text-[var(--ink)] hover:scale-105 transition cursor-pointer shrink-0"
        >
          <Bell className="h-[18px] w-[18px]" />
          {dash.reminders.length > 0 && (
            <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-[var(--danger)] ring-2 ring-white" />
          )}
        </button>
      </div>

      {/* Hero: Auto-tracking CometDial Productivity Score Card */}
      {(() => {
        const dialAccent =
          dash.productivity_score >= 80
            ? isDark ? "#34d399" : "#0ea371"
            : dash.productivity_score >= 50
            ? isDark ? "#60a5fa" : "#2575fc"
            : dash.productivity_score > 0
            ? isDark ? "#a78bfa" : "#7c5dfa"
            : isDark ? "#94a3b8" : "#64748b";
        const dialInk = isDark ? "#f1f5ff" : "#0f1c38";
        const pillars = [
          { label: "Tasks", comp: dash.score_breakdown.tasks, bar: "from-[#34d399] to-[#0ea371]" },
          { label: "Habits", comp: dash.score_breakdown.habits, bar: "from-[#2dd4bf] to-[#0ea5e9]" },
          { label: "Study", comp: dash.score_breakdown.study, bar: "from-[#60a5fa] to-[#2575fc]" },
          { label: "Quiz", comp: dash.score_breakdown.quiz, bar: "from-[#a78bfa] to-[#7c5dfa]" },
        ];
        return (
          <button
            type="button"
            onClick={() => setScoreInfoOpen(true)}
            className="hero-glass-blue w-full rounded-[26px] p-4 sm:p-5 text-left relative overflow-hidden cursor-pointer hover:brightness-[1.01] transition"
            aria-label="View daily productivity score breakdown"
          >
            <div className="relative z-10 flex items-center gap-3.5 sm:gap-6">
              <div className="shrink-0 -my-1">
                <CometDial
                  value={dash.productivity_score}
                  min={0}
                  max={100}
                  step={1}
                  unit="%"
                  caption="Score"
                  label="Daily Productivity Score"
                  accent={dialAccent}
                  ink={dialInk}
                  size={136}
                  sweep={300}
                  thickness={6.5}
                  speed={25}
                  tapBounce={0.2}
                  flickBounce={0.1}
                  momentum={1}
                  cometReach={160}
                  cometWidth={10}
                  readOnly
                  animateFromZero
                />
              </div>

              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[12px] sm:text-[13px] font-bold text-[var(--ink)]/90 flex items-center gap-1.5 min-w-0">
                    <span className="truncate">Productivity Score</span>
                    <Info className="h-3.5 w-3.5 text-[var(--ink-subtle)] shrink-0" />
                  </div>
                  <span className="hidden sm:inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--card-solid)]/80 border border-[var(--line)] text-[var(--ink-muted)] shrink-0">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: dialAccent }} />
                    Live
                  </span>
                </div>

                <div className="space-y-0.5">
                  <div
                    className="text-[18px] sm:text-[22px] font-extrabold leading-tight tracking-[-0.02em]"
                    style={{ color: dialAccent }}
                  >
                    {scoreLabel}
                  </div>
                  <div className="text-[12px] font-medium text-[var(--ink-muted)] truncate">{scoreSub}</div>
                </div>

                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-0.5">
                  {pillars.map(({ label, comp, bar }) => {
                    const pct = comp.max_points ? Math.min(100, Math.round((comp.points / comp.max_points) * 100)) : 0;
                    return (
                      <div key={label} className="space-y-0.5 min-w-0">
                        <div className="flex items-center justify-between text-[10.5px] leading-none">
                          <span className="font-semibold text-[var(--ink-muted)]">{label}</span>
                          <span className="font-bold tabular-nums text-[var(--ink)]">
                            {comp.points}/{comp.max_points}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/75 dark:bg-white/10 overflow-hidden">
                          <div
                            className={cn("h-full rounded-full bg-gradient-to-r transition-all duration-500", bar)}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="text-[11px] font-medium text-[var(--ink-subtle)] hidden sm:block line-clamp-1">
                  {dash.insight}
                </div>
              </div>
            </div>
          </button>
        );
      })()}

      {/* Today's Overview — 4 Soft Frosted Glass Mini-Tiles (Reference layout!) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-[15px] font-bold tracking-[-0.015em] text-[var(--ink)]">Today&apos;s Overview</h3>
          <Link
            to="/routines"
            className="text-xs font-semibold text-[var(--accent)] hover:underline inline-flex items-center gap-0.5"
          >
            View All <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-4 gap-2 sm:gap-3">
          {overviewTiles.map(({ label, value, icon: Icon, iconBg, to }) => (
            <button
              key={label}
              type="button"
              onClick={() => navigate(to)}
              className="surface-card rounded-[20px] py-3 px-1.5 sm:p-4 flex flex-col items-center text-center gap-1.5 cursor-pointer hover:-translate-y-[1px] transition"
            >
              <div className={cn("h-9 w-9 sm:h-10 sm:w-10 rounded-full text-white flex items-center justify-center shadow-sm", iconBg)}>
                <Icon className="h-[18px] w-[18px]" strokeWidth={2.2} />
              </div>
              <div className="text-[15px] sm:text-[18px] font-extrabold tabular-nums text-[var(--ink)] leading-tight">
                {value}
              </div>
              <div className="text-[11px] font-medium text-[var(--ink-muted)] leading-none">{label}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Main Content Grid (items-start prevents stretching on desktop) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Today's Tasks + Study Progress Banner */}
        <div className="lg:col-span-7 space-y-4">
          <SurfaceCard className="p-4 sm:p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-bold tracking-[-0.015em] text-[var(--ink)]">Today&apos;s Tasks</h3>
              {pendingTaskIds.length > 0 ? (
                <button
                  type="button"
                  onClick={() => markAllDone.mutate(pendingTaskIds)}
                  disabled={markAllDone.isPending}
                  className="text-xs font-semibold text-[var(--accent)] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                >
                  Mark All <ChevronRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <Link
                  to="/routines?tab=tasks"
                  className="text-xs font-semibold text-[var(--accent)] hover:underline inline-flex items-center gap-0.5"
                >
                  Manage <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>

            {dash.tasks_today.length === 0 ? (
              <div className="surface-inset rounded-2xl p-5 text-center space-y-2.5">
                <p className="text-xs text-[var(--ink-muted)]">Nothing scheduled for today yet.</p>
                <Button size="sm" variant="soft" onClick={() => navigate("/routines?tab=tasks&new=1")}>
                  <Plus className="h-3.5 w-3.5" /> Add Task
                </Button>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--line)]">
                {dash.tasks_today.slice(0, 6).map((t) => (
                  <li key={t.id} className="flex items-center gap-3 py-2.5 hover:bg-[var(--card-hover)]/60 -mx-2 px-2 rounded-xl transition">
                    <button
                      type="button"
                      onClick={() =>
                        toggleTask.mutate({
                          id: t.id,
                          next: t.status === "completed" ? "pending" : "completed",
                        })
                      }
                      aria-label={t.status === "completed" ? "Mark task pending" : "Mark task complete"}
                      className="shrink-0 cursor-pointer"
                    >
                      {t.status === "completed" ? (
                        <span className="h-6 w-6 rounded-full bg-[#2575fc] text-white flex items-center justify-center shadow-xs">
                          <Check className="h-3.5 w-3.5" strokeWidth={3} />
                        </span>
                      ) : (
                        <span className="h-6 w-6 rounded-full border-2 border-[var(--line-strong)] bg-[var(--card-solid)]/80 flex items-center justify-center" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div
                        className={cn(
                          "text-[13.5px] font-semibold truncate text-[var(--ink)]",
                          t.status === "completed" && "line-through text-[var(--ink-muted)]"
                        )}
                      >
                        {t.title}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-[var(--ink-subtle)]">
                        {t.start_time && <span>{t.start_time}</span>}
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

          {/* Study Progress Banner (Matches Reference Bottom Card) */}
          <button
            type="button"
            onClick={() => navigate("/learn")}
            className="hero-glass-blue w-full rounded-[22px] p-4 flex items-center gap-3.5 text-left cursor-pointer hover:brightness-[1.01] transition"
          >
            <div className="h-11 w-11 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-[13px] font-bold text-[var(--ink)]">Study Progress</span>
                  <span className="text-[16px] font-extrabold tabular-nums text-[var(--ink)]">{studyPct}%</span>
                </div>
                <span className="text-[11.5px] font-semibold text-[#0ea371] inline-flex items-center gap-1 shrink-0">
                  {studyPct >= 100 ? "Target hit!" : "Keep it up!"} <TrendingUp className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/75 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#2575fc] to-[#6366f1] transition-all"
                  style={{ width: `${studyPct}%` }}
                />
              </div>
            </div>
          </button>
        </div>

        {/* Right Stack: Quick Actions + Habits + Priority Goals */}
        <div className="lg:col-span-5 space-y-4">
          <SurfaceCard className="p-4 space-y-3">
            <h3 className="text-[14px] font-bold tracking-[-0.01em] text-[var(--ink)]">Quick Actions</h3>
            <div className="grid grid-cols-3 gap-2">
              {quickActions.map(({ label, icon: Icon, color, bg, active, onClick }) => (
                <button
                  key={label}
                  type="button"
                  onClick={onClick}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1.5 py-2.5 px-1.5 rounded-2xl text-[11px] font-semibold transition cursor-pointer active:scale-[0.97]",
                    active
                      ? "bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/30"
                      : "surface-inset text-[var(--ink)] hover:bg-[var(--card-hover)]"
                  )}
                >
                  <span className={cn("h-8 w-8 rounded-full flex items-center justify-center", bg)}>
                    <Icon className={cn("h-4 w-4", color)} />
                  </span>
                  <span className="truncate max-w-full">{label}</span>
                </button>
              ))}
            </div>
          </SurfaceCard>

          <SurfaceCard className="p-4 space-y-3">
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
                      "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 min-h-[38px] text-xs font-semibold transition cursor-pointer active:scale-[0.98]",
                      h.completed_today
                        ? "bg-[var(--success-soft)] border-[var(--success)]/35 text-[var(--success)]"
                        : "bg-[var(--card-inset)] border-transparent text-[var(--ink)] hover:border-[var(--line-strong)]"
                    )}
                  >
                    {h.completed_today ? <Check className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5 opacity-40" />}
                    <span>{h.name}</span>
                    <span className="text-[10px] opacity-80 tabular-nums">
                      {h.current_streak}
                      {h.streak_unit === "weeks" ? "w" : "d"}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </SurfaceCard>

          <SurfaceCard className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-bold tracking-[-0.01em] text-[var(--ink)] flex items-center gap-1.5">
                <BookOpenCheck className="h-4 w-4 text-[var(--warning)]" /> Priority Goals &amp; Revisions
              </h3>
              <Link to="/routines?tab=goals" className="text-xs font-semibold text-[var(--accent)] hover:underline">
                All goals
              </Link>
            </div>
            {dash.goals.length === 0 ? (
              <div className="surface-inset rounded-2xl p-3.5 flex items-center justify-between gap-2">
                <p className="text-xs text-[var(--ink-muted)]">
                  {dash.due_revisions_count > 0
                    ? `${dash.due_revisions_count} revision item(s) due today.`
                    : "No active goals yet."}
                </p>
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
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#2575fc] to-[#7c5dfa] transition-all"
                        style={{ width: `${g.progress_pct}%` }}
                      />
                    </div>
                    {g.deadline && (
                      <div className="text-[10px] text-[var(--ink-subtle)]">Target: {formatShortDate(g.deadline)}</div>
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
                  <div className="h-full bg-gradient-to-r from-[#10b981] to-[#2575fc] rounded-full" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
          <div className="pt-3 border-t border-[var(--line)] flex items-center justify-between text-sm font-bold">
            <span>Total Score</span>
            <span className="text-[var(--accent)] tabular-nums">{dash.productivity_score} / 100</span>
          </div>
          <Button
            variant="soft"
            className="w-full"
            onClick={() => {
              setScoreInfoOpen(false);
              navigate("/profile");
            }}
          >
            Customize daily targets in Profile
          </Button>
        </div>
      </ModalSheet>
    </div>
  );
}
