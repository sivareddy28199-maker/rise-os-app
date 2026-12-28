import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  Circle,
  ListPlus,
  Loader2,
  Sparkles,
  Timer,
} from "lucide-react";
import { toast } from "sonner";
import { Button, ModalSheet } from "@/components/ui/primitives";
import { ErrorState, HomeSkeleton, InlineError, SyncingPill } from "@/components/ui/states";
import { api, ApiError } from "@/lib/api";
import { formatClock, formatShortDate, greetingForHour } from "@/lib/format";
import { useOnlineStatus } from "@/lib/pwa";
import { cn } from "@/lib/utils";
import type { DashboardPayload, Task } from "@/types/api";

const WEDGE_ANGLES = [
  -83.5, -70.65, -57.8, -44.95, -32.1, -19.25, -6.4,
  6.4, 19.25, 32.1, 44.95, 57.8, 70.65, 83.5,
];

function SegmentedScoreGauge({
  score,
  onClick,
}: {
  score: number;
  onClick: () => void;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const filledCount = Math.round((clamped / 100) * WEDGE_ANGLES.length);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Productivity score ${clamped} percent. Tap for breakdown.`}
      className="pressable relative w-full max-w-[320px] flex flex-col items-center pt-1 cursor-pointer focus-visible:rounded-2xl"
    >
      <svg viewBox="0 0 320 170" className="w-full h-auto overflow-visible" aria-hidden="true">
        <defs>
          <path
            id="rise-score-wedge"
            d="M 152.4 62 Q 152.0 66 156.0 66 L 164.0 66 Q 168.0 66 167.6 62 L 171.3 28 Q 171.7 24 167.7 24 L 152.3 24 Q 148.3 24 148.7 28 Z"
          />
        </defs>
        {WEDGE_ANGLES.map((angle, idx) => {
          const isFilled = idx < filledCount;
          let fillClass = "fill-[#d6e4f0]/85 dark:fill-[#1e2c34]/85";
          if (isFilled) {
            if (idx === filledCount - 1 && filledCount >= 2) {
              fillClass = "fill-[#f087a7]";
            } else if (idx === filledCount - 2 && filledCount >= 3) {
              fillClass = "fill-[#497796] dark:fill-[#9eccee]";
            } else {
              fillClass = "fill-[#1b435d] dark:fill-[#a5cbea]";
            }
          }
          return (
            <use
              key={angle}
              href="#rise-score-wedge"
              transform={`rotate(${angle} 160 158)`}
              className={cn(fillClass, "transition-colors duration-300")}
            />
          );
        })}
      </svg>

      <div className="absolute inset-x-0 bottom-1 flex flex-col items-center text-center gap-0.5 pointer-events-none">
        <div className="flex items-baseline justify-center gap-0.5">
          <span className="font-display text-[40px] font-bold leading-none tracking-[-0.02em] text-[var(--ink)] tabular-nums">
            {clamped}
          </span>
          <span className="font-display text-[22px] font-semibold leading-none text-[var(--ink)] tabular-nums">
            %
          </span>
        </div>
        <span className="text-[12px] font-normal text-[var(--ink-muted)]">
          Productivity Score
        </span>
      </div>
    </button>
  );
}

export function HomePage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const online = useOnlineStatus();
  const [now, setNow] = useState(() => new Date());
  const [scoreInfoOpen, setScoreInfoOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickTitle, setQuickTitle] = useState("");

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
      toast.success("Focus session started.");
      invalidateAll();
    },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Could not start timer."),
  });

  const stopTimer = useMutation({
    mutationFn: (id: string) => api.post(`/api/learn/sessions/${id}/stop`, {}),
    onSuccess: () => {
      toast.success("Focus session saved.");
      invalidateAll();
    },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Could not stop timer."),
  });

  const toggleTask = useMutation({
    mutationFn: (t: Task) =>
      api.patch(`/api/tasks/${t.id}`, {
        status: t.status === "completed" ? "pending" : "completed",
      }),
    onSuccess: () => invalidateAll(),
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Could not update task."),
  });

  const quickAddTask = useMutation({
    mutationFn: (title: string) =>
      api.post("/api/tasks", {
        title,
        scheduled_date: dash?.today,
        priority: "medium",
        category: "personal",
      }),
    onSuccess: () => {
      setQuickTitle("");
      setQuickAddOpen(false);
      toast.success("Priority added.");
      invalidateAll();
    },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Could not add priority."),
  });

  if (isLoading) return <HomeSkeleton />;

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
  const firstName = dash.user_name.split(" ")[0];

  const pctOf = (completed: number, target: number) =>
    target > 0 ? Math.min(100, Math.round((completed / target) * 100)) : 0;

  const { tasks: tScore, habits: hScore, study: sScore, quiz: qScore } = dash.score_breakdown;

  const metricCards = [
    {
      label: "Tasks",
      value: `${tScore.points}/${tScore.max_points}`,
      pill: `${pctOf(tScore.points, tScore.max_points)}%`,
      pillClass: "bg-[var(--brand-navy)] dark:bg-[var(--primary)] text-white dark:text-[var(--on-primary)]",
      to: "/routines?tab=tasks",
    },
    {
      label: "Habits",
      value: `${hScore.points}/${hScore.max_points}`,
      pill: `${dash.current_streak}d`,
      pillClass: "bg-[var(--brand-muted-blue)] dark:bg-[var(--secondary)] text-white dark:text-[#00344d]",
      to: "/routines?tab=habits",
    },
    {
      label: "Study",
      value: `${sScore.points}/${sScore.max_points}`,
      pill: `${pctOf(sScore.points, sScore.max_points)}%`,
      pillClass: "bg-[var(--secondary-container)] text-[var(--on-secondary-container)]",
      to: "/learn?tab=timer",
    },
    {
      label: "Focus",
      value: `${qScore.points}/${qScore.max_points}`,
      pill: `${pctOf(qScore.points, qScore.max_points)}%`,
      pillClass: "bg-[var(--tertiary-container)] text-[var(--on-tertiary-container)]",
      to: "/progress",
    },
  ];

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = quickTitle.trim();
    if (!val || quickAddTask.isPending) return;
    quickAddTask.mutate(val);
  };

  const priorities = dash.tasks_today.slice(0, 6);
  const doneCount = dash.tasks_today_completed;
  const totalCount = dash.tasks_today_total;
  const topGoals = dash.goals.slice(0, 4);

  return (
    <div className="flex flex-col gap-6">
      {error && (
        <InlineError
          offline={!online}
          message={online ? "Showing saved dashboard — refresh failed." : "Offline — showing saved dashboard."}
          onRetry={() => refetch()}
          retrying={isFetching}
        />
      )}

      {/* Greeting & Daily Overview */}
      <section aria-label="Daily overview" className="flex flex-col gap-1 text-left">
        <div className="flex items-center gap-2">
          <h1 className="font-display text-[30px] sm:text-[34px] font-bold leading-[1.16] tracking-[-0.02em] text-[var(--ink)]">
            {greetingForHour(now.getHours())}, {firstName}
          </h1>
          {isFetching && !isLoading && online && <SyncingPill />}
        </div>
        <p className="text-[14px] font-normal text-[var(--ink-muted)]">
          Let&apos;s make today productive
          {dash.overdue_count > 0 && (
            <span className="ml-2 inline-flex items-center rounded-full bg-[var(--danger-soft)] text-[var(--on-danger-soft)] px-2 py-0.5 text-[11px] font-semibold tabular-nums">
              {dash.overdue_count} overdue
            </span>
          )}
        </p>
      </section>

      {/* Open Segmented Productivity Score Gauge + 4 Compact Glass Metric Cards */}
      <section aria-label="Productivity score" className="flex flex-col items-center gap-4">
        <SegmentedScoreGauge
          score={dash.productivity_score}
          onClick={() => setScoreInfoOpen(true)}
        />

        <div className="w-full grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {metricCards.map(({ label, value, pill, pillClass, to }) => (
            <Link
              key={label}
              to={to}
              className="surface-card pressable rounded-[16px] px-3.5 py-2.5 flex flex-col justify-between gap-1.5 hover:bg-[var(--card-hover)]"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[12px] font-normal text-[var(--ink-muted)]">{label}</span>
                <span
                  className={cn(
                    "inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap",
                    pillClass
                  )}
                >
                  {pill}
                  <ArrowUpRight className="h-3 w-3 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                </span>
              </div>
              <span className="text-[16px] font-semibold text-[var(--ink)] tabular-nums leading-snug">
                {value}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Quick Actions Strip */}
      <section aria-label="Quick actions" className="flex flex-col gap-2.5">
        <div className="chip-scroller items-center gap-2 no-scrollbar pb-0.5">
          <button
            type="button"
            disabled={!online || timerPending}
            onClick={() =>
              dash.active_session
                ? stopTimer.mutate(dash.active_session.id)
                : startTimer.mutate()
            }
            className="pressable shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--primary)] text-[var(--on-primary)] text-[12.5px] font-semibold shadow-sm cursor-pointer disabled:opacity-50"
          >
            {timerPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Timer className="h-4 w-4" strokeWidth={2} />
            )}
            <span>
              {dash.active_session ? formatClock(activeElapsed) : "25m Focus"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setQuickAddOpen((v) => !v)}
            className="pressable shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full glass-pill text-[var(--ink)] text-[12.5px] font-semibold hover:bg-[var(--card-hover)] cursor-pointer"
          >
            <ListPlus className="h-4 w-4" strokeWidth={2} />
            <span>Add priority</span>
          </button>

          <button
            type="button"
            onClick={() => navigate("/max")}
            className="pressable shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full glass-pill text-[var(--ink)] text-[12.5px] font-semibold hover:bg-[var(--card-hover)] cursor-pointer"
          >
            <Sparkles className="h-4 w-4 text-[var(--brand-pink)]" strokeWidth={2} />
            <span>Ask MAX</span>
          </button>
        </div>

        {/* Inline Quick-Add Priority Form */}
        {quickAddOpen && (
          <form
            onSubmit={handleQuickSubmit}
            className="surface-card rounded-[16px] p-2 flex items-center gap-2"
          >
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="What matters most today?"
              aria-label="New priority title"
              autoFocus
              className="flex-1 min-w-0 bg-transparent border-none focus:outline-none text-[14px] text-[var(--ink)] placeholder:text-[var(--ink-subtle)] px-2.5 py-1.5"
            />
            <Button
              type="submit"
              size="sm"
              loading={quickAddTask.isPending}
              disabled={!quickTitle.trim() || !online}
            >
              Save
            </Button>
          </form>
        )}

        {/* Active Focus Banner */}
        {dash.active_session && (
          <div className="hero-solid-blue rounded-[16px] px-4 py-3 flex items-center justify-between gap-3 text-white">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#f087a7] shrink-0" />
              <div className="flex flex-col text-left">
                <span className="text-[12px] font-semibold text-white/90">Deep work session</span>
                <span className="font-mono text-[15px] font-semibold tabular-nums">
                  {formatClock(activeElapsed)}
                </span>
              </div>
            </div>
            <button
              type="button"
              disabled={timerPending}
              onClick={() => stopTimer.mutate(dash.active_session!.id)}
              className="pressable px-3.5 py-1 rounded-full bg-white/20 hover:bg-white/28 text-white text-[12px] font-semibold cursor-pointer"
            >
              End
            </button>
          </div>
        )}
      </section>

      {/* Today's Priorities + Active Goals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section aria-label="Today's priorities" className="lg:col-span-7 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[18px] font-semibold text-[var(--ink)]">
              Today&apos;s priorities
            </h2>
            <span className="text-[12px] font-semibold text-[var(--ink-muted)] tabular-nums">
              {doneCount} of {totalCount} done
            </span>
          </div>

          {priorities.length === 0 ? (
            <div className="surface-card rounded-[16px] px-4 py-5 flex items-center justify-between gap-3 text-left">
              <span className="text-[13.5px] text-[var(--ink-muted)]">
                No tasks scheduled for today yet.
              </span>
              <Button size="sm" variant="soft" onClick={() => setQuickAddOpen(true)}>
                Add task
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {priorities.map((t) => {
                const done = t.status === "completed";
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={!online || toggleTask.isPending}
                    onClick={() => toggleTask.mutate(t)}
                    className={cn(
                      "pressable w-full text-left rounded-[16px] px-4 py-3 flex items-center gap-3 cursor-pointer disabled:opacity-60",
                      done ? "surface-card opacity-75" : "surface-card hover:bg-[var(--card-hover)]"
                    )}
                  >
                    {done ? (
                      <CheckCircle2
                        className="h-[22px] w-[22px] text-[var(--success)] shrink-0"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    ) : (
                      <Circle
                        className="h-[22px] w-[22px] text-[var(--secondary)] shrink-0"
                        strokeWidth={1.8}
                        aria-hidden="true"
                      />
                    )}
                    <div className="flex-1 min-w-0 flex flex-col">
                      <span
                        className={cn(
                          "text-[15px] font-semibold leading-snug truncate",
                          done ? "line-through text-[var(--ink-muted)]" : "text-[var(--ink)]"
                        )}
                      >
                        {t.title}
                      </span>
                      <span className="text-[12px] font-normal text-[var(--ink-muted)] capitalize">
                        {t.category}
                        {t.start_time ? ` · ${t.start_time}` : ""}
                      </span>
                    </div>
                    {!done && t.priority === "high" && (
                      <span
                        className="w-2 h-2 rounded-full bg-[var(--brand-pink)] shrink-0"
                        aria-label="High priority"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Active Goals */}
        <section aria-label="Active goals" className="lg:col-span-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[18px] font-semibold text-[var(--ink)]">
              Active goals
            </h2>
            <Link
              to="/routines?tab=goals"
              className="text-[12px] font-semibold text-[var(--secondary)] hover:underline"
            >
              All goals
            </Link>
          </div>

          {topGoals.length === 0 ? (
            <div className="surface-card rounded-[20px] p-4 flex items-center justify-between gap-3 text-left">
              <span className="text-[13.5px] text-[var(--ink-muted)]">
                Set a goal to track milestones.
              </span>
              <Button size="sm" variant="soft" onClick={() => navigate("/routines?tab=goals&new=1")}>
                Add goal
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 items-stretch">
              {topGoals.map((g, idx) => (
                <Link
                  key={g.id}
                  to="/routines?tab=goals"
                  className="surface-card pressable h-full rounded-[20px] p-4 flex flex-col justify-between gap-3 hover:bg-[var(--card-hover)]"
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <span className="text-[14.5px] font-semibold leading-snug text-[var(--ink)] line-clamp-2">
                      {g.title}
                    </span>
                    {g.deadline ? (
                      <span className="shrink-0 rounded-full bg-[var(--tertiary-container)] text-[var(--on-tertiary-container)] px-2 py-0.5 text-[11px] font-semibold tabular-nums whitespace-nowrap">
                        {formatShortDate(g.deadline)}
                      </span>
                    ) : (
                      <ChevronRight
                        className="h-4 w-4 text-[var(--ink-muted)] shrink-0 mt-0.5"
                        strokeWidth={2}
                      />
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11.5px] text-[var(--ink-muted)] tabular-nums truncate">
                        {g.current_value}/{g.target_value} {g.unit}
                      </span>
                      <span className="font-mono text-[11.5px] font-semibold text-[var(--ink)] tabular-nums">
                        {g.progress_pct}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[var(--surface-highest)] overflow-hidden">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-300",
                          idx % 2 === 0
                            ? "bg-[var(--brand-muted-blue)] dark:bg-[var(--secondary)]"
                            : "bg-[var(--brand-navy)] dark:bg-[var(--primary)]"
                        )}
                        style={{ width: `${Math.min(100, Math.max(0, g.progress_pct))}%` }}
                      />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Productivity Score Breakdown Modal */}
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
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-semibold text-[var(--ink)]">{label}</span>
                  <span className="tabular-nums text-[var(--ink-muted)] font-mono text-[12px]">
                    {comp.completed}/{comp.target} {unit} ·{" "}
                    <strong className="text-[var(--ink)]">
                      {comp.points}/{comp.max_points}
                    </strong>
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--surface-highest)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--brand-navy)] dark:bg-[var(--primary)] rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
          <div className="pt-3 border-t border-[var(--line)] flex items-center justify-between text-[15px] font-bold">
            <span>Total</span>
            <span className="font-mono text-[var(--primary)] tabular-nums">
              {dash.productivity_score} / 100
            </span>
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
