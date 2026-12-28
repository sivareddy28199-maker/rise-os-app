import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpenCheck,
  CheckCircle2,
  Clock,
  FilePlus2,
  Flame,
  Info,
  Loader2,
  Play,
  Plus,
  Repeat,
  Sparkles,
  Square,
  Target,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import CometDial from "@/components/home/CometDial";
import {
  Badge,
  Button,
  FloatingActionButton,
  ModalSheet,
} from "@/components/ui/primitives";
import { DisabledHint, ErrorState, HomeSkeleton, InlineError, SyncingPill } from "@/components/ui/states";
import { api, ApiError } from "@/lib/api";
import { formatClock, formatDuration, formatShortDate, greetingForHour } from "@/lib/format";
import { useOnlineStatus } from "@/lib/pwa";
import { cn } from "@/lib/utils";
import type { DashboardPayload } from "@/types/api";

export function HomePage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const online = useOnlineStatus();
  const [now, setNow] = useState(() => new Date());
  const [scoreInfoOpen, setScoreInfoOpen] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const { data: dash, isLoading, isFetching, error, refetch } = useQuery({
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

  if (isLoading) {
    return <HomeSkeleton />;
  }

  if ((error || !dash) && !dash) {
    return (
      <ErrorState
        offline={!online}
        title="Unable to load dashboard"
        description={error instanceof ApiError ? error.detail : "Check your connection and retry."}
        onRetry={() => refetch()}
        retrying={isFetching}
      />
    );
  }

  if (!dash) return null;

  const timerPending = startTimer.isPending || stopTimer.isPending;
  const activeElapsed = dash.active_session
    ? Math.max(0, Math.floor((now.getTime() - new Date(dash.active_session.started_at).getTime()) / 1000))
    : 0;
  const habitsDoneCount = dash.habits.filter((h) => h.completed_today).length;

  const firstName = dash.user_name.split(" ")[0];
  const dateLabel = now.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });

  const quickActions = [
    { label: "Task", icon: Plus, onClick: () => navigate("/routines?tab=tasks&new=1"), disabled: false },
    { label: "Habit", icon: Repeat, onClick: () => navigate("/routines?tab=habits&new=1"), disabled: false },
    { label: "Note", icon: FilePlus2, onClick: () => navigate("/learn?tab=notes&new=1"), disabled: false },
    {
      label: timerPending
        ? "Saving…"
        : dash.active_session
        ? formatClock(activeElapsed)
        : "Focus",
      icon: timerPending ? Loader2 : dash.active_session ? Square : Play,
      active: Boolean(dash.active_session),
      loading: timerPending,
      disabled: !online || timerPending,
      onClick: () => (dash.active_session ? stopTimer.mutate(dash.active_session.id) : startTimer.mutate()),
    },
    { label: "Mock", icon: Trophy, onClick: () => navigate("/learn?tab=practice"), disabled: false },
    { label: "MAX", icon: Sparkles, onClick: () => navigate("/max"), disabled: false },
  ];

  const overviewTiles = [
    {
      label: "Tasks",
      value: `${dash.tasks_today_completed}/${dash.tasks_today_total}`,
      icon: CheckCircle2,
      to: "/routines?tab=tasks",
    },
    {
      label: "Habits",
      value: `${habitsDoneCount}/${dash.habits.length}`,
      icon: Repeat,
      to: "/routines?tab=habits",
    },
    {
      label: "Study",
      value: formatDuration(dash.study_today_seconds + activeElapsed),
      icon: Clock,
      to: "/learn?tab=timer",
    },
    {
      label: "Goals",
      value: String(dash.goals.length),
      icon: Trophy,
      to: "/routines?tab=goals",
    },
  ];

  return (
    <div className="space-y-5">
      {error && (
        <InlineError
          offline={!online}
          message={online ? "Showing saved dashboard — refresh failed." : "Offline — showing saved dashboard."}
          onRetry={() => refetch()}
          retrying={isFetching}
        />
      )}

      {/* Greeting Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5 min-w-0 text-left">
          <h2 className="text-[24px] sm:text-[26px] font-bold tracking-[-0.025em] leading-tight text-[var(--ink)] truncate">
            {greetingForHour(now.getHours())}, {firstName}
          </h2>
          <p className="text-[13px] font-medium text-[var(--ink-muted)] flex flex-wrap items-center gap-2">
            <span>{dateLabel}</span>
            {dash.overdue_count > 0 && <Badge tone="danger">{dash.overdue_count} overdue</Badge>}
            {isFetching && !isLoading && online && <SyncingPill />}
          </p>
        </div>
        <div
          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--highlight-soft)] text-[var(--highlight-text)] px-3.5 min-h-[38px] text-[14px] font-bold tabular-nums shrink-0"
          title="Current active streak"
        >
          <Flame className="h-[18px] w-[18px]" strokeWidth={2} />
          <span>{dash.current_streak}d</span>
        </div>
      </div>

      {/* Productivity Score — Single Architectural Deep Navy Hero (1:2 split) */}
      {(() => {
        const dialAccent =
          dash.productivity_score >= 50
            ? "#3b8bff"
            : dash.productivity_score > 0
            ? "#7cb3ff"
            : "#9bb9d8";
        const dialInk = "#f0f5fb";
        const pillars = [
          { label: "Tasks", comp: dash.score_breakdown.tasks },
          { label: "Habits", comp: dash.score_breakdown.habits },
          { label: "Study", comp: dash.score_breakdown.study },
          { label: "Quiz", comp: dash.score_breakdown.quiz },
        ];
        return (
          <button
            type="button"
            onClick={() => setScoreInfoOpen(true)}
            className="hero-solid-blue pressable w-full rounded-[24px] p-5 sm:p-6 text-left cursor-pointer"
            aria-label="View daily productivity score breakdown"
          >
            <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-5 sm:gap-6">
              <div className="sm:col-span-4 flex justify-center sm:justify-start shrink-0">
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
                  size={132}
                  sweep={300}
                  thickness={6}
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

              <div className="sm:col-span-8 min-w-0 space-y-4 text-white">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/14">
                  <div className="font-display text-[16px] font-semibold tracking-[-0.02em] text-white flex items-center gap-1.5 min-w-0">
                    <span className="truncate">Productivity score</span>
                    <Info className="h-4 w-4 text-[#9bb9d8] shrink-0" strokeWidth={2} />
                  </div>
                  <span className="h-2 w-2 rounded-full bg-[#ee8aae] shrink-0" aria-hidden="true" />
                </div>

                <div className="grid grid-cols-2 gap-x-5 gap-y-3">
                  {pillars.map(({ label, comp }) => {
                    const pct = comp.max_points ? Math.min(100, Math.round((comp.points / comp.max_points) * 100)) : 0;
                    return (
                      <div key={label} className="space-y-1.5 min-w-0">
                        <div className="flex items-center justify-between text-[12px] leading-none">
                          <span className="font-normal text-[#b7cde4]">{label}</span>
                          <span className="font-semibold tabular-nums text-white">
                            {comp.points}/{comp.max_points}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/14 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#3b8bff] transition-all duration-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </button>
        );
      })()}

      {/* Overview — Open-Canvas Hairline Stat Strip */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-[16px] font-semibold tracking-[-0.02em] text-[var(--ink)] truncate">Overview</h3>
          <Link
            to="/routines"
            className="pressable text-[13px] font-medium text-[var(--accent-text)] hover:underline shrink-0"
          >
            View all
          </Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 border-y border-[var(--line)] bg-[var(--card-solid)]/60 rounded-2xl overflow-hidden">
          {overviewTiles.map(({ label, value, icon: Icon, to }, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => navigate(to)}
              className={cn(
                "pressable px-4 py-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[var(--card-hover)]/65 transition-colors",
                idx % 2 === 1 && "border-l border-[var(--line)]",
                idx >= 2 && "border-t sm:border-t-0 border-[var(--line)]",
                idx > 0 && "sm:border-l sm:border-[var(--line)]"
              )}
            >
              <div className="space-y-0.5 min-w-0">
                <div className="font-display text-[22px] font-bold tabular-nums text-[var(--ink)] leading-none">
                  {value}
                </div>
                <div className="text-[12.5px] font-normal text-[var(--ink-muted)] leading-snug">{label}</div>
              </div>
              <Icon className="h-[18px] w-[18px] text-[var(--ink-subtle)] shrink-0" strokeWidth={1.9} />
            </button>
          ))}
        </div>
      </section>

      {/* Priority Goals (2/3) & Quick Actions (1/3) — Open Ledger Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--line)]">
            <h3 className="text-[16px] font-semibold tracking-[-0.02em] text-[var(--ink)] flex items-center gap-2 min-w-0 truncate">
              <BookOpenCheck className="h-[18px] w-[18px] text-[var(--ink-muted)] shrink-0" strokeWidth={2} />
              <span className="truncate">Priority goals</span>
            </h3>
            <Link to="/routines?tab=goals" className="pressable text-[13px] font-medium text-[var(--accent-text)] hover:underline shrink-0">
              All goals
            </Link>
          </div>
          {dash.goals.length === 0 ? (
            <div className="py-4 flex items-center justify-between gap-4 text-left">
              <p className="text-[13.5px] text-[var(--ink-muted)]">
                {dash.due_revisions_count > 0
                  ? `${dash.due_revisions_count} revision due today.`
                  : "No active goals yet."}
              </p>
              <Button size="sm" variant="soft" onClick={() => navigate("/routines?tab=goals&new=1")}>
                Add goal
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-[var(--line)]">
              {dash.goals.map((g) => (
                <div key={g.id} className="py-3.5 space-y-2 text-left">
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-[14px] font-medium text-[var(--ink)] flex items-start gap-2 min-w-0">
                      <Target className="h-4 w-4 text-[var(--ink-subtle)] shrink-0 mt-0.5" strokeWidth={2} />
                      <span className="break-words">{g.title}</span>
                    </span>
                    <span className="text-[12.5px] font-semibold tabular-nums text-[var(--ink-muted)] shrink-0">
                      {g.current_value}/{g.target_value} {g.unit}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--card-inset)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--accent)] transition-all"
                      style={{ width: `${g.progress_pct}%` }}
                    />
                  </div>
                  {g.deadline && (
                    <div className="text-[12px] text-[var(--ink-subtle)]">Due {formatShortDate(g.deadline)}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-4 space-y-3">
          <div className="pb-2.5 border-b border-[var(--line)]">
            <h3 className="text-[16px] font-semibold tracking-[-0.02em] text-[var(--ink)] truncate">Quick actions</h3>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {quickActions.map(({ label, icon: Icon, active, disabled, loading, onClick }) => (
              <button
                key={label}
                type="button"
                onClick={onClick}
                disabled={disabled}
                title={disabled && !online ? "Reconnect to start or stop focus timer" : undefined}
                className={cn(
                  "pressable flex flex-col items-start justify-between gap-2.5 p-3 rounded-xl text-[12.5px] font-medium cursor-pointer text-left border disabled:opacity-45 disabled:cursor-not-allowed transition-colors",
                  active
                    ? "bg-[var(--accent-soft)] text-[var(--accent-text)] border-[var(--accent)]/30"
                    : "bg-[var(--card-solid)] text-[var(--ink)] border-[var(--line)] hover:bg-[var(--card-hover)]"
                )}
              >
                <Icon
                  className={cn(
                    "h-[18px] w-[18px]",
                    loading && "animate-spin",
                    active ? "text-[var(--accent-text)]" : "text-[var(--ink-muted)]"
                  )}
                  strokeWidth={2}
                />
                <span className="truncate max-w-full">{label}</span>
              </button>
            ))}
          </div>
          {!online && (
            <DisabledHint>Focus timer needs internet to sync.</DisabledHint>
          )}
        </section>
      </div>

      {/* Daily Productivity Score Breakdown Modal */}
      <ModalSheet
        open={scoreInfoOpen}
        onClose={() => setScoreInfoOpen(false)}
        title="Productivity Score"
        subtitle="Today's progress by category (max 100)."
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
                    {comp.completed}/{comp.target} {unit} •{" "}
                    <strong className="text-[var(--ink)]">
                      {comp.points}/{comp.max_points}
                    </strong>
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--card-inset)] overflow-hidden">
                  <div className="h-full bg-[var(--accent)] rounded-full" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
          <div className="pt-3 border-t border-[var(--line)] flex items-center justify-between text-sm font-bold">
            <span>Total</span>
            <span className="text-[var(--accent-text)] tabular-nums">{dash.productivity_score} / 100</span>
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

      <FloatingActionButton
        icon={<Plus className="h-5 w-5" strokeWidth={2.4} />}
        label="Add Task"
        onClick={() => navigate("/routines?tab=tasks&new=1")}
      />
    </div>
  );
}
