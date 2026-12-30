import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  ArrowUp,
  ArrowDown,
  AudioWaveform,
  Award,
  BookOpen,
  Check,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Flag,
  Flame,
  GraduationCap,
  Info,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Square,
  Star,
  Target,
  Timer,
} from "lucide-react";
import { toast } from "sonner";
import { AIInsightsCard } from "@/components/home/AIInsightsCard";
import { AnimatedCheckmark, NumberOdometer, TextDecode } from "@/components/ui/motion";
import { Button, ModalSheet } from "@/components/ui/primitives";
import { ErrorState, HomeSkeleton, InlineError, SyncingPill } from "@/components/ui/states";
import { api, ApiError } from "@/lib/api";
import { formatClock, formatShortDate, greetingForHour } from "@/lib/format";
import { useOnlineStatus } from "@/lib/pwa";
import { cn } from "@/lib/utils";
import type { AnalyticsPayload, DashboardPayload, Task } from "@/types/api";

/* -------------------------------------------------------------------------- */
/* Native Vector Illustrations (subtle, matching Rise OS brand palette)       */
/* -------------------------------------------------------------------------- */
function TargetDartArt({ className = "w-14 h-14" }: { className?: string }) {
  return (
    <svg viewBox="0 0 68 68" className={className} fill="none" aria-hidden="true">
      <circle cx="30" cy="36" r="24" fill="#ffb547" fillOpacity="0.22" />
      <circle cx="30" cy="36" r="22" fill="#fffdf8" stroke="#242424" strokeWidth="4.2" />
      <circle cx="30" cy="36" r="14" fill="#ffb547" fillOpacity="0.28" stroke="#ffb547" strokeWidth="3.8" />
      <circle cx="30" cy="36" r="6" fill="#242424" />
      {/* Dart */}
      <line x1="30" y1="36" x2="54" y2="12" stroke="#242424" strokeWidth="3.2" strokeLinecap="round" className="dark:stroke-[#f5f1e8]" />
      <path d="M51 15 L53 6 L59 9 L55 15 Z" fill="#ffb547" />
      <path d="M51 15 L59 17 L61 11 L55 15 Z" fill="#242424" className="dark:fill-[#f5f1e8]" />
    </svg>
  );
}

function StudyDeskArt({ className = "w-28 h-20" }: { className?: string }) {
  return (
    <svg viewBox="0 0 132 82" className={className} fill="none" aria-hidden="true">
      {/* Ground surface shadow */}
      <ellipse cx="66" cy="73" rx="58" ry="6" fill="#242424" fillOpacity="0.09" />
      {/* Stack of books */}
      <rect x="10" y="57" width="44" height="12" rx="3" fill="#242424" />
      <rect x="13" y="59" width="38" height="4" rx="1.5" fill="#f5f1e8" fillOpacity="0.92" />
      <rect x="14" y="46" width="38" height="11" rx="3" fill="#635f58" />
      <rect x="17" y="48" width="32" height="3.5" rx="1.5" fill="#f5f1e8" fillOpacity="0.90" />
      {/* Warm desk candle */}
      <rect x="64" y="44" width="22" height="26" rx="4" fill="#ffefd1" stroke="#fffdf8" strokeWidth="1.5" />
      <rect x="64" y="44" width="22" height="6" rx="2.5" fill="#ffb547" fillOpacity="0.45" />
      <line x1="75" y1="39" x2="75" y2="44" stroke="#635f58" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="75" cy="36.5" r="2.6" fill="#ffb547" />
      {/* Potted plant */}
      <path d="M98 52 H118 L115 70 H101 Z" fill="#b5afa3" />
      <rect x="96" y="48" width="24" height="5" rx="2" fill="#635f58" />
      <path d="M108 48 C108 38 100 32 95 28 C101 28 107 33 108 42 Z" fill="#1b7f56" />
      <path d="M108 48 C108 36 112 24 119 19 C117 28 113 38 108 48 Z" fill="#2a9467" />
      <path d="M108 48 C108 34 103 22 104 14 C109 22 110 34 108 48 Z" fill="#ffb547" fillOpacity="0.88" />
    </svg>
  );
}

