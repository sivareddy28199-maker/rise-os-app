import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Flame,
  Plus,
  Target,
} from "lucide-react";
import { toast } from "sonner";
import { AnimatePresence, Reorder } from "motion/react";
import {
  ReorderableGoalItem,
  ReorderableHabitItem,
  ReorderableTaskItem,
  usePersistedOrder,
} from "@/components/routines/ReorderableItems";
import {
  GoalDialog,
  HabitDialog,
  TaskDialog,
} from "@/components/routines/RoutineDialogs";
import { ChecklistArt } from "@/components/ui/BrandArt";
import { AnimatedCheckmark, NumberOdometer, TextDecode } from "@/components/ui/motion";
import {
  Button,
  ProgressRing,
  SurfaceCard,
} from "@/components/ui/primitives";
import {
  CardGridSkeleton,
  ErrorState,
  InlineError,
  RoutinesListSkeleton,
} from "@/components/ui/states";
import { api, ApiError } from "@/lib/api";
import { useOnlineStatus } from "@/lib/pwa";
import { cn } from "@/lib/utils";
import type { Goal, Habit, Task } from "@/types/api";

type RoutinesTab = "tasks" | "habits" | "goals";

const VALID_TABS: RoutinesTab[] = ["tasks", "habits", "goals"];

