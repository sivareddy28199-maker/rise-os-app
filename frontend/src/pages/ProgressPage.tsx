import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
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
import type { AnalyticsPayload } from "@/types/api";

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
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-[var(--ink)]">Performance Analytics</h2>
          <p className="text-xs text-[var(--ink-muted)]">
            Computed exclusively from your real records ({data.start_date} to {data.end_date}).
          </p>
        </div>
        <SegmentedTabs
          value={range}
          onChange={setRange}
          items={[
            { value: "daily", label: "7 Days" },
            { value: "weekly", label: "14 Days" },
            { value: "monthly", label: "30 Days" },
          ]}
        />
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <SurfaceCard className="p-4">
          <div className="text-xs font-medium text-[var(--ink-muted)]">Avg Productivity Score</div>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-[var(--accent)]">
            {kpis.avg_score} <span className="text-xs font-semibold text-[var(--ink-muted)]">/ 100</span>
          </div>
        </SurfaceCard>
        <SurfaceCard className="p-4">
          <div className="text-xs font-medium text-[var(--ink-muted)]">Task Completion</div>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums">{kpis.task_completion_rate}%</div>
          <div className="text-[11px] text-[var(--ink-muted)]">{kpis.tasks_completed}/{kpis.tasks_total} done</div>
        </SurfaceCard>
        <SurfaceCard className="p-4">
          <div className="text-xs font-medium text-[var(--ink-muted)]">Habit Consistency</div>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums">{kpis.habit_consistency_rate}%</div>
        </SurfaceCard>
        <SurfaceCard className="p-4">
          <div className="text-xs font-medium text-[var(--ink-muted)]">Study Hours</div>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums">{kpis.study_hours}h</div>
        </SurfaceCard>
        <SurfaceCard className="p-4">
          <div className="text-xs font-medium text-[var(--ink-muted)]">Quiz Accuracy</div>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums">{kpis.quiz_accuracy}%</div>
          <div className="text-[11px] text-[var(--ink-muted)]">{kpis.quiz_attempts_count} Q answered</div>
        </SurfaceCard>
        <SurfaceCard className="p-4">
          <div className="text-xs font-medium text-[var(--ink-muted)] flex items-center gap-1">
            <Flame className="h-3.5 w-3.5 text-[var(--warning)]" /> Active Streak
          </div>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums">{kpis.current_streak}d</div>
          <div className="text-[11px] text-[var(--ink-muted)]">Best: {kpis.longest_streak}d</div>
        </SurfaceCard>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SurfaceCard className="space-y-3">
          <h3 className="text-sm font-bold flex items-center gap-1.5">
            <TrendingUp className="h-4 w-4 text-[var(--accent)]" /> Productivity Score Trend
          </h3>
          {!hasScore ? (
            <p className="text-xs text-[var(--ink-muted)] py-16 text-center">
              No productivity data yet in this window. Complete a task, habit, study block, or quiz to populate this chart.
            </p>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--ink-muted)" }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "var(--ink-muted)" }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="score" stroke="#007aff" strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </SurfaceCard>

        <SurfaceCard className="space-y-3">
          <h3 className="text-sm font-bold">Daily Study Minutes</h3>
          {!hasStudy ? (
            <p className="text-xs text-[var(--ink-muted)] py-16 text-center">
              No completed study timer sessions in this window yet.
            </p>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--ink-muted)" }} />
                  <YAxis tick={{ fontSize: 11, fill: "var(--ink-muted)" }} />
                  <Tooltip />
                  <Bar dataKey="study_minutes" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SurfaceCard>
      </div>

      {/* 28-day Habit Consistency Heatmap + Subject Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SurfaceCard className="space-y-3">
          <h3 className="text-sm font-bold">28-Day Habit Heatmap</h3>
          <div className="grid grid-cols-7 gap-1.5">
            {data.habit_heatmap.map((cell) => (
              <div
                key={cell.date}
                title={`${cell.date}: ${cell.completed}/${cell.total} habits`}
                className="h-9 rounded-lg flex items-center justify-center text-[10px] font-semibold tabular-nums border border-[var(--line)]"
                style={{
                  backgroundColor:
                    cell.ratio > 0 ? `rgba(16, 185, 129, ${Math.max(0.2, cell.ratio)})` : "var(--bg-canvas)",
                  color: cell.ratio > 0.6 ? "#ffffff" : "var(--ink-muted)",
                }}
              >
                {Number(cell.date.slice(8))}
              </div>
            ))}
          </div>
        </SurfaceCard>

        <SurfaceCard className="space-y-3">
          <h3 className="text-sm font-bold">Subject-Wise Performance</h3>
          <div className="space-y-3">
            {data.subject_breakdown.map((s) => (
              <div key={s.subject_id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--ink)]">{s.name}</span>
                  <span className="text-[var(--ink-muted)] tabular-nums">
                    {s.attempts > 0 ? `${s.accuracy}% (${s.attempts} Q)` : "No quiz data"} • {s.study_hours}h
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--line)] overflow-hidden">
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
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SurfaceCard className="space-y-3">
          <h3 className="text-sm font-bold flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 text-[var(--warning)]" /> Actionable Insights
          </h3>
          {data.insights.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)] py-4">
              Keep logging tasks, habits, and quizzes (at least 3 attempts per topic) to unlock personalized insights.
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.insights.map((ins, i) => (
                <div key={i} className="rounded-xl border border-[var(--line)] p-3 flex items-center justify-between gap-3">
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
          <h3 className="text-sm font-bold flex items-center gap-1.5">
            <Target className="h-4 w-4 text-[var(--success)]" /> Goals & Mock History
          </h3>
          <div className="rounded-xl bg-[var(--bg-canvas)] p-3.5 flex items-center justify-between">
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
                <div key={m.id} className="py-2 flex items-center justify-between text-xs">
                  <span className="font-medium flex items-center gap-1.5">
                    <Award className="h-3.5 w-3.5 text-[var(--warning)]" />
                    {m.mode} ({m.date})
                  </span>
                  <span className="font-bold tabular-nums">{m.score}/{m.max_score} ({m.percentage}%)</span>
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
