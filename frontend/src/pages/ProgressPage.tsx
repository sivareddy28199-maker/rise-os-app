import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  Award,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Flame,
  Target,
} from "lucide-react";
import ActivityRibbon, { type ActivityPoint } from "@/components/progress/ActivityRibbon";
import { ProgressAnalysisCard } from "@/components/progress/ProgressAnalysisCard";
import { NumberOdometer, TextDecode } from "@/components/ui/motion";
import {
  Badge,
  Button,
  EmptyState,
  SegmentedTabs,
  SurfaceCard,
} from "@/components/ui/primitives";
import { ErrorState, InlineError, ProgressSkeleton, SyncingPill } from "@/components/ui/states";
import { api, ApiError } from "@/lib/api";
import { formatShortDate, quizModeLabel } from "@/lib/format";
import { useOnlineStatus } from "@/lib/pwa";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import type { AnalyticsPayload } from "@/types/api";

const tooltipStyle = {
  backgroundColor: "var(--glass-strong-bg)",
  backdropFilter: "blur(16px)",
  border: "1px solid var(--card-border)",
  borderRadius: "16px",
  fontSize: "12px",
  color: "var(--ink)",
  boxShadow: "var(--glass-shadow)",
};

type ProgressSection = "overview" | "study" | "habits" | "tasks";

