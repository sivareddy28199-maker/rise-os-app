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
import {
  Badge,
  Button,
  EmptyState,
  SegmentedTabs,
  Skeleton,
  SurfaceCard,
} from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { formatShortDate, quizModeLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AnalyticsPayload } from "@/types/api";

const tooltipStyle = {
  backgroundColor: "var(--card-solid)",
  border: "1px solid var(--line-strong)",
  borderRadius: "14px",
  fontSize: "12px",
  color: "var(--ink)",
  boxShadow: "var(--card-shadow)",
};

type ProgressSection = "overview" | "study" | "habits" | "tasks";

export function ProgressPage() {
  const navigate = useNavigate();
  const [range, setRange] = useState<"daily" | "weekly" | "monthly">("monthly");
  const [section, setSection] = useState<ProgressSection>("overview");

  const { data, isLoading } = useQuery({
    queryKey: ["analytics", range],
    queryFn: () => api.get<AnalyticsPayload>(`/api/analytics?range=${range}`),
  });

  const { scoreSeries, studySeries, habitSeries, taskSeries } = useMemo(() => {
    const trend = data?.daily_trend ?? [];
    return {
      scoreSeries: trend.map<ActivityPoint>((d) => ({
        label: formatShortDate(d.date),
        value: d.score,
        detail: `${d.tasks_completed} tasks • ${d.habits_completed} habits • ${d.study_minutes}m`,
      })),
      studySeries: trend.map<ActivityPoint>((d) => ({
        label: formatShortDate(d.date),
        value: d.study_minutes,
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
        detail: `score ${d.score} • ${d.study_minutes}m study`,
      })),
    };
  }, [data?.daily_trend]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-14 w-64" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    );
  }

  if (!data) {
    return (
      <EmptyState
        icon={<BarChart3 className="h-6 w-6" />}
        title="No analytics available"
        description="Start completing tasks, habits, study sessions, or quizzes to unlock your reports."
      />
    );
  }

  const { kpis } = data;
  const chartData = data.daily_trend.map((d) => ({
    ...d,
    label: d.date.slice(5),
  }));
  const hasStudy = chartData.some((d) => d.study_minutes > 0);
  const hasScore = chartData.some((d) => d.score > 0);
  const windowLabel = range === "daily" ? "7D avg" : range === "weekly" ? "14D avg" : "30D avg";

  const subjectBarColors = ["#2575fc", "#0ea371", "#7c5dfa", "#f59e0b"];

  const rangeToggle = (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
      <div className="flex items-center justify-center sm:justify-start gap-2 text-[11.5px] font-medium text-[var(--ink-subtle)]">
        <span className="tabular-nums">
          {formatShortDate(data.start_date)} → {formatShortDate(data.end_date)}
        </span>
        <span aria-hidden="true">•</span>
        <span className="font-semibold text-[var(--ink-muted)] tabular-nums">
          {windowLabel}: {kpis.avg_score}%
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
              "min-w-[48px] h-8 px-3.5 rounded-full text-xs font-bold transition cursor-pointer",
              range === val
                ? "btn-rise-gradient text-white"
                : "surface-inset text-[var(--ink-muted)] hover:text-[var(--ink)]"
            )}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Reference Header */}
      <div className="flex items-center justify-between gap-3 px-0.5">
        <div>
          <h2 className="text-[24px] sm:text-[26px] font-bold tracking-[-0.025em] leading-tight text-[var(--ink)]">
            Progress
          </h2>
          <p className="text-[13px] font-medium text-[var(--ink-muted)]">Track • Analyze • Improve</p>
        </div>
        <div className="h-10 w-10 rounded-full surface-card flex items-center justify-center text-[var(--accent)] shrink-0">
          <Calendar className="h-[18px] w-[18px]" />
        </div>
      </div>

      {/* Category Pill Tabs */}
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

      {/* Interactive ActivityRibbon driven by real daily_trend telemetry */}
      {section === "overview" && (
        <div className="space-y-2">
          <ActivityRibbon
            data={scoreSeries}
            label="Overall Productivity"
            unit="/ 100"
            color="#7c5dfa"
            maxScale={100}
            height={128}
            footer={rangeToggle}
          />
          {!hasScore && (
            <p className="text-xs text-[var(--ink-muted)] px-1 text-center">
              Complete a task, habit, study block, or quiz to populate your real productivity curve.
            </p>
          )}
        </div>
      )}

      {section === "study" && (
        <ActivityRibbon
          data={studySeries}
          label="Daily Study Focus"
          unit="min"
          color="#2575fc"
          height={128}
          footer={rangeToggle}
        />
      )}

      {section === "habits" && (
        <ActivityRibbon
          data={habitSeries}
          label="Daily Habits Completed"
          unit="habits"
          color="#0ea371"
          height={120}
          footer={rangeToggle}
        />
      )}

      {section === "tasks" && (
        <ActivityRibbon
          data={taskSeries}
          label="Daily Tasks Completed"
          unit="tasks"
          color="#7c5dfa"
          height={120}
          footer={rangeToggle}
        />
      )}

      {/* 3 Compact Highlight KPI Tiles (Study Hours / Tasks Done / Habit Streak) */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
        <SurfaceCard className="p-3 sm:p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--ink-muted)]">
            <Clock className="h-4 w-4 text-[#2575fc] shrink-0" />
            <span className="truncate">Study Hours</span>
          </div>
          <div className="text-[19px] sm:text-[24px] font-bold tabular-nums text-[var(--ink)] leading-tight">
            {kpis.study_hours}h
          </div>
          <div className="text-[11px] font-normal text-[var(--ink-subtle)] truncate">Logged focus</div>
        </SurfaceCard>

        <SurfaceCard className="p-3 sm:p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--ink-muted)]">
            <CheckCircle2 className="h-4 w-4 text-[#0ea371] shrink-0" />
            <span className="truncate">Tasks Done</span>
          </div>
          <div className="text-[19px] sm:text-[24px] font-bold tabular-nums text-[var(--ink)] leading-tight">
            {kpis.tasks_completed}
            <span className="text-xs font-medium text-[var(--ink-subtle)]">/{kpis.tasks_total}</span>
          </div>
          <div className="text-[11px] font-normal tabular-nums text-[var(--ink-subtle)] truncate">
            {kpis.task_completion_rate}% rate
          </div>
        </SurfaceCard>

        <SurfaceCard className="p-3 sm:p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--ink-muted)]">
            <Flame className="h-4 w-4 text-[#e08209] shrink-0" />
            <span className="truncate">Habit Streak</span>
          </div>
          <div className="text-[19px] sm:text-[24px] font-bold tabular-nums text-[var(--ink)] leading-tight">
            {kpis.current_streak}d
          </div>
          <div className="text-[11px] font-normal tabular-nums text-[var(--ink-subtle)] truncate">
            Best: {kpis.longest_streak}d
          </div>
        </SurfaceCard>
      </div>

      {/* Subject Performance + Daily Study Minutes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {(section === "overview" || section === "study") && (
          <SurfaceCard className="space-y-3.5 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold text-[var(--ink)]">Subject Performance</h3>
              <button
                type="button"
                onClick={() => navigate("/learn")}
                className="text-xs font-semibold text-[var(--accent)] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
              >
                View Details <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              {data.subject_breakdown.map((s, idx) => (
                <div key={s.subject_id} className="grid grid-cols-12 items-center gap-2 text-xs">
                  <span className="col-span-4 font-semibold text-[var(--ink)] truncate">
                    <span className="sm:hidden">{s.short_name || s.name}</span>
                    <span className="hidden sm:inline">{s.name}</span>
                  </span>
                  <div className="col-span-6 h-2.5 rounded-full bg-[var(--line)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${s.accuracy}%`,
                        backgroundColor: s.color || subjectBarColors[idx % subjectBarColors.length],
                      }}
                    />
                  </div>
                  <span className="col-span-2 text-right font-bold tabular-nums text-[var(--ink)]">
                    {s.attempts > 0 ? `${s.accuracy}%` : "—"}
                  </span>
                </div>
              ))}
            </div>
            <div className="pt-2 border-t border-[var(--line)] flex items-center justify-between text-xs text-[var(--ink-muted)]">
              <span>Quiz Accuracy ({kpis.quiz_attempts_count} Q)</span>
              <span className="font-bold text-[var(--ink)] tabular-nums">{kpis.quiz_accuracy}%</span>
            </div>
          </SurfaceCard>
        )}

        {(section === "overview" || section === "study") && (
          <SurfaceCard className="space-y-3 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold text-[var(--ink)]">Daily Study Minutes</h3>
              <span className="text-[11px] text-[var(--ink-subtle)]">Focus timer logs</span>
            </div>
            {!hasStudy ? (
              <p className="text-xs text-[var(--ink-muted)] py-12 text-center">
                No completed study timer sessions in this window yet.
              </p>
            ) : (
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10.5, fill: "var(--ink-muted)" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10.5, fill: "var(--ink-muted)" }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="study_minutes" name="Minutes" fill="#6366f1" radius={[8, 8, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </SurfaceCard>
        )}
      </div>

      {/* 28-day Habit Heatmap + Actionable Insights / Goals & Mock History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {(section === "overview" || section === "habits") && (
          <SurfaceCard className="space-y-3 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold text-[var(--ink)]">28-Day Habit Heatmap</h3>
              <Badge tone="success">{kpis.habit_consistency_rate}% consistency</Badge>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {data.habit_heatmap.map((cell) => (
                <div
                  key={cell.date}
                  title={`${cell.date}: ${cell.completed}/${cell.total} habits`}
                  className="h-9 rounded-xl flex items-center justify-center text-[10.5px] font-bold tabular-nums border border-[var(--line)]"
                  style={{
                    backgroundColor:
                      cell.ratio > 0 ? `rgba(14, 163, 113, ${Math.max(0.24, cell.ratio)})` : "var(--card-inset)",
                    color: cell.ratio > 0.55 ? "#ffffff" : "var(--ink-muted)",
                  }}
                >
                  {Number(cell.date.slice(8))}
                </div>
              ))}
            </div>
          </SurfaceCard>
        )}

        {(section === "overview" || section === "tasks" || section === "study") && (
          <SurfaceCard className="space-y-3 p-4 sm:p-5">
            <h3 className="text-[15px] font-semibold flex items-center gap-1.5 text-[var(--ink)]">
              <Target className="h-[18px] w-[18px] text-[#0ea371]" /> Goals &amp; Mock History
            </h3>
            <div className="rounded-2xl surface-inset p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[var(--ink)]">Goal Completion</div>
                <div className="text-[11px] text-[var(--ink-muted)]">
                  {kpis.goals_completed} completed out of {kpis.goals_total} active/done
                </div>
              </div>
              <Badge tone="accent">{kpis.goals_avg_progress}% avg</Badge>
            </div>
            {data.mock_history.length > 0 ? (
              <div className="divide-y divide-[var(--line)]">
                {data.mock_history.slice(-5).reverse().map((m) => (
                  <div key={m.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-start gap-2 min-w-0">
                      <Award className="h-4 w-4 text-[var(--warning)] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--ink)] truncate">{quizModeLabel(m.mode)}</div>
                        <div className="text-[10.5px] text-[var(--ink-subtle)]">{m.date}</div>
                      </div>
                    </div>
                    <span className="font-bold tabular-nums shrink-0 text-[var(--accent)]">
                      {m.score}/{m.max_score} ({m.percentage}%)
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--ink-muted)]">No completed mock tests yet.</p>
            )}
          </SurfaceCard>
        )}
      </div>

      {/* Actionable Insights */}
      {section === "overview" && data.insights.length > 0 && (
        <SurfaceCard className="space-y-3 p-4 sm:p-5">
          <h3 className="text-[15px] font-semibold flex items-center gap-1.5 text-[var(--ink)]">
            <AlertTriangle className="h-[18px] w-[18px] text-[var(--warning)]" /> Actionable Insights
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {data.insights.map((ins, i) => (
              <div
                key={i}
                className="rounded-2xl surface-inset p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--ink)]">{ins.title}</div>
                  <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">{ins.detail}</div>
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
