import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarPlus,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  Pencil,
  Plus,
  Repeat,
  Search,
  Target,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { CalendarScheduleView } from "@/components/routines/CalendarScheduleView";
import {
  GoalDialog,
  HabitDialog,
  RoutineDialog,
  TaskDialog,
} from "@/components/routines/RoutineDialogs";
import { ChecklistArt } from "@/components/ui/BrandArt";
import {
  Badge,
  Button,
  EmptyState,
  Input,
  ProgressRing,
  SegmentedTabs,
  SurfaceCard,
} from "@/components/ui/primitives";
import {
  CardGridSkeleton,
  ErrorState,
  InlineError,
  RoutinesListSkeleton,
} from "@/components/ui/states";
import { api, ApiError } from "@/lib/api";
import { formatShortDate } from "@/lib/format";
import { useOnlineStatus } from "@/lib/pwa";
import { cn } from "@/lib/utils";
import type { Goal, Habit, Routine, Task } from "@/types/api";

type RoutinesTab = "tasks" | "routines" | "habits" | "goals" | "calendar";

export function RoutinesPage() {
  const online = useOnlineStatus();
  const [params, setParams] = useSearchParams();
  const initialTab = (params.get("tab") as RoutinesTab) || "tasks";
  const [tab, setTab] = useState<RoutinesTab>(
    ["tasks", "routines", "habits", "goals", "calendar"].includes(initialTab) ? initialTab : "tasks"
  );
  const qc = useQueryClient();

  useEffect(() => {
    const t = params.get("tab") as RoutinesTab | null;
    if (t && ["tasks", "routines", "habits", "goals", "calendar"].includes(t)) {
      setTab(t);
    }
  }, [params]);

  // Task filters & dialogs
  const [taskBucket, setTaskBucket] = useState("all");
  const [taskSearch, setTaskSearch] = useState("");
  const [taskOpen, setTaskOpen] = useState(false);
  const [editTask, setEditTask] = useState<Task | null>(null);

  const [routineOpen, setRoutineOpen] = useState(false);
  const [editRoutine, setEditRoutine] = useState<Routine | null>(null);

  const [habitOpen, setHabitOpen] = useState(false);
  const [editHabit, setEditHabit] = useState<Habit | null>(null);

  const [goalOpen, setGoalOpen] = useState(false);
  const [editGoal, setEditGoal] = useState<Goal | null>(null);
  const [goalHorizon, setGoalHorizon] = useState<"all" | "short_term" | "long_term">("all");

  // Open new modal when navigated with ?new=1
  useEffect(() => {
    if (params.get("new") === "1") {
      if (tab === "tasks") { setEditTask(null); setTaskOpen(true); }
      if (tab === "habits") { setEditHabit(null); setHabitOpen(true); }
      if (tab === "goals") { setEditGoal(null); setGoalOpen(true); }
      if (tab === "routines") { setEditRoutine(null); setRoutineOpen(true); }
      params.delete("new");
      setParams(params, { replace: true });
    }
  }, [params, setParams, tab]);

  const switchTab = (next: RoutinesTab) => {
    setTab(next);
    setParams({ tab: next }, { replace: true });
  };

  // Queries
  const tasksQ = useQuery({
    queryKey: ["tasks", taskBucket, taskSearch],
    queryFn: () =>
      api.get<{ today: string; tasks: Task[] }>(
        `/api/tasks?bucket=${taskBucket}&q=${encodeURIComponent(taskSearch)}`
      ),
  });
  const routinesQ = useQuery({
    queryKey: ["routines"],
    queryFn: () => api.get<{ date: string; routines: Routine[] }>("/api/routines"),
  });
  const habitsQ = useQuery({
    queryKey: ["habits"],
    queryFn: () => api.get<{ today: string; habits: Habit[] }>("/api/habits?days=28"),
  });
  const goalsQ = useQuery({
    queryKey: ["goals", goalHorizon],
    queryFn: () =>
      api.get<{ goals: Goal[] }>(
        goalHorizon === "all" ? "/api/goals" : `/api/goals?horizon=${goalHorizon}`
      ),
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["tasks"] });
    qc.invalidateQueries({ queryKey: ["routines"] });
    qc.invalidateQueries({ queryKey: ["habits"] });
    qc.invalidateQueries({ queryKey: ["goals"] });
    qc.invalidateQueries({ queryKey: ["calendar"] });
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

  const saveRoutine = useMutation({
    mutationFn: (d: Record<string, unknown>) =>
      editRoutine ? api.patch(`/api/routines/${editRoutine.id}`, d) : api.post("/api/routines", d),
    onSuccess: () => {
      toast.success(editRoutine ? "Routine updated." : "Routine created.");
      if (editRoutine) setRoutineOpen(false);
      refresh();
    },
    onError: onErr,
  });
  const delRoutine = useMutation({
    mutationFn: (id: string) => api.delete(`/api/routines/${id}`),
    onSuccess: () => { toast.success("Routine deleted."); refresh(); },
    onError: onErr,
  });
  const logRoutine = useMutation({
    mutationFn: ({ id, checked }: { id: string; checked: number[] }) =>
      api.post(`/api/routines/${id}/log`, { checked_items: checked }),
    onSuccess: refresh,
    onError: onErr,
  });
  const routineToTask = useMutation({
    mutationFn: (id: string) => api.post(`/api/routines/${id}/to-task`),
    onSuccess: () => { toast.success("Added to today's tasks."); refresh(); },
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

  const today = tasksQ.data?.today || new Date().toISOString().slice(0, 10);
  const allTasks = tasksQ.data?.tasks || [];
  const todayTasks = allTasks.filter((t) => t.scheduled_date === today || t.is_overdue);
  const progressList = taskBucket === "today" ? allTasks : todayTasks.length > 0 ? todayTasks : allTasks;
  const completedCount = progressList.filter((t) => t.status === "completed").length;
  const totalCount = progressList.length;
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const primaryHabit = habitsQ.data?.habits?.[0];
  const weekDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const last7 = primaryHabit?.history?.slice(-7) || [];

  const handleQuickAdd = () => {
    if (tab === "tasks") { setEditTask(null); setTaskOpen(true); }
    else if (tab === "routines") { setEditRoutine(null); setRoutineOpen(true); }
    else if (tab === "habits") { setEditHabit(null); setHabitOpen(true); }
    else if (tab === "goals") { setEditGoal(null); setGoalOpen(true); }
    else { setEditTask(null); setTaskOpen(true); }
  };

  return (
    <div className="space-y-4">
      {/* Header + Solid Primary Add Button */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 text-left">
          <h2 className="text-[24px] sm:text-[26px] font-bold tracking-[-0.025em] leading-tight text-[var(--ink)] truncate">
            Routines
          </h2>
          <p className="text-[13px] font-medium text-[var(--ink-muted)] truncate">Tasks, habits &amp; goals</p>
        </div>
        <button
          type="button"
          onClick={handleQuickAdd}
          aria-label={`Add ${tab === "calendar" ? "task" : tab.replace(/s$/, "")}`}
          className="pressable h-10 w-10 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white flex items-center justify-center shrink-0 cursor-pointer"
        >
          <Plus className="h-5 w-5" strokeWidth={2.2} />
        </button>
      </div>

      <SegmentedTabs
        value={tab}
        onChange={switchTab}
        items={[
          { value: "tasks", label: "Tasks" },
          { value: "routines", label: "Routines" },
          { value: "habits", label: "Habits" },
          { value: "goals", label: "Goals" },
          { value: "calendar", label: "Calendar" },
        ]}
      />

      {/* TASKS */}
      {tab === "tasks" && (
        <div className="space-y-4">
          {/* Solid Progress Banner */}
          <div className="hero-solid-blue rounded-[20px] p-4 text-white flex items-center justify-between gap-4 text-left">
            <div className="space-y-2.5 min-w-0">
              <div className="text-[13px] font-semibold text-white/90 truncate">Progress</div>
              <div className="flex items-center gap-4">
                <ProgressRing
                  value={progressPct}
                  size={74}
                  stroke={6}
                  color="#ffffff"
                  trackColor="rgba(255,255,255,0.28)"
                >
                  <span className="text-[18px] font-bold tabular-nums text-white leading-none">
                    {progressPct}%
                  </span>
                </ProgressRing>
                <div className="space-y-0.5 min-w-0">
                  <div className="text-[15px] font-bold tabular-nums">
                    {completedCount} of {totalCount} done
                  </div>
                  <div className="text-xs font-medium text-white/85">
                    {progressPct >= 75 ? "On track" : totalCount === 0 ? "Plan your day" : "Keep going"}
                  </div>
                </div>
              </div>
            </div>
            <ChecklistArt className="w-16 h-16 shrink-0 opacity-95" />
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="h-[18px] w-[18px] absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-subtle)]" />
              <Input
                className="pl-10 rounded-full"
                placeholder="Search tasks..."
                value={taskSearch}
                onChange={(e) => setTaskSearch(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <select
                value={taskBucket}
                onChange={(e) => setTaskBucket(e.target.value)}
                aria-label="Filter tasks"
                className="rise-select flex-1 sm:flex-none sm:w-40 min-h-[42px] rounded-full border border-[var(--line-strong)] bg-[var(--card-solid)]/90 pl-4 text-sm font-medium text-[var(--ink)] cursor-pointer"
              >
                <option value="all">All Tasks</option>
                <option value="today">Today</option>
                <option value="overdue">Overdue</option>
                <option value="upcoming">Upcoming</option>
                <option value="completed">Completed</option>
              </select>
              <Button onClick={() => { setEditTask(null); setTaskOpen(true); }} className="shrink-0">
                <Plus className="h-[18px] w-[18px]" /> Add Task
              </Button>
            </div>
          </div>

          {tasksQ.error && tasksQ.data && (
            <InlineError
              offline={!online}
              message={online ? "Couldn't refresh tasks — showing saved list." : "Offline — showing saved tasks."}
              onRetry={() => tasksQ.refetch()}
              retrying={tasksQ.isFetching}
            />
          )}

          {tasksQ.isLoading ? (
            <RoutinesListSkeleton rows={4} />
          ) : tasksQ.error && !tasksQ.data ? (
            <ErrorState
              offline={!online}
              title="Unable to load tasks"
              description={tasksQ.error instanceof ApiError ? tasksQ.error.detail : "Check your connection and retry."}
              onRetry={() => tasksQ.refetch()}
              retrying={tasksQ.isFetching}
            />
          ) : !allTasks.length ? (
            <EmptyState
              icon={<CheckCircle2 className="h-5 w-5" strokeWidth={2} />}
              title="No tasks"
              description="Add your first task."
              action={
                <Button onClick={() => { setEditTask(null); setTaskOpen(true); }} disabled={!online}>
                  <Plus className="h-[18px] w-[18px]" strokeWidth={2} /> Add Task
                </Button>
              }
            />
          ) : (
            <SurfaceCard className="p-2">
              <ul className="divide-y divide-[var(--line)]">
                {allTasks.map((t) => {
                  const busy = (toggleTask.isPending && toggleTask.variables?.id === t.id) || (delTask.isPending && delTask.variables === t.id);
                  return (
                  <li key={t.id} className={cn("p-2.5 flex items-start gap-3 hover:bg-[var(--card-hover)] rounded-xl transition", busy && "opacity-60")}>
                    <button
                      type="button"
                      disabled={busy || !online}
                      onClick={() => toggleTask.mutate(t)}
                      aria-label="Toggle task completion"
                      className="pressable mt-0.5 cursor-pointer shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      {t.status === "completed" ? (
                        <span className="h-6 w-6 rounded-full bg-[var(--accent)] text-white flex items-center justify-center">
                          <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
                        </span>
                      ) : (
                        <span className="h-6 w-6 rounded-full border-2 border-[var(--line-strong)] bg-[var(--card-inset)] block" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1 space-y-1 text-left">
                      <div className={cn("text-sm font-semibold text-[var(--ink)] break-words", t.status === "completed" && "line-through text-[var(--ink-muted)]")}>
                        {t.title}
                      </div>
                      {t.description && <p className="text-xs text-[var(--ink-muted)] break-words">{t.description}</p>}
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <Badge tone={t.priority === "high" ? "danger" : t.priority === "medium" ? "warning" : "neutral"}>
                          {t.priority}
                        </Badge>
                        <Badge tone="neutral">{t.category}</Badge>
                        {t.is_overdue && <Badge tone="danger">Overdue</Badge>}
                        <span className="text-[var(--ink-muted)] inline-flex items-center gap-1 ml-0.5">
                          <Clock className="h-3 w-3" strokeWidth={2} /> {formatShortDate(t.scheduled_date)}{t.start_time ? ` ${t.start_time}` : ""}
                        </span>
                        {t.due_date && (
                          <span className="text-[var(--ink-subtle)]">Due {formatShortDate(t.due_date)}</span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <Button size="icon" variant="ghost" disabled={busy || !online} onClick={() => { setEditTask(t); setTaskOpen(true); }} aria-label="Edit task">
                        <Pencil className="h-[18px] w-[18px]" strokeWidth={2} />
                      </Button>
                      <Button size="icon" variant="ghost" loading={delTask.isPending && delTask.variables === t.id} disabled={busy || !online} onClick={() => delTask.mutate(t.id)} aria-label="Delete task">
                        <Trash2 className="h-[18px] w-[18px] text-[var(--danger)]" strokeWidth={2} />
                      </Button>
                    </div>
                  </li>
                  );
                })}
              </ul>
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
                  className="pressable text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer shrink-0"
                >
                  View all ›
                </button>
              </div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
                <Flame className="h-[18px] w-[18px] text-[var(--warning)] shrink-0" strokeWidth={2} />
                <span className="tabular-nums shrink-0">{primaryHabit.current_streak}d</span>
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
                      <span
                        className={cn(
                          "h-7 w-7 rounded-full flex items-center justify-center transition",
                          done
                            ? "bg-[var(--accent)] text-white"
                            : "border-2 border-[var(--line-strong)] bg-[var(--card-inset)]"
                        )}
                      >
                        {done && <Check className="h-3.5 w-3.5" strokeWidth={2.8} />}
                      </span>
                      <span className="text-[10.5px] font-medium text-[var(--ink-muted)]">{day}</span>
                    </button>
                  );
                })}
              </div>
            </SurfaceCard>
          )}
        </div>
      )}

      {/* ROUTINES */}
      {tab === "routines" && (
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <p className="text-xs text-[var(--ink-muted)]">Daily &amp; weekly checklists.</p>
            <Button onClick={() => { setEditRoutine(null); setRoutineOpen(true); }}>
              <Plus className="h-[18px] w-[18px]" strokeWidth={2} /> Routine
            </Button>
          </div>
          {routinesQ.error && routinesQ.data && (
            <InlineError
              offline={!online}
              message={online ? "Couldn't refresh routines — showing saved list." : "Offline — showing saved routines."}
              onRetry={() => routinesQ.refetch()}
              retrying={routinesQ.isFetching}
            />
          )}
          {routinesQ.isLoading ? (
            <CardGridSkeleton cards={2} />
          ) : routinesQ.error && !routinesQ.data ? (
            <ErrorState
              offline={!online}
              title="Unable to load routines"
              description={routinesQ.error instanceof ApiError ? routinesQ.error.detail : "Check your connection and retry."}
              onRetry={() => routinesQ.refetch()}
              retrying={routinesQ.isFetching}
            />
          ) : !routinesQ.data?.routines.length ? (
            <EmptyState
              icon={<Repeat className="h-5 w-5" strokeWidth={2} />}
              title="No routines"
              description="Create a daily or weekly routine."
              action={<Button onClick={() => { setEditRoutine(null); setRoutineOpen(true); }} disabled={!online}><Plus className="h-[18px] w-[18px]" strokeWidth={2} /> Add Routine</Button>}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {routinesQ.data.routines.map((r) => (
                <SurfaceCard key={r.id} className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[var(--ink)] break-words">{r.title}</h3>
                      <div className="flex items-center gap-2 text-[11px] text-[var(--ink-muted)] mt-0.5">
                        <span className="capitalize">{r.frequency}</span>
                        <span>• {r.time_of_day}</span>
                        <span>• {r.duration_minutes}m</span>
                      </div>
                    </div>
                    <Badge tone={r.completed ? "success" : "accent"}>{r.progress_pct}%</Badge>
                  </div>
                  {r.checklist_items.length > 0 && (
                    <ul className="space-y-1.5">
                      {r.checklist_items.map((step, idx) => {
                        const checked = r.checked_items.includes(idx);
                        return (
                          <li key={idx}>
                            <button
                              type="button"
                              disabled={!online || (logRoutine.isPending && logRoutine.variables?.id === r.id)}
                              onClick={() => {
                                const next = checked
                                  ? r.checked_items.filter((i) => i !== idx)
                                  : [...r.checked_items, idx];
                                logRoutine.mutate({ id: r.id, checked: next });
                              }}
                              className="pressable w-full flex items-center gap-2.5 text-left rounded-lg px-2 py-1.5 hover:bg-[var(--card-hover)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                            >
                              {checked ? (
                                <CheckCircle2 className="h-[18px] w-[18px] text-[var(--success)] shrink-0" strokeWidth={2} />
                              ) : (
                                <Circle className="h-[18px] w-[18px] text-[var(--ink-subtle)] shrink-0" strokeWidth={2} />
                              )}
                              <span className={cn("text-xs break-words", checked && "line-through text-[var(--ink-muted)]")}>{step}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  <div className="flex items-center justify-between pt-2 border-t border-[var(--line)]">
                    <Button
                      size="sm"
                      variant="soft"
                      loading={routineToTask.isPending && routineToTask.variables === r.id}
                      disabled={!online}
                      onClick={() => routineToTask.mutate(r.id)}
                    >
                      <CalendarPlus className="h-4 w-4" strokeWidth={2} /> Add to Today
                    </Button>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" disabled={!online} onClick={() => { setEditRoutine(r); setRoutineOpen(true); }} aria-label="Edit routine">
                        <Pencil className="h-[18px] w-[18px]" strokeWidth={2} />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        loading={delRoutine.isPending && delRoutine.variables === r.id}
                        disabled={!online}
                        onClick={() => delRoutine.mutate(r.id)}
                        aria-label="Delete routine"
                      >
                        <Trash2 className="h-[18px] w-[18px] text-[var(--danger)]" strokeWidth={2} />
                      </Button>
                    </div>
                  </div>
                </SurfaceCard>
              ))}
            </div>
          )}
        </div>
      )}

      {/* HABITS */}
      {tab === "habits" && (
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <p className="text-xs text-[var(--ink-muted)]">28-day streaks &amp; history.</p>
            <Button onClick={() => { setEditHabit(null); setHabitOpen(true); }} disabled={!online}>
              <Plus className="h-[18px] w-[18px]" strokeWidth={2} /> Habit
            </Button>
          </div>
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
          ) : !habitsQ.data?.habits.length ? (
            <EmptyState
              icon={<Flame className="h-5 w-5" strokeWidth={2} />}
              title="No habits"
              description="Build daily or weekly habits."
              action={<Button onClick={() => { setEditHabit(null); setHabitOpen(true); }} disabled={!online}><Plus className="h-[18px] w-[18px]" strokeWidth={2} /> Add Habit</Button>}
            />
          ) : (
            <div className="space-y-3">
              {habitsQ.data.habits.map((h) => {
                const habitBusy = (toggleHabit.isPending && toggleHabit.variables?.id === h.id) || (delHabit.isPending && delHabit.variables === h.id);
                return (
                <SurfaceCard key={h.id} className={cn("space-y-3", habitBusy && "opacity-70")}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        disabled={!online || habitBusy}
                        onClick={() => toggleHabit.mutate({ id: h.id })}
                        aria-label={`Toggle ${h.name}`}
                        className={cn(
                          "pressable h-10 w-10 rounded-xl flex items-center justify-center cursor-pointer shrink-0 border disabled:opacity-45 disabled:cursor-not-allowed",
                          h.completed_today
                            ? "text-white border-transparent bg-[var(--accent)]"
                            : "bg-[var(--card-inset)] border-[var(--line-strong)] text-[var(--ink-subtle)]"
                        )}
                      >
                        <Check className="h-5 w-5" strokeWidth={2.2} />
                      </button>
                      <div className="min-w-0 text-left">
                        <div className="text-sm font-semibold text-[var(--ink)] break-words">{h.name}</div>
                        <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-normal text-[var(--ink-muted)] tabular-nums">
                          <span className="inline-flex items-center gap-1 font-medium text-[var(--warning)]">
                            <Flame className="h-3 w-3" strokeWidth={2} /> {h.current_streak} {h.streak_unit}
                          </span>
                          <span>Best {h.longest_streak} {h.streak_unit}</span>
                          <span>• {h.target_per_week}/wk</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <Button size="icon" variant="ghost" disabled={!online || habitBusy} onClick={() => { setEditHabit(h); setHabitOpen(true); }} aria-label="Edit habit">
                        <Pencil className="h-[18px] w-[18px]" strokeWidth={2} />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        loading={delHabit.isPending && delHabit.variables === h.id}
                        disabled={!online || habitBusy}
                        onClick={() => delHabit.mutate(h.id)}
                        aria-label="Delete habit"
                      >
                        <Trash2 className="h-[18px] w-[18px] text-[var(--danger)]" strokeWidth={2} />
                      </Button>
                    </div>
                  </div>
                  {h.history && (
                    <div className="grid grid-cols-14 gap-1">
                      {h.history.map((cell) => (
                        <button
                          key={cell.date}
                          type="button"
                          disabled={!online || habitBusy}
                          title={`${formatShortDate(cell.date)}${cell.completed ? " (Done)" : ""}`}
                          onClick={() => toggleHabit.mutate({ id: h.id, log_date: cell.date })}
                          className="pressable h-4 rounded-[4px] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                          style={{
                            backgroundColor: cell.completed ? "var(--accent)" : "var(--card-inset)",
                            opacity: cell.completed ? 1 : 0.85,
                          }}
                        />
                      ))}
                    </div>
                  )}
                </SurfaceCard>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* GOALS */}
      {tab === "goals" && (
        <div className="space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div className="flex gap-1.5">
              {(["all", "short_term", "long_term"] as const).map((h) => (
                <Button key={h} size="sm" variant={goalHorizon === h ? "primary" : "secondary"} onClick={() => setGoalHorizon(h)}>
                  {h === "all" ? "All" : h === "short_term" ? "Short-term" : "Long-term"}
                </Button>
              ))}
            </div>
            <Button onClick={() => { setEditGoal(null); setGoalOpen(true); }} disabled={!online}>
              <Plus className="h-[18px] w-[18px]" strokeWidth={2} /> Goal
            </Button>
          </div>
          {goalsQ.error && goalsQ.data && (
            <InlineError
              offline={!online}
              message={online ? "Couldn't refresh goals — showing saved list." : "Offline — showing saved goals."}
              onRetry={() => goalsQ.refetch()}
              retrying={goalsQ.isFetching}
            />
          )}
          {goalsQ.isLoading ? (
            <CardGridSkeleton cards={2} />
          ) : goalsQ.error && !goalsQ.data ? (
            <ErrorState
              offline={!online}
              title="Unable to load goals"
              description={goalsQ.error instanceof ApiError ? goalsQ.error.detail : "Check your connection and retry."}
              onRetry={() => goalsQ.refetch()}
              retrying={goalsQ.isFetching}
            />
          ) : !goalsQ.data?.goals.length ? (
            <EmptyState
              icon={<Target className="h-5 w-5" strokeWidth={2} />}
              title="No goals"
              description="Set goals. Track milestones. Make progress."
              action={<Button onClick={() => { setEditGoal(null); setGoalOpen(true); }} disabled={!online}><Plus className="h-[18px] w-[18px]" strokeWidth={2} /> Add Goal</Button>}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {goalsQ.data.goals.map((g) => (
                <SurfaceCard key={g.id} className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[var(--ink)] break-words">{g.title}</h3>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <Badge tone={g.status === "completed" ? "success" : "accent"}>{g.status}</Badge>
                        <Badge tone="neutral">{g.horizon === "short_term" ? "Short-term" : "Long-term"}</Badge>
                        {g.deadline && <span className="text-[11px] text-[var(--ink-muted)]">Due {formatShortDate(g.deadline)}</span>}
                      </div>
                    </div>
                    <span className="text-sm font-bold tabular-nums text-[var(--accent)] shrink-0">{g.progress_pct}%</span>
                  </div>
                  <div className="space-y-1">
                    <div className="h-2 rounded-full bg-[var(--line)] overflow-hidden">
                      <div className="h-full rounded-full bg-[var(--accent)] transition-all" style={{ width: `${g.progress_pct}%` }} />
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                      {g.current_value} / {g.target_value} {g.unit}
                    </div>
                  </div>
                  {g.milestones.length > 0 && (
                    <ul className="space-y-1">
                      {g.milestones.map((m) => (
                        <li key={m.id}>
                          <button
                            type="button"
                            disabled={!online || (toggleMilestone.isPending && toggleMilestone.variables?.g.id === g.id)}
                            onClick={() => toggleMilestone.mutate({ g, mid: m.id })}
                            className="pressable flex items-center gap-2 text-xs py-1 cursor-pointer w-full text-left disabled:opacity-45 disabled:cursor-not-allowed"
                          >
                            {m.done ? <CheckCircle2 className="h-4 w-4 text-[var(--success)] shrink-0" strokeWidth={2} /> : <Circle className="h-4 w-4 text-[var(--ink-subtle)] shrink-0" strokeWidth={2} />}
                            <span className={cn("break-words", m.done && "line-through text-[var(--ink-muted)]")}>{m.title}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="flex justify-end gap-1 pt-2 border-t border-[var(--line)]">
                    <Button size="icon" variant="ghost" disabled={!online} onClick={() => { setEditGoal(g); setGoalOpen(true); }} aria-label="Edit goal">
                      <Pencil className="h-[18px] w-[18px]" strokeWidth={2} />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      loading={delGoal.isPending && delGoal.variables === g.id}
                      disabled={!online}
                      onClick={() => delGoal.mutate(g.id)}
                      aria-label="Delete goal"
                    >
                      <Trash2 className="h-[18px] w-[18px] text-[var(--danger)]" strokeWidth={2} />
                    </Button>
                  </div>
                </SurfaceCard>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CALENDAR */}
      {tab === "calendar" && <CalendarScheduleView />}

      {/* Dialogs */}
      <TaskDialog open={taskOpen} onClose={() => setTaskOpen(false)} initial={editTask} today={today} onSave={(d) => saveTask.mutateAsync(d)} saving={saveTask.isPending} />
      <RoutineDialog open={routineOpen} onClose={() => setRoutineOpen(false)} initial={editRoutine} onSave={(d) => saveRoutine.mutateAsync(d)} saving={saveRoutine.isPending} />
      <HabitDialog open={habitOpen} onClose={() => setHabitOpen(false)} initial={editHabit} onSave={(d) => saveHabit.mutateAsync(d)} saving={saveHabit.isPending} />
      <GoalDialog open={goalOpen} onClose={() => setGoalOpen(false)} initial={editGoal} onSave={(d) => saveGoal.mutateAsync(d)} saving={saveGoal.isPending} />
    </div>
  );
}