export function ProgressPage() {
  const navigate = useNavigate();
  const online = useOnlineStatus();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const [range, setRange] = useState<"daily" | "weekly" | "monthly">("monthly");
  const [section, setSection] = useState<ProgressSection>("overview");

  const accentPrimary = isDark ? "#ffb547" : "#242424";
  const accentSecondary = isDark ? "#c7c1b4" : "#635f58";
  const accentAmber = "#ffb547";

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["analytics", range],
    queryFn: () => api.get<AnalyticsPayload>(`/api/analytics?range=${range}`),
  });

  const { scoreSeries, studySeries, habitSeries, taskSeries } = useMemo(() => {
    const trend = data?.daily_trend ?? [];
    return {
      scoreSeries: trend.map<ActivityPoint>((d) => ({
        label: formatShortDate(d.date),
        value: d.score,
        detail: `${d.tasks_completed} tasks • ${d.habits_completed} habits • ${(d.study_minutes / 60).toFixed(2)}h`,
      })),
      studySeries: trend.map<ActivityPoint>((d) => ({
        label: formatShortDate(d.date),
        value: Number((d.study_minutes / 60).toFixed(2)),
        detail: `${d.quiz_answered} quiz Q • score ${d.score}`,
      })),
      habitSeries: trend.map<ActivityPoint>((d) => ({
        label: formatShortDate(d.date),
        value: d.habits_completed,
        detail: `score ${d.score} • ${d.tasks_completed} tasks`,
      })),
      taskSeries: trend.map<ActivityPoint>((d) => ({
        label: formatShortDate(d.date),
        value: d.tasks_completed,
        detail: `score ${d.score} • ${(d.study_minutes / 60).toFixed(2)}h study`,
      })),
    };
  }, [data?.daily_trend]);

  if (isLoading) {
    return <ProgressSkeleton />;
  }

  if (error && !data) {
    return (
      <ErrorState
        offline={!online}
        title="Unable to load analytics"
        description={error instanceof ApiError ? error.detail : "Check your connection and retry."}
        onRetry={() => refetch()}
        retrying={isFetching}
      />
    );
  }

  if (!data) {
    return (
      <EmptyState
        icon={<BarChart3 className="h-5 w-5" strokeWidth={2} />}
        title="No analytics yet"
        description="Log activity to unlock reports."
        action={<Button size="sm" onClick={() => navigate("/routines")}>Open Routines</Button>}
      />
    );
  }

  const { kpis } = data;
  const chartData = data.daily_trend.map((d) => ({
    ...d,
    study_hours: Number((d.study_minutes / 60).toFixed(2)),
    label: d.date.slice(5),
  }));
  const studyChartData = data.daily_trend.slice(-10).map((d) => ({
    ...d,
    study_hours: Number((d.study_minutes / 60).toFixed(2)),
    dayLabel: String(Number(d.date.slice(8, 10))),
    fullDate: formatShortDate(d.date),
  }));
  const hasStudy = studyChartData.some((d) => d.study_minutes > 0);
  const hasScore = chartData.some((d) => d.score > 0);
  const windowLabel = range === "daily" ? "7D avg" : range === "weekly" ? "14D avg" : "30D avg";

  const rangeToggle = (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
      <div className="flex items-center justify-center sm:justify-start gap-2.5 text-[12px] font-normal text-[var(--ink-subtle)]">
        <span className="tabular-nums">
          {formatShortDate(data.start_date)} – {formatShortDate(data.end_date)}
        </span>
        <span className="font-mono font-semibold text-[var(--ink-muted)] tabular-nums">
          {windowLabel} {kpis.avg_score}%
        </span>
      </div>
      <div className="flex items-center justify-center gap-1.5">
        {([
          ["daily", "7D"],
          ["weekly", "14D"],
          ["monthly", "30D"],
        ] as const).map(([val, label]) => (
          <button
            key={val}
            type="button"
            onClick={() => setRange(val)}
            className={cn(
              "pressable min-w-[48px] h-8 px-3.5 rounded-full text-xs font-semibold cursor-pointer transition",
              range === val
                ? "bg-[var(--primary)] text-[var(--on-primary)]"
                : "glass-pill text-[var(--ink-muted)] hover:text-[var(--ink)]"
            )}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      {error && (
        <InlineError
          offline={!online}
          message={online ? "Couldn't refresh analytics — showing saved report." : "Offline — showing saved report."}
          onRetry={() => refetch()}
          retrying={isFetching}
        />
      )}

      {/* Header */}
      <div className="rise-enter flex items-end justify-between gap-3">
        <div className="min-w-0 text-left space-y-0.5">
          <div className="flex items-center gap-2">
            <h1 className="font-display text-[30px] sm:text-[32px] font-bold tracking-[-0.025em] leading-[1.15] text-[var(--ink)] truncate">
              <TextDecode text="Progress" durationMs={380} />
            </h1>
            {isFetching && !isLoading && online && <SyncingPill />}
          </div>
          <p className="text-[13.5px] font-normal text-[var(--ink-muted)] truncate">
            Analytics, trends &amp; insights
          </p>
        </div>
        <div className="h-10 w-10 rounded-full glass-pill flex items-center justify-center text-[var(--ink-muted)] shrink-0">
          <Calendar className="h-[18px] w-[18px]" strokeWidth={2} />
        </div>
      </div>

      {/* Category Pill Tabs */}
      <div className="rise-enter rise-enter-1">
        <SegmentedTabs
          value={section}
          onChange={setSection}
          items={[
            { value: "overview", label: "Overview" },
            { value: "study", label: "Study" },
            { value: "habits", label: "Habits" },
            { value: "tasks", label: "Tasks" },
          ]}
        />
      </div>

      {/* Interactive ActivityRibbon driven by real daily_trend telemetry */}
      {section === "overview" && (
        <div className="rise-enter rise-enter-2 space-y-2 text-left">
          <ActivityRibbon
            data={scoreSeries}
            label="Productivity"
            unit="/ 100"
            color={accentAmber}
            maxScale={100}
            height={128}
            footer={rangeToggle}
          />
          {!hasScore && (
            <p className="text-xs text-[var(--ink-muted)] px-1 text-left">
              Complete an activity to populate this curve.
            </p>
          )}
        </div>
      )}

      {section === "study" && (
        <div className="rise-enter rise-enter-2">
          <ActivityRibbon
            data={studySeries}
            label="Study Hours"
            unit="hrs"
            formatValue={(v) => v.toFixed(2)}
            color={accentPrimary}
            height={128}
            footer={rangeToggle}
          />
        </div>
      )}

      {section === "habits" && (
        <div className="rise-enter rise-enter-2">
          <ActivityRibbon
            data={habitSeries}
            label="Habits"
            unit="done"
            color={accentAmber}
            height={120}
            footer={rangeToggle}
          />
        </div>
      )}

      {section === "tasks" && (
        <div className="rise-enter rise-enter-2">
          <ActivityRibbon
            data={taskSeries}
            label="Tasks"
            unit="done"
            color={accentSecondary}
            height={120}
            footer={rangeToggle}
          />
        </div>
      )}

      {/* 3 Compact Highlight KPI Tiles */}
      <div className="rise-enter rise-enter-3 grid grid-cols-3 gap-2.5 sm:gap-3">
        <SurfaceCard className="p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--ink-muted)]">
            <Clock className="h-4 w-4 text-[var(--accent-text)] shrink-0" strokeWidth={2} />
            <span className="truncate">Study</span>
          </div>
          <div className="font-mono text-[19px] sm:text-[22px] font-semibold tabular-nums text-[var(--ink)] leading-tight">
            <NumberOdometer value={kpis.study_hours} decimals={kpis.study_hours % 1 === 0 ? 0 : 1} suffix="h" duration={0.55} />
          </div>
          <div className="text-[11px] font-normal text-[var(--ink-subtle)] truncate">Focus</div>
        </SurfaceCard>

        <SurfaceCard className="p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--ink-muted)]">
            <CheckCircle2 className="h-4 w-4 text-[var(--success)] shrink-0" strokeWidth={2} />
            <span className="truncate">Tasks</span>
          </div>
          <div className="font-mono text-[19px] sm:text-[22px] font-semibold tabular-nums text-[var(--ink)] leading-tight">
            <NumberOdometer value={kpis.tasks_completed} duration={0.5} />
            <span className="text-xs font-medium text-[var(--ink-subtle)]">/{kpis.tasks_total}</span>
          </div>
          <div className="text-[11px] font-normal tabular-nums text-[var(--ink-subtle)] truncate">
            <NumberOdometer value={kpis.task_completion_rate} suffix="%" duration={0.5} />
          </div>
        </SurfaceCard>

        <SurfaceCard className="p-3.5 space-y-1">
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--ink-muted)]">
            <Flame className="h-4 w-4 text-[#e07a16] fill-[#ffb547] shrink-0" strokeWidth={2} />
            <span className="truncate">Streak</span>
          </div>
          <div className="font-mono text-[19px] sm:text-[22px] font-semibold tabular-nums text-[var(--ink)] leading-tight">
            <NumberOdometer value={kpis.current_streak} suffix="d" duration={0.5} />
          </div>
          <div className="text-[11px] font-normal tabular-nums text-[var(--ink-subtle)] truncate">
            Best {kpis.longest_streak}d
          </div>
        </SurfaceCard>
      </div>

      {/* Subject Performance + Daily Study Hours (balanced asymmetric grid) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
        {(section === "overview" || section === "study") && (
          <SurfaceCard className="lg:col-span-5 space-y-3.5 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-[16px] font-bold text-[var(--ink)] truncate">Subject Performance</h3>
              <button
                type="button"
                onClick={() => navigate("/learn")}
                className="pressable text-xs font-semibold text-[var(--accent-text)] hover:underline inline-flex items-center gap-0.5 cursor-pointer shrink-0"
              >
                Details <ChevronRight className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
            <div className="space-y-3">
              {data.subject_breakdown.map((s) => (
                <div key={s.subject_id} className="grid grid-cols-12 items-center gap-2 text-xs">
                  <span className="col-span-4 font-medium text-[var(--ink)] break-words">
                    <span className="sm:hidden">{s.short_name || s.name}</span>
                    <span className="hidden sm:inline">{s.name}</span>
                  </span>
                  <div className="col-span-6 h-2 rounded-full bg-[var(--surface-highest)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--primary)] transition-all"
                      style={{ width: `${s.accuracy}%` }}
                    />
                  </div>
                  <span className="col-span-2 text-right font-mono font-semibold tabular-nums text-[var(--ink)]">
                    {s.attempts > 0 ? `${s.accuracy}%` : "—"}
                  </span>
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-[var(--line)] flex items-center justify-between text-xs text-[var(--ink-muted)]">
              <span>Quiz Accuracy ({kpis.quiz_attempts_count} Q)</span>
              <span className="font-mono font-semibold text-[var(--ink)] tabular-nums">{kpis.quiz_accuracy}%</span>
            </div>
          </SurfaceCard>
        )}

        {(section === "overview" || section === "study") && (
          <SurfaceCard className="lg:col-span-7 space-y-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-[16px] font-bold text-[var(--ink)] truncate">Daily Study Hours</h3>
              <span className="text-[11px] font-medium text-[var(--ink-subtle)] shrink-0">Last 10 days</span>
            </div>
            {!hasStudy ? (
              <p className="text-xs text-[var(--ink-muted)] py-8 text-left">
                No study sessions logged yet.
              </p>
            ) : (
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={studyChartData} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                    <XAxis dataKey="dayLabel" tick={{ fontSize: 11, fill: "var(--ink-muted)" }} axisLine={false} tickLine={false} />
                    <YAxis
                      tick={{ fontSize: 11, fill: "var(--ink-muted)" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v}h`}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      labelFormatter={(_label, payload) => payload?.[0]?.payload?.fullDate || ""}
                      formatter={(value) => [`${Number(value).toFixed(2)} hrs`, "Study Hours"]}
                    />
                    <Bar dataKey="study_hours" name="Hours" fill={accentPrimary} radius={[8, 8, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </SurfaceCard>
        )}
      </div>

      {/* Goals & Mocks */}
      {(section === "overview" || section === "tasks" || section === "study") && (
        <SurfaceCard className="space-y-3 p-4">
          <h3 className="font-display text-[16px] font-bold flex items-center gap-1.5 text-[var(--ink)] truncate">
            <Target className="h-[18px] w-[18px] text-[var(--secondary)] shrink-0" strokeWidth={2} />
            <span className="truncate">Goals &amp; Mocks</span>
          </h3>
          <div className="rounded-[16px] surface-inset p-3.5 min-h-[60px] flex items-center justify-between gap-3">
            <div className="text-xs font-semibold text-[var(--ink)]">Goal Completion</div>
            <Badge tone="accent">{kpis.goals_avg_progress}% avg</Badge>
          </div>
          {data.mock_history.length > 0 ? (
            <div className="divide-y divide-[var(--line)]">
              {data.mock_history.slice(-5).reverse().map((m) => (
                <div key={m.id} className="py-2.5 flex items-center justify-between gap-3 text-xs text-left">
                  <div className="flex items-start gap-2 min-w-0">
                    <Award className="h-4 w-4 text-[var(--brand-pink)] shrink-0 mt-0.5" strokeWidth={2} />
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--ink)] break-words">{quizModeLabel(m.mode)}</div>
                      <div className="text-[11px] text-[var(--ink-subtle)]">{formatShortDate(m.date)}</div>
                    </div>
                  </div>
                  <span className="font-mono font-semibold tabular-nums shrink-0 text-[var(--accent-text)]">
                    {m.score}/{m.max_score} ({m.percentage}%)
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--ink-muted)] text-left">No mock tests yet.</p>
          )}
        </SurfaceCard>
      )}

      {/* Automated Gemini Progress Analysis */}
      {section === "overview" && <ProgressAnalysisCard range={range} />}

      {/* Insights */}
      {section === "overview" && data.insights.length > 0 && (
        <SurfaceCard className="space-y-3 p-4">
          <h3 className="font-display text-[16px] font-bold flex items-center gap-1.5 text-[var(--ink)] truncate">
            <AlertTriangle className="h-[18px] w-[18px] text-[var(--brand-pink)] shrink-0" strokeWidth={2} />
            <span className="truncate">Insights</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.insights.map((ins, i) => (
              <div
                key={i}
                className="rounded-xl surface-inset p-3.5 flex items-center justify-between gap-3 text-left"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--ink)] break-words">{ins.title}</div>
                  <div className="text-[11.5px] text-[var(--ink-muted)] mt-0.5">{ins.detail}</div>
                </div>
                <Button
                  size="sm"
                  variant="soft"
                  onClick={() =>
                    navigate(
                      ins.cta === "practice"
                        ? "/learn?tab=practice"
                        : ins.cta === "revision"
                        ? "/learn?tab=revision"
                        : ins.cta === "habits"
                        ? "/routines?tab=habits"
                        : "/routines?tab=tasks"
                    )
                  }
                >
                  Open
                </Button>
              </div>
            ))}
          </div>
        </SurfaceCard>
      )}
    </div>
  );
}