function StreakMountainArt({ className = "w-28 h-24" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 96" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="rise-streak-mtn" x1="60" y1="22" x2="60" y2="96" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4f4c46" />
          <stop offset="1" stopColor="#242424" />
        </linearGradient>
      </defs>
      <path d="M12 96 L46 46 L76 96 Z" fill="#ffb547" fillOpacity="0.34" />
      <path d="M32 96 L74 28 L120 96 Z" fill="url(#rise-streak-mtn)" />
      <path d="M61 48 L74 28 L87 48 L79 44 L74 50 L68 44 Z" fill="#f5f1e8" fillOpacity="0.92" />
      <line x1="74" y1="28" x2="74" y2="10" stroke="#242424" strokeWidth="2.2" strokeLinecap="round" className="dark:stroke-[#f5f1e8]" />
      <path d="M74 11 L92 16.5 L74 22 Z" fill="#ffb547" />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Horizontal Circular Productivity Gauge                                     */
/* -------------------------------------------------------------------------- */
function CircularScoreGauge({
  score,
  onClick,
}: {
  score: number;
  onClick: () => void;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const size = 112;
  const stroke = 11;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - clamped / 100);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Productivity score ${clamped} percent. Tap for breakdown.`}
      className="pressable relative shrink-0 cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block -rotate-90" aria-hidden="true">
        <defs>
          <linearGradient id="rise-home-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffd180" />
            <stop offset="55%" stopColor="#ffb547" />
            <stop offset="100%" stopColor="#d98a18" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--surface-highest)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="url(#rise-home-ring)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
          className="transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <span className="font-display inline-flex items-baseline justify-center text-[30px] font-bold leading-none tracking-[-0.03em] text-[var(--ink)] tabular-nums">
          <NumberOdometer value={clamped} duration={0.65} />
          <span className="text-[16px] font-semibold ml-px">%</span>
        </span>
      </div>
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* Real Weekly Sparkline                                                      */
/* -------------------------------------------------------------------------- */
function WeeklySparkline({ points }: { points: number[] }) {
  const safe = points.length >= 2 ? points : [0, ...points];
  const width = 180;
  const height = 46;
  const padY = 6;
  const maxVal = Math.max(20, ...safe);
  const stepX = width / (safe.length - 1);

  const coords = safe.map((v, i) => ({
    x: i * stepX,
    y: height - padY - (Math.max(0, v) / maxVal) * (height - padY * 2),
  }));

  let lineD = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1];
    const curr = coords[i];
    const cx = ((prev.x + curr.x) / 2).toFixed(1);
    lineD += ` C ${cx} ${prev.y.toFixed(1)}, ${cx} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }
  const areaD = `${lineD} L ${width} ${height} L 0 ${height} Z`;
  const last = coords[coords.length - 1];

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-[46px] overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id="rise-spark-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffb547" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#ffb547" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={areaD} fill="url(#rise-spark-fill)" />
      <path
        d={lineD}
        fill="none"
        stroke="#242424"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="dark:stroke-[#ffb547]"
      />
      <circle cx={last.x} cy={last.y} r="3.8" fill="#ffb547" stroke="#242424" strokeWidth="1.5" className="dark:stroke-[#f5f1e8]" />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Home Dashboard                                                             */
/* -------------------------------------------------------------------------- */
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

  // Real weekly analytics query (cached & shared with ProgressPage)
  const { data: weekly } = useQuery({
    queryKey: ["analytics", "weekly"],
    queryFn: () => api.get<AnalyticsPayload>("/api/analytics?range=weekly"),
    staleTime: 60_000,
    enabled: Boolean(dash),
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
    onSuccess: () => {
      toast.success("Task updated.");
      invalidateAll();
    },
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
      toast.success("Task added.");
      invalidateAll();
    },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Could not add task."),
  });

  const trendStats = useMemo(() => {
    const raw = weekly?.daily_trend ?? [];
    const last7 = raw.slice(-7);
    const prev7 = raw.slice(-14, -7);
    const points = last7.map((d) => d.score);
    const avg = (arr: typeof raw) =>
      arr.length ? Math.round(arr.reduce((sum, d) => sum + d.score, 0) / arr.length) : null;
    const recentAvg = avg(last7);
    const prevAvg = avg(prev7);
    const delta =
      recentAvg !== null && prevAvg !== null
        ? recentAvg - prevAvg
        : last7.length >= 2
        ? last7[last7.length - 1].score - last7[0].score
        : null;
    return { points, delta };
  }, [weekly?.daily_trend]);

  if (isLoading) return <HomeSkeleton />;

  if (error && !dash) {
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
  const firstName = dash.user_name.trim().split(/\s+/)[0] || dash.user_name;

  const pctOf = (val: number, max: number) =>
    max > 0 ? Math.min(100, Math.round((val / max) * 100)) : 0;

  const { tasks: tScore, habits: hScore, study: sScore, quiz: qScore } = dash.score_breakdown;

  const metricCards = [
    {
      name: "Tasks",
      icon: ClipboardCheck,
      points: tScore.points,
      max: tScore.max_points,
      pct: pctOf(tScore.points, tScore.max_points),
      barClass: "bg-[#ffb547]",
      iconClass: "text-[#242424] dark:text-[#ffb547]",
      to: "/routines?tab=tasks",
    },
    {
      name: "Habits",
      icon: RefreshCw,
      points: hScore.points,
      max: hScore.max_points,
      pct: pctOf(hScore.points, hScore.max_points),
      barClass: "bg-[#1b7f56] dark:bg-[#5fd6a0]",
      iconClass: "text-[#242424] dark:text-[#c7c1b4]",
      to: "/routines?tab=habits",
    },
    {
      name: "Study",
      icon: GraduationCap,
      points: sScore.points,
      max: sScore.max_points,
      pct: pctOf(sScore.points, sScore.max_points),
      barClass: "bg-[#242424] dark:bg-[#f5f1e8]",
      iconClass: "text-[#242424] dark:text-[#f5f1e8]",
      to: "/learn?tab=timer",
    },
    {
      name: "Focus",
      icon: Timer,
      points: qScore.points,
      max: qScore.max_points,
      pct: pctOf(qScore.points, qScore.max_points),
      barClass: "bg-[#d98e1b] dark:bg-[#ffc66d]",
      iconClass: "text-[#8f5400] dark:text-[#ffb547]",
      to: "/progress",
    },
  ];

  // Determine the user's real next task (prioritize pending + high priority + earliest time)
  const pendingTasks = dash.tasks_today
    .filter((t) => t.status !== "completed")
    .sort((a, b) => {
      const rank = { high: 0, medium: 1, low: 2 };
      const pDiff = rank[a.priority] - rank[b.priority];
      if (pDiff !== 0) return pDiff;
      return (a.start_time || "99:99").localeCompare(b.start_time || "99:99");
    });
  const nextTask = pendingTasks[0] ?? null;

  const topGoals = dash.goals.slice(0, 2);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = quickTitle.trim();
    if (!val || quickAddTask.isPending) return;
    quickAddTask.mutate(val);
  };

  const scoreCaption =
    dash.productivity_score >= 70
      ? "You're doing great!"
      : dash.productivity_score >= 40
      ? "Steady progress today"
      : "Start with one quick win";

  const sparkPoints =
    trendStats.points.length >= 2
      ? trendStats.points
      : [Math.max(0, dash.productivity_score - 8), dash.productivity_score];

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      {error && (
        <InlineError
          offline={!online}
          message={online ? "Showing saved dashboard — refresh failed." : "Offline — showing saved dashboard."}
          onRetry={() => refetch()}
          retrying={isFetching}
        />
      )}

      {/* 1. Desktop Greeting (mobile greeting sits beside Rise OS logo in AppShell header) */}
      <section aria-label="Greeting" className="hidden lg:flex flex-col gap-1 text-left">
        <div className="flex items-center gap-2">
          <h1 className="font-display text-[32px] font-bold leading-[1.15] tracking-[-0.025em] text-[var(--ink)]">
            <TextDecode text={`${greetingForHour(now.getHours())}, ${firstName}`} durationMs={440} />
          </h1>
          {isFetching && !isLoading && online && <SyncingPill />}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[14px] text-[var(--ink-muted)]">
          <span>A new day make it count.</span>
          <Target className="h-4 w-4 text-[#d98e1b] dark:text-[#ffb547] shrink-0" strokeWidth={2.2} aria-hidden="true" />
          {dash.overdue_count > 0 && (
            <span className="inline-flex items-center rounded-full bg-[var(--danger-soft)] text-[var(--on-danger-soft)] px-2 py-0.5 text-[11px] font-semibold tabular-nums">
              {dash.overdue_count} overdue
            </span>
          )}
        </div>
      </section>

      {(dash.overdue_count > 0 || (isFetching && !isLoading && online)) && (
        <div className="flex lg:hidden items-center gap-2 text-left">
          {dash.overdue_count > 0 && (
            <span className="inline-flex items-center rounded-full bg-[var(--danger-soft)] text-[var(--on-danger-soft)] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums">
              {dash.overdue_count} overdue
            </span>
          )}
          {isFetching && !isLoading && online && <SyncingPill />}
        </div>
      )}

      {/* 2. Productivity Score Horizontal Glass Card */}
      <section
        aria-label="Productivity score"
        className="rise-enter rise-enter-1 surface-card rounded-[24px] p-4 sm:p-5 flex items-center gap-4 sm:gap-6"
      >
        <CircularScoreGauge
          score={dash.productivity_score}
          onClick={() => setScoreInfoOpen(true)}
        />

        <div className="w-px self-stretch bg-[var(--line)] shrink-0" aria-hidden="true" />

        <div className="flex-1 min-w-0 flex flex-col gap-1.5 text-left">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-[15.5px] sm:text-[17px] font-bold text-[var(--ink)] truncate">
              Productivity Score
            </h2>
            <button
              type="button"
              onClick={() => setScoreInfoOpen(true)}
              aria-label="View productivity score breakdown"
              className="pressable text-[var(--ink-muted)] hover:text-[var(--ink)] p-0.5 rounded-full cursor-pointer shrink-0"
            >
              <Info className="h-[18px] w-[18px]" strokeWidth={2} />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {trendStats.delta !== null ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold tabular-nums",
                  trendStats.delta >= 0
                    ? "bg-[var(--success-soft)] text-[var(--on-success-soft)]"
                    : "bg-[var(--danger-soft)] text-[var(--on-danger-soft)]"
                )}
              >
                {trendStats.delta >= 0 ? (
                  <ArrowUp className="h-3 w-3 shrink-0" strokeWidth={2.5} />
                ) : (
                  <ArrowDown className="h-3 w-3 shrink-0" strokeWidth={2.5} />
                )}
                <span>
                  {trendStats.delta >= 0 ? `${trendStats.delta}%` : `${Math.abs(trendStats.delta)}%`} this week
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)] text-[11.5px] font-semibold">
                {dash.productivity_score}/100 today
              </span>
            )}
          </div>

          <WeeklySparkline points={sparkPoints} />

          <div className="flex items-center gap-1 text-[12px] font-medium text-[var(--ink-muted)]">
            <span className="truncate">{scoreCaption}</span>
            <Star className="h-3.5 w-3.5 text-[#ffb547] fill-[#ffb547] shrink-0" aria-hidden="true" />
          </div>
        </div>
      </section>

      {/* 2b. Proactive Gemini AI Insights & Recommendations */}
      <AIInsightsCard />

      {/* 3. Daily Metrics — 4 Equal Columns */}
      <section aria-label="Daily metrics" className="rise-enter rise-enter-2 grid grid-cols-4 gap-2 sm:gap-3">
        {metricCards.map(({ name, icon: Icon, points, max, pct, barClass, iconClass, to }) => (
          <Link
            key={name}
            to={to}
            className="surface-card pressable rounded-[18px] px-2 py-3 sm:px-3.5 sm:py-3.5 flex flex-col items-center text-center gap-1.5 hover:bg-[var(--card-hover)]"
          >
            <Icon className={cn("h-5 w-5 sm:h-[22px] sm:w-[22px] shrink-0", iconClass)} strokeWidth={2.1} />
            <span className="text-[11px] sm:text-[12px] font-medium text-[var(--ink-muted)] leading-none truncate w-full">
              {name}
            </span>
            <span className="font-mono text-[12px] sm:text-[14.5px] font-semibold tabular-nums text-[var(--ink)] leading-tight whitespace-nowrap">
              <NumberOdometer value={points} duration={0.55} />
              <span className="text-[var(--ink-subtle)]">/{max}</span>
            </span>
            <div className="w-full h-1.5 rounded-full bg-[var(--surface-highest)] overflow-hidden mt-0.5">
              <div
                className={cn("h-full rounded-full transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]", barClass)}
                style={{ width: `${Math.max(pct > 0 ? 8 : 0, pct)}%` }}
              />
            </div>
          </Link>
        ))}
      </section>

      {/* 4. Your Next Task — Highlighted Warm Amber Glass Card */}
      <section aria-label="Your next task" className="rise-enter rise-enter-3 flex flex-col gap-2.5">
        <div
          className={cn(
            "surface-card-tinted rounded-[22px] p-3.5 sm:p-4 flex items-center gap-3 sm:gap-4 transition-colors"
          )}
        >
          <TargetDartArt className="w-12 h-12 sm:w-14 sm:h-14 shrink-0" />

          <div className="flex-1 min-w-0 flex flex-col gap-1 text-left">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center rounded-full bg-[#fffdf8]/90 dark:bg-[#242424]/90 px-2.5 py-0.5 text-[11px] font-semibold text-[#8f5400] dark:text-[#ffb547]">
                Your Next Task
              </span>
              {nextTask && (
                <span
                  className={cn(
                    "inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold capitalize",
                    nextTask.priority === "high"
                      ? "bg-[#242424] text-[#f5f1e8] dark:bg-[#f5f1e8] dark:text-[#242424]"
                      : nextTask.priority === "medium"
                      ? "bg-[var(--card-solid)]/80 text-[var(--ink-muted)]"
                      : "bg-[var(--card-solid)]/60 text-[var(--ink-subtle)]"
                  )}
                >
                  {nextTask.priority}
                </span>
              )}
            </div>

            {nextTask ? (
              <>
                <Link
                  to="/routines?tab=tasks"
                  className="font-display text-[15px] sm:text-[16px] font-bold text-[var(--ink)] leading-snug truncate hover:underline"
                >
                  {nextTask.title}
                </Link>
                <div className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--ink-muted)]">
                  <Clock className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                  <span className="tabular-nums truncate">
                    {nextTask.start_time
                      ? nextTask.start_time
                      : nextTask.due_date
                      ? `Due ${formatShortDate(nextTask.due_date)}`
                      : formatShortDate(nextTask.scheduled_date)}{" "}
                    • <span className="capitalize">{nextTask.category}</span>
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="font-display text-[15px] font-bold text-[var(--ink)] leading-snug truncate">
                  {dash.tasks_today_total > 0 ? "All tasks completed!" : "No tasks scheduled yet"}
                </div>
                <button
                  type="button"
                  onClick={() => setQuickAddOpen((v) => !v)}
                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#945600] dark:text-[#ffb547] w-fit cursor-pointer hover:underline"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2.4} />
                  <span>Add Task</span>
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {nextTask && (
              <button
                type="button"
                disabled={!online || toggleTask.isPending}
                onClick={() => toggleTask.mutate(nextTask)}
                aria-label={`Mark ${nextTask.title} complete`}
                className="pressable inline-flex items-center justify-center rounded-full cursor-pointer disabled:opacity-50"
                title="Mark done"
              >
                <AnimatedCheckmark checked={nextTask.status === "completed"} size={34} />
              </button>
            )}
            <button
              type="button"
              onClick={() => (nextTask ? navigate("/routines?tab=tasks") : setQuickAddOpen((v) => !v))}
              aria-label={nextTask ? "Open tasks" : "Add task"}
              className="pressable h-9 w-9 rounded-full bg-[var(--primary)] text-[var(--on-primary)] shadow-sm flex items-center justify-center cursor-pointer"
            >
              {nextTask ? (
                <ArrowRight className="h-4 w-4" strokeWidth={2.4} />
              ) : (
                <Plus className="h-4 w-4" strokeWidth={2.4} />
              )}
            </button>
          </div>
        </div>

        {/* Inline Quick-Add Form */}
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
              aria-label="New task title"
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
      </section>

      {/* 5. Deep Work Session Card */}
      <section
        aria-label="Deep work session"
        className="rise-enter rise-enter-4 surface-card rounded-[22px] p-4 sm:p-5 flex items-center justify-between gap-2.5 sm:gap-4 relative overflow-hidden"
      >
        <div className="flex-1 flex flex-col gap-3 min-w-0 text-left z-10">
          <div className="flex items-start gap-2.5">
            <AudioWaveform
              className="h-5 w-5 text-[#945600] dark:text-[#ffb547] shrink-0 mt-0.5"
              strokeWidth={2.2}
            />
            <div className="min-w-0">
              <h2 className="font-display text-[15.5px] sm:text-[17px] font-bold text-[var(--ink)] leading-snug truncate">
                Deep Work Session
              </h2>
              <p className="text-[12px] font-medium text-[var(--ink-muted)] truncate">
                Focus • Learn • Achieve
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={!online || timerPending}
            onClick={() =>
              dash.active_session
                ? stopTimer.mutate(dash.active_session.id)
                : startTimer.mutate()
            }
            className={cn(
              "pressable inline-flex items-center justify-center gap-2 h-11 px-4 sm:px-5 rounded-full font-semibold text-[13.5px] shadow-[var(--card-shadow)] cursor-pointer disabled:opacity-50 w-fit whitespace-nowrap",
              dash.active_session
                ? "bg-[#242424] text-[#f5f1e8] dark:bg-[#f5f1e8] dark:text-[#242424]"
                : "bg-[var(--primary)] text-[var(--on-primary)]"
            )}
          >
            {timerPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : dash.active_session ? (
              <Square className="h-3.5 w-3.5 fill-current" />
            ) : (
              <Play className="h-4 w-4 fill-current" />
            )}
            <span>{dash.active_session ? "End Session" : "Start Focus"}</span>
          </button>
        </div>

        <div className="flex flex-col items-end justify-between gap-1 shrink-0 z-10">
          <span className="font-mono text-[24px] sm:text-[30px] font-semibold leading-none tabular-nums text-[var(--ink)]">
            {dash.active_session ? formatClock(activeElapsed) : "25:00"}
          </span>
          <StudyDeskArt className="w-[100px] sm:w-[132px] h-[60px] sm:h-[74px] -mb-2 -mr-1" />
        </div>
      </section>

      {/* 6. Bottom Two-Column Grid: Active Goals + Streak */}
      <section className="rise-enter rise-enter-5 grid grid-cols-12 gap-3 items-stretch">
        {/* Active Goals */}
        <div className="col-span-7 surface-card rounded-[22px] p-3 sm:p-4 flex flex-col justify-between gap-3 text-left min-w-0">
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <Flag className="h-4 w-4 text-[#945600] dark:text-[#ffb547] fill-current shrink-0" />
              <h2 className="font-display text-[13.5px] sm:text-[15.5px] font-bold text-[var(--ink)] truncate">
                Active Goals
              </h2>
            </div>
            <Link
              to="/routines?tab=goals"
              className="inline-flex items-center text-[11px] font-semibold text-[#945600] dark:text-[#ffb547] hover:underline shrink-0"
            >
              View all <ChevronRight className="h-3 w-3" strokeWidth={2.5} />
            </Link>
          </div>

          {topGoals.length === 0 ? (
            <div className="flex-1 flex flex-col justify-between gap-2.5 py-1">
              <p className="text-[12px] text-[var(--ink-muted)] leading-snug">
                No active goals yet.
              </p>
              <div className="flex justify-end">
                <Button
                  size="sm"
                  onClick={() => navigate("/routines?tab=goals&new=1")}
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2.4} /> Add Goal
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {topGoals.map((g, idx) => {
                const GoalIcon = idx === 0 ? BookOpen : Award;
                const doneMs = g.milestones.filter((m) => m.done).length;
                const subText =
                  g.milestones.length > 0
                    ? `${doneMs}/${g.milestones.length} milestones`
                    : `${g.current_value}/${g.target_value} ${g.unit}`;
                return (
                  <Link
                    key={g.id}
                    to="/routines?tab=goals"
                    className="flex items-center gap-2.5 group min-w-0"
                  >
                    <span
                      className={cn(
                        "h-8 w-8 rounded-full flex items-center justify-center shrink-0",
                        idx === 0
                          ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                          : "bg-[var(--secondary-container)] text-[var(--on-secondary-container)]"
                      )}
                    >
                      <GoalIcon className="h-4 w-4" strokeWidth={2} />
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-[12.5px] font-semibold text-[var(--ink)] truncate group-hover:underline">
                        {g.title}
                      </div>
                      <div className="text-[10.5px] text-[var(--ink-muted)] truncate">
                        {subText}
                      </div>
                      <div className="flex items-center gap-1.5 mt-1">
                        <div className="flex-1 h-1.5 rounded-full bg-[var(--surface-highest)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[var(--primary)] transition-all duration-500"
                            style={{ width: `${Math.min(100, Math.max(0, g.progress_pct))}%` }}
                          />
                        </div>
                        <span className="font-mono text-[10.5px] font-semibold tabular-nums text-[var(--ink)] shrink-0">
                          <NumberOdometer value={g.progress_pct} suffix="%" duration={0.5} />
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Streak Card */}
        <Link
          to="/routines?tab=habits"
          className={cn(
            "col-span-5 pressable rounded-[22px] p-3.5 sm:p-4 flex flex-col justify-between relative overflow-hidden border backdrop-blur-xl shadow-[var(--card-shadow)] text-left",
            "bg-[#fff6e5]/90 border-[#ffb547]/35",
            "dark:bg-[#242424]/92 dark:border-[#ffb547]/22"
          )}
        >
          <div className="flex flex-col gap-1 z-10">
            <span className="h-8 w-8 rounded-full bg-[#ffb547]/22 flex items-center justify-center mb-1">
              <Flame className="h-5 w-5 text-[#e07a16] fill-[#ffb547]" strokeWidth={1.8} />
            </span>
            <div className="font-display text-[19px] sm:text-[21px] font-bold leading-[1.12] tracking-[-0.02em] text-[var(--ink)] tabular-nums">
              <NumberOdometer value={dash.current_streak} duration={0.55} /> Day
              <br />
              Streak
            </div>
            <p className="text-[11.5px] font-medium text-[var(--ink-muted)] mt-0.5">
              {dash.current_streak > 0 ? "Keep going!" : "Start today"}
            </p>
          </div>
          <StreakMountainArt className="absolute -bottom-1 -right-2 w-[88px] sm:w-[104px] h-[72px] sm:h-[84px] opacity-95 pointer-events-none" />
        </Link>
      </section>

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
                    className="h-full bg-[var(--primary)] rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
          <div className="pt-3 border-t border-[var(--line)] flex items-center justify-between text-[15px] font-bold">
            <span>Total</span>
            <span className="font-mono text-[var(--accent-text)] tabular-nums">
              <NumberOdometer value={dash.productivity_score} duration={0.5} /> / 100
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