function getIsoWeekNumber(date: Date): number {
  const tmp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  return Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function CompactEmptyRow({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  disabled,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
  disabled?: boolean;
}) {
  return (
    <SurfaceCard className="px-4 py-6 min-h-[104px] rounded-[20px] flex items-center justify-between gap-3.5 text-left">
      <div className="flex items-center gap-3.5 min-w-0">
        <div className="h-10 w-10 rounded-[14px] bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center shrink-0">
          {icon}
        </div>
        <div className="min-w-0 space-y-0.5">
          <div className="text-[14.5px] font-semibold text-[var(--ink)] leading-snug truncate">
            {title}
          </div>
          <div className="text-[12.5px] text-[var(--ink-muted)] leading-snug">
            {description}
          </div>
        </div>
      </div>
      <Button
        size="sm"
        onClick={onAction}
        disabled={disabled}
        className="shrink-0 h-9 px-3.5"
      >
        <Plus className="h-3.5 w-3.5" strokeWidth={2.4} />
        {actionLabel}
      </Button>
    </SurfaceCard>
  );
}

export function RoutinesPage() {
  const online = useOnlineStatus();
  const [params, setParams] = useSearchParams();
  const rawTab = params.get("tab") as RoutinesTab | null;
  const [tab, setTab] = useState<RoutinesTab>(
    rawTab && VALID_TABS.includes(rawTab) ? rawTab : "tasks"
  );
  const qc = useQueryClient();

  useEffect(() => {
    const t = params.get("tab") as RoutinesTab | null;
    if (t && VALID_TABS.includes(t)) {
      setTab(t);
    } else if (t && !VALID_TABS.includes(t)) {
      setTab("tasks");
      setParams({ tab: "tasks" }, { replace: true });
    }
  }, [params, setParams]);

  // Filters & dialogs
  const [taskBucket, setTaskBucket] = useState("all");
  const [taskOpen, setTaskOpen] = useState(false);
  const [editTask, setEditTask] = useState<Task | null>(null);

  const [habitOpen, setHabitOpen] = useState(false);
  const [editHabit, setEditHabit] = useState<Habit | null>(null);

  const [goalOpen, setGoalOpen] = useState(false);
  const [editGoal, setEditGoal] = useState<Goal | null>(null);
  const [goalHorizon, setGoalHorizon] = useState<"all" | "short_term" | "long_term">("all");

  // Open new modal when navigated with ?new=1
  useEffect(() => {
    if (params.get("new") === "1") {
      if (tab === "habits") { setEditHabit(null); setHabitOpen(true); }
      else if (tab === "goals") { setEditGoal(null); setGoalOpen(true); }
      else { setEditTask(null); setTaskOpen(true); }
      params.delete("new");
      setParams(params, { replace: true });
    }
  }, [params, setParams, tab]);

  const switchTab = (next: RoutinesTab) => {
    setTab(next);
    setParams({ tab: next }, { replace: true });
  };

  // Queries (track unfiltered Tasks & Goals so empty states only show when truly 0 items exist)
  const allTasksQ = useQuery({
    queryKey: ["tasks", "all"],
    queryFn: () => api.get<{ today: string; tasks: Task[] }>("/api/tasks?bucket=all"),
  });
  const tasksQ = useQuery({
    queryKey: ["tasks", taskBucket],
    queryFn: () => api.get<{ today: string; tasks: Task[] }>(`/api/tasks?bucket=${taskBucket}`),
    enabled: taskBucket !== "all",
  });
  const habitsQ = useQuery({
    queryKey: ["habits"],
    queryFn: () => api.get<{ today: string; habits: Habit[] }>("/api/habits?days=28"),
  });
  const allGoalsQ = useQuery({
    queryKey: ["goals", "all"],
    queryFn: () => api.get<{ goals: Goal[] }>("/api/goals"),
  });
  const goalsQ = useQuery({
    queryKey: ["goals", goalHorizon],
    queryFn: () => api.get<{ goals: Goal[] }>(`/api/goals?horizon=${goalHorizon}`),
    enabled: goalHorizon !== "all",
  });

  const activeTasksQ = taskBucket === "all" ? allTasksQ : tasksQ;
  const activeGoalsQ = goalHorizon === "all" ? allGoalsQ : goalsQ;

  const today = allTasksQ.data?.today || habitsQ.data?.today || toIsoDate(new Date());
  const [selectedDate, setSelectedDate] = useState<string>(today);

  useEffect(() => {
    if (allTasksQ.data?.today && !selectedDate) {
      setSelectedDate(allTasksQ.data.today);
    }
  }, [allTasksQ.data?.today, selectedDate]);

  const weekStrip = useMemo(() => {
    const base = parseIsoDate(today);
    const dow = (base.getDay() + 6) % 7; // Mon=0..Sun=6
    const monday = new Date(base);
    monday.setDate(base.getDate() - dow);
    const letters = ["M", "T", "W", "T", "F", "S", "S"];
    const days = letters.map((letter, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      return {
        iso: toIsoDate(d),
        letter,
        dayNum: d.getDate(),
        isToday: toIsoDate(d) === today,
      };
    });
    const monthLabel = base.toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    });
    return { days, monthLabel, weekNum: getIsoWeekNumber(base) };
  }, [today]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["tasks"] });
    qc.invalidateQueries({ queryKey: ["habits"] });
    qc.invalidateQueries({ queryKey: ["goals"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["analytics"] });
  };

  const onErr = (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Action failed.");

  // Mutations
  const saveTask = useMutation({
    mutationFn: (d: Record<string, unknown>) =>
      editTask ? api.patch(`/api/tasks/${editTask.id}`, d) : api.post("/api/tasks", d),
    onSuccess: () => {
      toast.success(editTask ? "Task updated." : "Task created.");
      if (editTask) setTaskOpen(false);
      refresh();
    },
    onError: onErr,
  });
  const delTask = useMutation({
    mutationFn: (id: string) => api.delete(`/api/tasks/${id}`),
    onSuccess: () => { toast.success("Task deleted."); refresh(); },
    onError: onErr,
  });
  const toggleTask = useMutation({
    mutationFn: (t: Task) =>
      api.patch(`/api/tasks/${t.id}`, { status: t.status === "completed" ? "pending" : "completed" }),
    onSuccess: refresh,
    onError: onErr,
  });

  const saveHabit = useMutation({
    mutationFn: (d: Record<string, unknown>) =>
      editHabit ? api.patch(`/api/habits/${editHabit.id}`, d) : api.post("/api/habits", d),
    onSuccess: () => {
      toast.success(editHabit ? "Habit updated." : "Habit created.");
      if (editHabit) setHabitOpen(false);
      refresh();
    },
    onError: onErr,
  });
  const delHabit = useMutation({
    mutationFn: (id: string) => api.delete(`/api/habits/${id}`),
    onSuccess: () => { toast.success("Habit deleted."); refresh(); },
    onError: onErr,
  });
  const toggleHabit = useMutation({
    mutationFn: ({ id, log_date }: { id: string; log_date?: string }) =>
      api.post(`/api/habits/${id}/toggle`, { log_date }),
    onSuccess: refresh,
    onError: onErr,
  });

  const saveGoal = useMutation({
    mutationFn: (d: Record<string, unknown>) =>
      editGoal ? api.patch(`/api/goals/${editGoal.id}`, d) : api.post("/api/goals", d),
    onSuccess: () => {
      toast.success(editGoal ? "Goal updated." : "Goal created.");
      if (editGoal) setGoalOpen(false);
      refresh();
    },
    onError: onErr,
  });
  const delGoal = useMutation({
    mutationFn: (id: string) => api.delete(`/api/goals/${id}`),
    onSuccess: () => { toast.success("Goal deleted."); refresh(); },
    onError: onErr,
  });
  const toggleMilestone = useMutation({
    mutationFn: ({ g, mid }: { g: Goal; mid: string }) => {
      const next = g.milestones.map((m) => (m.id === mid ? { ...m, done: !m.done } : m));
      return api.patch(`/api/goals/${g.id}`, { milestones: next });
    },
    onSuccess: refresh,
    onError: onErr,
  });

  const allUserTasks = allTasksQ.data?.tasks || [];
  const filteredTasks = activeTasksQ.data?.tasks || [];
  const allHabits = habitsQ.data?.habits || [];
  const allUserGoals = allGoalsQ.data?.goals || [];
  const filteredGoals = activeGoalsQ.data?.goals || [];

  const hasAnyTasks = allUserTasks.length > 0;
  const hasAnyHabits = allHabits.length > 0;
  const hasAnyGoals = allUserGoals.length > 0;

  const [orderedTasks, setOrderedTasks] = usePersistedOrder("rise_order_tasks", filteredTasks);
  const [orderedHabits, setOrderedHabits] = usePersistedOrder("rise_order_habits", allHabits);
  const [orderedGoals, setOrderedGoals] = usePersistedOrder("rise_order_goals", filteredGoals);

  const todayTasks = allUserTasks.filter((t) => t.scheduled_date === today || t.is_overdue);
  const selectedDayItemCount =
    selectedDate === today
      ? todayTasks.length
      : allUserTasks.filter((t) => t.scheduled_date === selectedDate).length;

  const progressList = todayTasks.length > 0 ? todayTasks : allUserTasks;
  const completedCount = progressList.filter((t) => t.status === "completed").length;
  const totalCount = progressList.length;
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const primaryHabit = allHabits[0];
  const weekDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const last7 = primaryHabit?.history?.slice(-7) || [];

  return (
    <div className="space-y-4">
      {/* Screen Title */}
      <section aria-label="Routines header" className="rise-enter text-left space-y-0.5">
        <h1 className="font-display text-[30px] sm:text-[32px] font-bold tracking-[-0.025em] leading-[1.15] text-[var(--ink)] truncate">
          <TextDecode text="Routines" durationMs={380} />
        </h1>
        <p className="text-[13.5px] font-normal text-[var(--ink-muted)] truncate">
          Tasks, habits &amp; goals
        </p>
      </section>

      {/* Standalone Weekly Calendar Card */}
      <section
        aria-label="Weekly calendar"
        className="rise-enter rise-enter-1 surface-card rounded-[24px] p-3.5 sm:p-4 flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="text-[15px] font-semibold text-[var(--ink)] truncate">
            {weekStrip.monthLabel}
          </span>
          <span className="text-[12px] font-medium text-[var(--ink-muted)] tabular-nums shrink-0">
            Week {weekStrip.weekNum} • {selectedDayItemCount}{" "}
            {selectedDayItemCount === 1 ? "item" : "items"}
            {selectedDate === today ? " today" : ""}
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {weekStrip.days.map((d) => {
            const active = selectedDate === d.iso;
            const hasTasks = allUserTasks.some((t) => t.scheduled_date === d.iso);
            const hasHigh = allUserTasks.some(
              (t) => t.scheduled_date === d.iso && t.priority === "high"
            );
            return (
              <button
                key={d.iso}
                type="button"
                onClick={() => setSelectedDate(d.iso)}
                className={cn(
                  "pressable flex flex-col items-center justify-center gap-1 py-2.5 rounded-[14px] transition cursor-pointer",
                  active
                    ? "bg-[var(--primary)] text-[var(--on-primary)] shadow-[var(--card-shadow)]"
                    : "text-[var(--ink-muted)] hover:bg-[var(--card-hover)]"
                )}
              >
                <span className="text-[11px] font-semibold opacity-80">{d.letter}</span>
                <span className="text-[15px] font-bold tabular-nums leading-none">
                  {d.dayNum}
                </span>
                <span
                  className={cn(
                    "w-1.5 h-1.5 rounded-full transition-opacity",
                    active
                      ? "bg-[#242424] opacity-100"
                      : hasHigh
                      ? "bg-[#ffb547] opacity-100"
                      : hasTasks || d.isToday
                      ? "bg-[#635f58]/80 opacity-100"
                      : "opacity-0"
                  )}
                />
              </button>
            );
          })}
        </div>
      </section>

      {/* Navigation Tabs + Right-Aligned Filter Dropdown on Same Horizontal Row */}
      <section
        aria-label="Filter routines"
        className="rise-enter rise-enter-2 flex items-center justify-between gap-2 min-w-0"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {(
            [
              ["tasks", "Tasks"],
              ["habits", "Habits"],
              ["goals", "Goals"],
            ] as [RoutinesTab, string][]
          ).map(([val, label]) => {
            const active = tab === val;
            return (
              <button
                key={val}
                type="button"
                onClick={() => switchTab(val)}
                className={cn(
                  "pressable shrink-0 inline-flex items-center justify-center h-9 px-3 sm:px-4 rounded-full text-[12.5px] sm:text-[13px] font-semibold cursor-pointer transition",
                  active
                    ? "bg-[var(--primary)] text-[var(--on-primary)] shadow-[var(--card-shadow)]"
                    : "glass-pill text-[var(--ink-muted)] hover:text-[var(--ink)]"
                )}
              >
                {label}
              </button>
            );
          })}
        </div>

        {tab === "tasks" && (
          <select
            value={taskBucket}
            onChange={(e) => setTaskBucket(e.target.value)}
            aria-label="Filter tasks"
            className="rise-select shrink-0 w-[124px] sm:w-[152px] h-9 rounded-full border border-[var(--line-strong)] bg-[var(--card)] backdrop-blur-md pl-3 sm:pl-3.5 pr-7 text-[12px] sm:text-[13px] font-medium text-[var(--ink)] cursor-pointer"
          >
            <option value="all">All Tasks</option>
            <option value="today">Today</option>
            <option value="overdue">Overdue</option>
            <option value="upcoming">Upcoming</option>
            <option value="completed">Completed</option>
          </select>
        )}

        {tab === "goals" && (
          <select
            value={goalHorizon}
            onChange={(e) =>
              setGoalHorizon(e.target.value as "all" | "short_term" | "long_term")
            }
            aria-label="Filter goals"
            className="rise-select shrink-0 w-[124px] sm:w-[152px] h-9 rounded-full border border-[var(--line-strong)] bg-[var(--card)] backdrop-blur-md pl-3 sm:pl-3.5 pr-7 text-[12px] sm:text-[13px] font-medium text-[var(--ink)] cursor-pointer"
          >
            <option value="all">All Goals</option>
            <option value="short_term">Short-term</option>
            <option value="long_term">Long-term</option>
          </select>
        )}

        {tab === "habits" && hasAnyHabits && (
          <Button
            size="sm"
            onClick={() => { setEditHabit(null); setHabitOpen(true); }}
            disabled={!online}
            className="shrink-0 h-9 px-3.5"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2.4} />
            Add Habit
          </Button>
        )}
      </section>

      {/* TASKS */}
      {tab === "tasks" && (
        <div className="space-y-3.5 rise-enter rise-enter-3">
          {/* Charcoal Structural Progress Banner */}
          <div className="hero-solid-blue rounded-[24px] p-5 text-[#f5f1e8] flex items-center justify-between gap-4 text-left">
            <div className="space-y-2.5 min-w-0">
              <div className="text-[12.5px] font-semibold text-[#f5f1e8]/80 uppercase tracking-[0.06em] truncate">
                Task Progress
              </div>
              <div className="flex items-center gap-4">
                <ProgressRing
                  value={progressPct}
                  size={74}
                  stroke={6}
                  color="#ffb547"
                  trackColor="rgba(245,241,232,0.18)"
                >
                  <span className="font-mono text-[16px] font-semibold tabular-nums text-[#f5f1e8] leading-none">
                    <NumberOdometer value={progressPct} suffix="%" duration={0.55} />
                  </span>
                </ProgressRing>
                <div className="space-y-0.5 min-w-0">
                  <div className="font-display text-[17px] font-bold tabular-nums">
                    <NumberOdometer value={completedCount} duration={0.45} /> of {totalCount} done
                  </div>
                  <div className="text-xs font-medium text-[#f5f1e8]/75">
                    {progressPct >= 75 ? "Strong momentum" : totalCount === 0 ? "Plan your day" : "Keep going"}
                  </div>
                </div>
              </div>
            </div>
            <ChecklistArt className="w-16 h-16 shrink-0 opacity-95" />
          </div>

          {activeTasksQ.error && activeTasksQ.data && (
            <InlineError
              offline={!online}
              message={online ? "Couldn't refresh tasks — showing saved list." : "Offline — showing saved tasks."}
              onRetry={() => activeTasksQ.refetch()}
              retrying={activeTasksQ.isFetching}
            />
          )}

          {activeTasksQ.isLoading || allTasksQ.isLoading ? (
            <RoutinesListSkeleton rows={3} />
          ) : activeTasksQ.error && !activeTasksQ.data ? (
            <ErrorState
              offline={!online}
              title="Unable to load tasks"
              description={activeTasksQ.error instanceof ApiError ? activeTasksQ.error.detail : "Check your connection and retry."}
              onRetry={() => activeTasksQ.refetch()}
              retrying={activeTasksQ.isFetching}
            />
          ) : !hasAnyTasks ? (
            <CompactEmptyRow
              icon={<CheckCircle2 className="h-5 w-5" strokeWidth={2} />}
              title="No tasks"
              description="Add your first task."
              actionLabel="Add Task"
              onAction={() => { setEditTask(null); setTaskOpen(true); }}
              disabled={!online}
            />
          ) : !orderedTasks.length ? (
            <SurfaceCard className="px-4 py-4 rounded-[18px] flex items-center justify-between gap-3 text-left">
              <p className="text-[13px] text-[var(--ink-muted)]">
                No {taskBucket === "all" ? "" : `${taskBucket} `}tasks right now.
              </p>
              <Button
                size="sm"
                onClick={() => { setEditTask(null); setTaskOpen(true); }}
                disabled={!online}
                className="shrink-0 h-8 px-3"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.4} />
                Add Task
              </Button>
            </SurfaceCard>
          ) : (
            <SurfaceCard className="p-2 space-y-1">
              <div className="flex items-center justify-between gap-2 px-2 pt-1 pb-2 border-b border-[var(--line)]">
                <span className="text-[11.5px] font-medium text-[var(--ink-subtle)] text-left truncate">
                  Swipe right to complete · left for edit/delete
                </span>
                <Button
                  size="sm"
                  onClick={() => { setEditTask(null); setTaskOpen(true); }}
                  disabled={!online}
                  className="shrink-0 h-8 px-3"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2.4} />
                  Add Task
                </Button>
              </div>
              <Reorder.Group
                axis="y"
                values={orderedTasks}
                onReorder={setOrderedTasks}
                className="divide-y divide-[var(--line)] m-0 p-0"
              >
                <AnimatePresence initial={false}>
                  {orderedTasks.map((t) => (
                    <ReorderableTaskItem
                      key={t.id}
                      task={t}
                      online={online}
                      busy={
                        (toggleTask.isPending && toggleTask.variables?.id === t.id) ||
                        (delTask.isPending && delTask.variables === t.id)
                      }
                      deleting={delTask.isPending && delTask.variables === t.id}
                      onToggle={() => toggleTask.mutate(t)}
                      onEdit={() => { setEditTask(t); setTaskOpen(true); }}
                      onDelete={() => delTask.mutate(t.id)}
                    />
                  ))}
                </AnimatePresence>
              </Reorder.Group>
            </SurfaceCard>
          )}

          {/* Habit Tracker Weekly Preview Card */}
          {primaryHabit && (
            <SurfaceCard className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-semibold text-[var(--ink)] truncate">Habit Tracker</h3>
                <button
                  type="button"
                  onClick={() => switchTab("habits")}
                  className="pressable text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer shrink-0"
                >
                  View all ›
                </button>
              </div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
                <Flame className="h-[18px] w-[18px] text-[#e07a16] fill-[#ffb547] shrink-0" strokeWidth={2} />
                <span className="font-mono tabular-nums shrink-0">
                  <NumberOdometer value={primaryHabit.current_streak} suffix="d" duration={0.45} />
                </span>
                <span className="text-xs font-normal text-[var(--ink-muted)] break-words">• {primaryHabit.name}</span>
              </div>
              <div className="grid grid-cols-7 gap-2 pt-1">
                {weekDays.map((day, idx) => {
                  const cell = last7[idx];
                  const done = cell?.completed ?? false;
                  return (
                    <button
                      key={day}
                      type="button"
                      disabled={!cell}
                      onClick={() => cell && toggleHabit.mutate({ id: primaryHabit.id, log_date: cell.date })}
                      className="pressable flex flex-col items-center gap-1.5 cursor-pointer disabled:cursor-default"
                    >
                      <AnimatedCheckmark checked={done} size={32} />
                      <span className="text-[10.5px] font-medium text-[var(--ink-muted)]">{day}</span>
                    </button>
                  );
                })}
              </div>
            </SurfaceCard>
          )}
        </div>
      )}

      {/* HABITS */}
      {tab === "habits" && (
        <div className="space-y-3 rise-enter rise-enter-3">
          {habitsQ.error && habitsQ.data && (
            <InlineError
              offline={!online}
              message={online ? "Couldn't refresh habits — showing saved list." : "Offline — showing saved habits."}
              onRetry={() => habitsQ.refetch()}
              retrying={habitsQ.isFetching}
            />
          )}
          {habitsQ.isLoading ? (
            <RoutinesListSkeleton rows={3} />
          ) : habitsQ.error && !habitsQ.data ? (
            <ErrorState
              offline={!online}
              title="Unable to load habits"
              description={habitsQ.error instanceof ApiError ? habitsQ.error.detail : "Check your connection and retry."}
              onRetry={() => habitsQ.refetch()}
              retrying={habitsQ.isFetching}
            />
          ) : !hasAnyHabits ? (
            <CompactEmptyRow
              icon={<Flame className="h-5 w-5" strokeWidth={2} />}
              title="No habits"
              description="Build daily or weekly habits."
              actionLabel="Add Habit"
              onAction={() => { setEditHabit(null); setHabitOpen(true); }}
              disabled={!online}
            />
          ) : (
            <Reorder.Group
              axis="y"
              values={orderedHabits}
              onReorder={setOrderedHabits}
              className="space-y-3 m-0 p-0"
            >
              <AnimatePresence initial={false}>
                {orderedHabits.map((h) => {
                  const habitBusy =
                    (toggleHabit.isPending && toggleHabit.variables?.id === h.id) ||
                    (delHabit.isPending && delHabit.variables === h.id);
                  return (
                    <ReorderableHabitItem
                      key={h.id}
                      habit={h}
                      online={online}
                      busy={habitBusy}
                      deleting={delHabit.isPending && delHabit.variables === h.id}
                      onToggleToday={() => toggleHabit.mutate({ id: h.id })}
                      onToggleDate={(date) => toggleHabit.mutate({ id: h.id, log_date: date })}
                      onEdit={() => { setEditHabit(h); setHabitOpen(true); }}
                      onDelete={() => delHabit.mutate(h.id)}
                    />
                  );
                })}
              </AnimatePresence>
            </Reorder.Group>
          )}
        </div>
      )}

      {/* GOALS */}
      {tab === "goals" && (
        <div className="space-y-3 rise-enter rise-enter-3">
          {hasAnyGoals && (
            <div className="flex items-center justify-between gap-2 px-0.5">
              <span className="text-[12.5px] font-medium text-[var(--ink-muted)] truncate">
                Track milestones &amp; progress
              </span>
              <Button
                size="sm"
                onClick={() => { setEditGoal(null); setGoalOpen(true); }}
                disabled={!online}
                className="shrink-0 h-8 px-3"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.4} />
                Add Goal
              </Button>
            </div>
          )}

          {activeGoalsQ.error && activeGoalsQ.data && (
            <InlineError
              offline={!online}
              message={online ? "Couldn't refresh goals — showing saved list." : "Offline — showing saved goals."}
              onRetry={() => activeGoalsQ.refetch()}
              retrying={activeGoalsQ.isFetching}
            />
          )}
          {activeGoalsQ.isLoading || allGoalsQ.isLoading ? (
            <CardGridSkeleton cards={2} />
          ) : activeGoalsQ.error && !activeGoalsQ.data ? (
            <ErrorState
              offline={!online}
              title="Unable to load goals"
              description={activeGoalsQ.error instanceof ApiError ? activeGoalsQ.error.detail : "Check your connection and retry."}
              onRetry={() => activeGoalsQ.refetch()}
              retrying={activeGoalsQ.isFetching}
            />
          ) : !hasAnyGoals ? (
            <CompactEmptyRow
              icon={<Target className="h-5 w-5" strokeWidth={2} />}
              title="No goals"
              description="Set goals. Track milestones. Make progress."
              actionLabel="Add Goal"
              onAction={() => { setEditGoal(null); setGoalOpen(true); }}
              disabled={!online}
            />
          ) : !orderedGoals.length ? (
            <SurfaceCard className="px-4 py-4 rounded-[18px] text-left">
              <p className="text-[13px] text-[var(--ink-muted)]">
                No {goalHorizon === "short_term" ? "short-term" : "long-term"} goals yet.
              </p>
            </SurfaceCard>
          ) : (
            <Reorder.Group
              axis="y"
              values={orderedGoals}
              onReorder={setOrderedGoals}
              className="grid grid-cols-1 md:grid-cols-2 gap-3 m-0 p-0"
            >
              <AnimatePresence initial={false}>
                {orderedGoals.map((g, idx) => (
                  <ReorderableGoalItem
                    key={g.id}
                    goal={g}
                    index={idx}
                    online={online}
                    deleting={delGoal.isPending && delGoal.variables === g.id}
                    milestoneBusy={toggleMilestone.isPending && toggleMilestone.variables?.g.id === g.id}
                    onToggleMilestone={(mid) => toggleMilestone.mutate({ g, mid })}
                    onEdit={() => { setEditGoal(g); setGoalOpen(true); }}
                    onDelete={() => delGoal.mutate(g.id)}
                  />
                ))}
              </AnimatePresence>
            </Reorder.Group>
          )}
        </div>
      )}

      {/* Dialogs */}
      <TaskDialog open={taskOpen} onClose={() => setTaskOpen(false)} initial={editTask} today={today} onSave={(d) => saveTask.mutateAsync(d)} saving={saveTask.isPending} />
      <HabitDialog open={habitOpen} onClose={() => setHabitOpen(false)} initial={editHabit} onSave={(d) => saveHabit.mutateAsync(d)} saving={saveHabit.isPending} />
      <GoalDialog open={goalOpen} onClose={() => setGoalOpen(false)} initial={editGoal} onSave={(d) => saveGoal.mutateAsync(d)} saving={saveGoal.isPending} />
    </div>
  );
}
