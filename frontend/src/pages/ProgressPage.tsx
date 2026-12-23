import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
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
  Flame,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  Badge,
  Button,
  EmptyState,
  SegmentedTabs,
  Skeleton,
  SurfaceCard,
} from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { quizModeLabel } from "@/lib/format";
import type { AnalyticsPayload } from "@/types/api";

const tooltipStyle = {
  backgroundColor: "var(--card)",
  border: "1px solid var(--line-strong)",
  borderRadius: "12px",
  fontSize: "12px",
  color: "var(--ink)",
  boxShadow: "var(--card-shadow)",
};

export function ProgressPage() {
  const navigate = useNavigate();
  const [range, setRange] = useState<"daily" | "weekly" | "monthly">("weekly");

  const { data, isLoading } = useQuery({
    queryKey: ["analytics", range],
    queryFn: () => api.get<AnalyticsPayload>(`/api/analytics?range=${range}`),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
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

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-[var(--ink)]">Performance Analytics</h2>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Computed from your real records ({data.start_date} to {data.end_date}).
          </p>
        </div>
        <SegmentedTabs
          value={range}
          onChange={setRange}
          className="w-fit"
          items={[
            { value: "daily", label: "7 Days" },
            { value: "weekly", label: "14 Days" },
            { value: "monthly", label: "30 Days" },
          ]}
        />
      </div>

      {/* Grouped KPI Summary Card (consistent captions on every metric) */}
      <SurfaceCard className="p-0 overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-3 divide-x divide-y divide-[var(--line)]">
          <div className="p-4 sm:p-5">
            <div className="text-xs font-medium text-[var(--ink-muted)]">Avg Productivity Score</div>
            <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-[var(--accent)]">
              {kpis.avg_score}{" "}
              <span className="text-xs font-semibold text-[var(--ink-muted)]">/ 100</span>
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--ink-subtle)]">Weighted daily index</div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="text-xs font-medium text-[var(--ink-muted)]">Task Completion</div>
            <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-[var(--ink)]">
              {kpis.task_completion_rate}%
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--ink-subtle)] tabular-nums">
              {kpis.tasks_completed}/{kpis.tasks_total} completed
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="text-xs font-medium text-[var(--ink-muted)]">Habit Consistency</div>
            <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-[var(--ink)]">
              {kpis.habit_consistency_rate}%
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--ink-subtle)]">Selected window avg</div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="text-xs font-medium text-[var(--ink-muted)]">Study Hours</div>
            <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-[var(--ink)]">
              {kpis.study_hours}h
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--ink-subtle)]">Logged timer focus</div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="text-xs font-medium text-[var(--ink-muted)]">Quiz Accuracy</div>
            <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-[var(--ink)]">
              {kpis.quiz_accuracy}%
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--ink-subtle)] tabular-nums">
              {kpis.quiz_attempts_count} Q answered
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="text-xs font-medium text-[var(--ink-muted)] flex items-center gap-1">
              <Flame className="h-3.5 w-3.5 text-[var(--warning)]" /> Active Streak
            </div>
            <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-[var(--ink)]">
              {kpis.current_streak}d
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--ink-subtle)] tabular-nums">
              Best: {kpis.longest_streak}d
            </div>
          </div>
        </div>
      </SurfaceCard>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SurfaceCard className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold flex items-center gap-1.5 text-[var(--ink)]">
              <TrendingUp className="h-4 w-4 text-[var(--accent)]" /> Productivity Score Trend
            </h3>
            <span className="text-[11px] text-[var(--ink-subtle)]">0–100 scale</span>
          </div>
          {!hasScore ? (
            <p className="text-xs text-[var(--ink-muted)] py-16 text-center">
              No productivity data yet in this window. Complete a task, habit, study block, or quiz to populate this chart.
            </p>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="scoreAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#007aff" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="#007aff" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--ink-muted)" }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "var(--ink-muted)" }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Area
                    type="monotone"
                    dataKey="score"
                    name="Score"
                    stroke="#007aff"
                    strokeWidth={2.25}
                    fill="url(#scoreAreaFill)"
                    activeDot={{ r: 4, strokeWidth: 0, fill: "#007aff" }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </SurfaceCard>

        <SurfaceCard className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[var(--ink)]">Daily Study Minutes</h3>
            <span className="text-[11px] text-[var(--ink-subtle)]">Focus timer logs</span>
          </div>
          {!hasStudy ? (
            <p className="text-xs text-[var(--ink-muted)] py-16 text-center">
              No completed study timer sessions in this window yet.
            </p>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--ink-muted)" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: "var(--ink-muted)" }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="study_minutes" name="Minutes" fill="#6366f1" radius={[6, 6, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SurfaceCard>
      </div>

      {/* 28-day Habit Consistency Heatmap + Subject Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SurfaceCard className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[var(--ink)]">28-Day Habit Heatmap</h3>
            <span className="text-[11px] text-[var(--ink-subtle)]">Darker = higher completion</span>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {data.habit_heatmap.map((cell) => (
              <div
                key={cell.date}
                title={`${cell.date}: ${cell.completed}/${cell.total} habits`}
                className="h-9 rounded-lg flex items-center justify-center text-[10px] font-semibold tabular-nums border border-[var(--line)]"
                style={{
                  backgroundColor:
                    cell.ratio > 0 ? `rgba(15, 159, 110, ${Math.max(0.22, cell.ratio)})` : "var(--card-inset)",
                  color: cell.ratio > 0.55 ? "#ffffff" : "var(--ink-muted)",
                }}
              >
                {Number(cell.date.slice(8))}
              </div>
            ))}
          </div>
        </SurfaceCard>

        <SurfaceCard className="space-y-3">
          <h3 className="text-sm font-bold text-[var(--ink)]">Subject-Wise Performance</h3>
          <div className="space-y-3.5">
            {data.subject_breakdown.map((s) => (
              <div key={s.subject_id} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--ink)] truncate">{s.name}</span>
                  <span className="text-[var(--ink-muted)] tabular-nums shrink-0">
                    {s.attempts > 0 ? `${s.accuracy}% (${s.attempts} Q)` : "No quiz data"} • {s.study_hours}h
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--card-inset)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${s.accuracy}%`, backgroundColor: s.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </SurfaceCard>
      </div>

      {/* Strengths, Weaknesses & Goals Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <SurfaceCard className="space-y-3">
          <h3 className="text-sm font-bold flex items-center gap-1.5 text-[var(--ink)]">
            <AlertTriangle className="h-4 w-4 text-[var(--warning)]" /> Actionable Insights
          </h3>
          {data.insights.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)] py-3 leading-relaxed">
              Keep logging tasks, habits, and quizzes (at least 3 attempts per topic) to unlock personalized insights.
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.insights.map((ins, i) => (
                <div
                  key={i}
                  className="rounded-xl bg-[var(--card-inset)] border border-[var(--line)] p-3 flex items-center justify-between gap-3"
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
          )}
        </SurfaceCard>

        <SurfaceCard className="space-y-3">
          <h3 className="text-sm font-bold flex items-center gap-1.5 text-[var(--ink)]">
            <Target className="h-4 w-4 text-[var(--success)]" /> Goals & Mock History
          </h3>
          <div className="rounded-xl bg-[var(--card-inset)] border border-[var(--line)] p-3.5 flex items-center justify-between gap-3">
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
                <div key={m.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[var(--ink)] flex items-center gap-1.5 min-w-0">
                    <Award className="h-3.5 w-3.5 text-[var(--warning)] shrink-0" />
                    <span className="truncate">
                      {quizModeLabel(m.mode)} <span className="text-[var(--ink-subtle)]">({m.date})</span>
                    </span>
                  </span>
                  <span className="font-bold tabular-nums shrink-0">
                    {m.score}/{m.max_score} ({m.percentage}%)
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--ink-muted)]">No completed mock tests yet.</p>
          )}
        </SurfaceCard>
      </div>
    </div>
  );
}
