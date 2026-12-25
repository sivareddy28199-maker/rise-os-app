import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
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
  ReminderDialog,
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
  Skeleton,
  SurfaceCard,
} from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";
import { formatDateTime, formatShortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Goal, Habit, Reminder, Routine, Task } from "@/types/api";

type RoutinesTab = "tasks" | "routines" | "habits" | "goals" | "calendar" | "reminders";

export function RoutinesPage() {
  const [params, setParams] = useSearchParams();
  const initialTab = (params.get("tab") as RoutinesTab) || "tasks";
  const [tab, setTab] = useState<RoutinesTab>(initialTab);
  const qc = useQueryClient();

  useEffect(() => {
    const t = params.get("tab") as RoutinesTab | null;
    if (t && ["tasks", "routines", "habits", "goals", "calendar", "reminders"].includes(t)) {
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

  const [remOpen, setRemOpen] = useState(false);
  const [editRem, setEditRem] = useState<Reminder | null>(null);

  // Open new modal when navigated with ?new=1
  useEffect(() => {
    if (params.get("new") === "1") {
      if (tab === "tasks") { setEditTask(null); setTaskOpen(true); }
      if (tab === "habits") { setEditHabit(null); setHabitOpen(true); }
      if (tab === "goals") { setEditGoal(null); setGoalOpen(true); }
      if (tab === "routines") { setEditRoutine(null); setRoutineOpen(true); }
      if (tab === "reminders") { setEditRem(null); setRemOpen(true); }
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
  const remsQ = useQuery({
    queryKey: ["reminders", "all"],
    queryFn: () => api.get<{ reminders: Reminder[] }>("/api/reminders?include_dismissed=true"),
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["tasks"] });
    qc.invalidateQueries({ queryKey: ["routines"] });
    qc.invalidateQueries({ queryKey: ["habits"] });
    qc.invalidateQueries({ queryKey: ["goals"] });
    qc.invalidateQueries({ queryKey: ["reminders"] });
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

  const saveRem = useMutation({
    mutationFn: (d: Record<string, unknown>) =>
      editRem ? api.patch(`/api/reminders/${editRem.id}`, d) : api.post("/api/reminders", d),
    onSuccess: () => {
      toast.success(editRem ? "Reminder updated." : "Reminder saved.");
      if (editRem) setRemOpen(false);
      refresh();
    },
    onError: onErr,
  });
  const delRem = useMutation({
    mutationFn: (id: string) => api.delete(`/api/reminders/${id}`),
    onSuccess: () => { toast.success("Reminder deleted."); refresh(); },
    onError: onErr,
  });
  const snoozeRem = useMutation({
    mutationFn: ({ id, minutes }: { id: string; minutes: number }) =>
      api.post(`/api/reminders/${id}/snooze`, { minutes }),
    onSuccess: () => { toast.success("Reminder snoozed."); refresh(); },
    onError: onErr,
  });
  const toggleDismissRem = useMutation({
    mutationFn: (r: Reminder) => api.patch(`/api/reminders/${r.id}`, { dismissed: !r.dismissed }),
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
    else if (tab === "reminders") { setEditRem(null); setRemOpen(true); }
    else { setEditTask(null); setTaskOpen(true); }
  };

  return (
    <div className="space-y-4">
      {/* Reference Header + Circular Blue FAB */}
      <div className="flex items-center justify-between gap-3 px-0.5">
        <div>
          <h2 className="text-[24px] sm:text-[26px] font-bold tracking-[-0.025em] leading-tight text-[var(--ink)]">
            Routines
          </h2>
          <p className="text-[13px] font-medium text-[var(--ink-muted)]">Plan • Track • Achieve</p>
        </div>
        <button
          type="button"
          onClick={handleQuickAdd}
          aria-label={`Add new ${tab === "calendar" ? "task" : tab.replace(/s$/, "")}`}
          className="h-10 w-10 rounded-full btn-rise-gradient text-white flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition"
        >
          <Plus className="h-5 w-5" strokeWidth={2.5} />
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
          { value: "reminders", label: "Reminders" },
        ]}
      />

      {/* TASKS */}
      {tab === "tasks" && (
        <div className="space-y-4">
          {/* Vibrant Blue Today's Progress Hero Banner */}
          <div className="hero-solid-blue rounded-[26px] p-4 sm:p-5 text-white flex items-center justify-between gap-4 relative overflow-hidden">
            <div className="space-y-2.5 z-10">
              <div className="text-[13px] font-semibold text-white/90">Today&apos;s Progress</div>
              <div className="flex items-center gap-4">
                <ProgressRing
                  value={progressPct}
                  size={78}
                  stroke={7}
                  color="#ffffff"
                  trackColor="rgba(255,255,255,0.28)"
                >
                  <span className="text-[19px] font-bold tabular-nums text-white leading-none">
                    {progressPct}%
                  </span>
                </ProgressRing>
                <div className="space-y-1">
                  <div className="text-[15px] font-bold tabular-nums">
                    {completedCount} of {totalCount} completed
                  </div>
                  <div className="text-xs font-medium text-white/85 flex items-center gap-1.5">
                    <span>{progressPct >= 75 ? "On Track!" : totalCount === 0 ? "Plan your day" : "Keep Going!"}</span>
                  </div>
                </div>
              </div>
            </div>
            <ChecklistArt className="w-16 h-16 sm:w-20 sm:h-20 shrink-0 opacity-95" />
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

          {tasksQ.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : !allTasks.length ? (
            <EmptyState
              icon={<CheckCircle2 className="h-6 w-6" />}
              title="No tasks here yet"
              description="Add a task with priority, schedule time, and optional deadline."
              action={
                <Button onClick={() => { setEditTask(null); setTaskOpen(true); }}>
                  <Plus className="h-[18px] w-[18px]" /> Add Task
                </Button>
              }
            />
          ) : (
            <SurfaceCard className="p-2 sm:p-3 space-y-2">
              <ul className="divide-y divide-[var(--line)]">
                {allTasks.map((t) => (
                  <li key={t.id} className="p-2.5 sm:p-3 flex items-start gap-3 hover:bg-[var(--card-hover)]/60 rounded-2xl transition">
                    <button
                      type="button"
                      onClick={() => toggleTask.mutate(t)}
                      aria-label="Toggle task completion"
                      className="mt-0.5 cursor-pointer shrink-0"
                    >
                      {t.status === "completed" ? (
                        <span className="h-6 w-6 rounded-full bg-[#2575fc] text-white flex items-center justify-center shadow-xs">
                          <Check className="h-3.5 w-3.5" strokeWidth={3} />
                        </span>
                      ) : (
                        <span className="h-6 w-6 rounded-full border-2 border-[var(--line-strong)] bg-[var(--card-solid)]/80 block" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className={cn("text-sm font-semibold text-[var(--ink)]", t.status === "completed" && "line-through text-[var(--ink-muted)]")}>
                        {t.title}
                      </div>
                      {t.description && <p className="text-xs text-[var(--ink-muted)]">{t.description}</p>}
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <Badge tone={t.priority === "high" ? "danger" : t.priority === "medium" ? "warning" : "neutral"}>
                          {t.priority}
                        </Badge>
                        <Badge tone="neutral">{t.category}</Badge>
                        {t.is_overdue && <Badge tone="danger">Overdue</Badge>}
                        <span className="text-[var(--ink-muted)] inline-flex items-center gap-1 ml-1">
                          <Clock className="h-3 w-3" /> {formatShortDate(t.scheduled_date)}{t.start_time ? ` ${t.start_time}` : ""}
                        </span>
                        {t.due_date && (
                          <span className="text-[var(--ink-subtle)]">Due {formatShortDate(t.due_date)}</span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <Button size="icon" variant="ghost" onClick={() => { setEditTask(t); setTaskOpen(true); }} aria-label="Edit task">
                        <Pencil className="h-[18px] w-[18px]" />
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => delTask.mutate(t.id)} aria-label="Delete task">
                        <Trash2 className="h-[18px] w-[18px] text-[var(--danger)]" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => { setEditTask(null); setTaskOpen(true); }}
                className="w-full min-h-[42px] rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-sm font-bold flex items-center justify-center gap-1.5 hover:bg-[var(--accent)]/18 transition cursor-pointer"
              >
                <Plus className="h-[18px] w-[18px]" /> Add Task
              </button>
            </SurfaceCard>
          )}

          {/* Habit Tracker Weekly Preview Card (matches reference bottom card) */}
          {primaryHabit && (
            <SurfaceCard className="p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[14px] font-semibold text-[var(--ink)]">Habit Tracker</h3>
                <button
                  type="button"
                  onClick={() => switchTab("habits")}
                  className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                >
                  View All ›
                </button>
              </div>
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
                <Flame className="h-[18px] w-[18px] text-[var(--warning)]" />
                <span>{primaryHabit.current_streak} Day Streak</span>
                <span className="text-xs font-medium text-[var(--ink-muted)] truncate">• {primaryHabit.name}</span>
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
                      className="flex flex-col items-center gap-1.5 cursor-pointer disabled:cursor-default"
                    >
                      <span
                        className={cn(
                          "h-7 w-7 rounded-full flex items-center justify-center transition",
                          done
                            ? "bg-[#2575fc] text-white shadow-xs"
                            : "border-2 border-[var(--line-strong)] bg-[var(--card-solid)]/80"
                        )}
                      >
                        {done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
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
            <p className="text-xs text-[var(--ink-muted)]">Structured daily, weekly, and custom checklists.</p>
            <Button onClick={() => { setEditRoutine(null); setRoutineOpen(true); }}>
              <Plus className="h-[18px] w-[18px]" /> Routine
            </Button>
          </div>
          {routinesQ.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : !routinesQ.data?.routines.length ? (
            <EmptyState
              icon={<Repeat className="h-6 w-6" />}
              title="Build your first routine"
              description="Create repeatable morning, study, or evening routines with step-by-step checklists."
              action={<Button onClick={() => { setEditRoutine(null); setRoutineOpen(true); }}><Plus className="h-[18px] w-[18px]" /> Add Routine</Button>}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {routinesQ.data.routines.map((r) => (
                <SurfaceCard key={r.id} className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--ink)]">{r.title}</h3>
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
                              onClick={() => {
                                const next = checked
                                  ? r.checked_items.filter((i) => i !== idx)
                                  : [...r.checked_items, idx];
                                logRoutine.mutate({ id: r.id, checked: next });
                              }}
                              className="w-full flex items-center gap-2.5 text-left rounded-lg px-2 py-1.5 hover:bg-[var(--line)]/50 cursor-pointer"
                            >
                              {checked ? (
                                <CheckCircle2 className="h-[18px] w-[18px] text-[var(--success)] shrink-0" />
                              ) : (
                                <Circle className="h-[18px] w-[18px] text-[var(--ink-subtle)] shrink-0" />
                              )}
                              <span className={cn("text-xs", checked && "line-through text-[var(--ink-muted)]")}>{step}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  <div className="flex items-center justify-between pt-2 border-t border-[var(--line)]">
                    <Button size="sm" variant="soft" onClick={() => routineToTask.mutate(r.id)}>
                      <CalendarPlus className="h-4 w-4" /> Add to Today
                    </Button>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" onClick={() => { setEditRoutine(r); setRoutineOpen(true); }} aria-label="Edit routine">
                        <Pencil className="h-[18px] w-[18px]" />
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => delRoutine.mutate(r.id)} aria-label="Delete routine">
                        <Trash2 className="h-[18px] w-[18px] text-[var(--danger)]" />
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
            <p className="text-xs text-[var(--ink-muted)]">28-day consistency tracking with daily and weekly streaks.</p>
            <Button onClick={() => { setEditHabit(null); setHabitOpen(true); }}>
              <Plus className="h-[18px] w-[18px]" /> Habit
            </Button>
          </div>
          {habitsQ.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : !habitsQ.data?.habits.length ? (
            <EmptyState
              icon={<Flame className="h-6 w-6" />}
              title="No habits tracked yet"
              description="Create daily or weekly habits to build unstoppable momentum."
              action={<Button onClick={() => { setEditHabit(null); setHabitOpen(true); }}><Plus className="h-[18px] w-[18px]" /> Add Habit</Button>}
            />
          ) : (
            <div className="space-y-3">
              {habitsQ.data.habits.map((h) => (
                <SurfaceCard key={h.id} className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => toggleHabit.mutate({ id: h.id })}
                        aria-label={`Toggle ${h.name}`}
                        className={cn(
                          "h-10 w-10 rounded-xl flex items-center justify-center transition cursor-pointer shrink-0 border",
                          h.completed_today
                            ? "text-white border-transparent"
                            : "bg-[var(--card)] border-[var(--line-strong)] text-[var(--ink-subtle)]"
                        )}
                        style={h.completed_today ? { backgroundColor: h.color } : undefined}
                      >
                        <Check className="h-5 w-5" />
                      </button>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--ink)] truncate">{h.name}</div>
                        <div className="flex items-center gap-2 text-[11.5px] font-normal text-[var(--ink-muted)] tabular-nums">
                          <span className="inline-flex items-center gap-1 font-medium text-[var(--warning)]">
                            <Flame className="h-3 w-3" /> {h.current_streak} {h.streak_unit}
                          </span>
                          <span>Best: {h.longest_streak} {h.streak_unit}</span>
                          <span>• {h.target_per_week}/wk</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <Button size="icon" variant="ghost" onClick={() => { setEditHabit(h); setHabitOpen(true); }} aria-label="Edit habit">
                        <Pencil className="h-[18px] w-[18px]" />
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => delHabit.mutate(h.id)} aria-label="Delete habit">
                        <Trash2 className="h-[18px] w-[18px] text-[var(--danger)]" />
                      </Button>
                    </div>
                  </div>
                  {h.history && (
                    <div className="grid grid-cols-14 gap-1">
                      {h.history.map((cell) => (
                        <button
                          key={cell.date}
                          type="button"
                          title={`${cell.date}${cell.completed ? " (Done)" : ""}`}
                          onClick={() => toggleHabit.mutate({ id: h.id, log_date: cell.date })}
                          className="h-4 rounded-[4px] transition cursor-pointer"
                          style={{
                            backgroundColor: cell.completed ? h.color : "var(--line)",
                            opacity: cell.completed ? 0.92 : 0.7,
                          }}
                        />
                      ))}
                    </div>
                  )}
                </SurfaceCard>
              ))}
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
            <Button onClick={() => { setEditGoal(null); setGoalOpen(true); }}>
              <Plus className="h-[18px] w-[18px]" /> Goal
            </Button>
          </div>
          {goalsQ.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : !goalsQ.data?.goals.length ? (
            <EmptyState
              icon={<Target className="h-6 w-6" />}
              title="No goals yet"
              description="Define measurable short-term and long-term goals with milestones and deadlines."
              action={<Button onClick={() => { setEditGoal(null); setGoalOpen(true); }}><Plus className="h-[18px] w-[18px]" /> Add Goal</Button>}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {goalsQ.data.goals.map((g) => (
                <SurfaceCard key={g.id} className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--ink)]">{g.title}</h3>
                      <div className="flex items-center gap-1.5 mt-1">
                        <Badge tone={g.status === "completed" ? "success" : "accent"}>{g.status}</Badge>
                        <Badge tone="neutral">{g.horizon === "short_term" ? "Short-term" : "Long-term"}</Badge>
                        {g.deadline && <span className="text-[11px] text-[var(--ink-muted)]">Due {formatShortDate(g.deadline)}</span>}
                      </div>
                    </div>
                    <span className="text-sm font-bold tabular-nums text-[var(--accent)]">{g.progress_pct}%</span>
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
                            onClick={() => toggleMilestone.mutate({ g, mid: m.id })}
                            className="flex items-center gap-2 text-xs py-1 cursor-pointer w-full text-left"
                          >
                            {m.done ? <CheckCircle2 className="h-4 w-4 text-[var(--success)]" /> : <Circle className="h-4 w-4 text-[var(--ink-subtle)]" />}
                            <span className={cn(m.done && "line-through text-[var(--ink-muted)]")}>{m.title}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="flex justify-end gap-1 pt-2 border-t border-[var(--line)]">
                    <Button size="icon" variant="ghost" onClick={() => { setEditGoal(g); setGoalOpen(true); }} aria-label="Edit goal">
                      <Pencil className="h-[18px] w-[18px]" />
                    </Button>
                    <Button size="icon" variant="ghost" onClick={() => delGoal.mutate(g.id)} aria-label="Delete goal">
                      <Trash2 className="h-[18px] w-[18px] text-[var(--danger)]" />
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

      {/* REMINDERS */}
      {tab === "reminders" && (
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <p className="text-xs text-[var(--ink-muted)]">In-app scheduled reminders with snooze and repeat rules.</p>
            <Button onClick={() => { setEditRem(null); setRemOpen(true); }}>
              <Plus className="h-[18px] w-[18px]" /> Reminder
            </Button>
          </div>
          {remsQ.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : !remsQ.data?.reminders.length ? (
            <EmptyState
              icon={<Bell className="h-6 w-6" />}
              title="No reminders scheduled"
              description="Add reminders for mock tests, revision sessions, or daily check-ins."
              action={<Button onClick={() => { setEditRem(null); setRemOpen(true); }}><Plus className="h-[18px] w-[18px]" /> Add Reminder</Button>}
            />
          ) : (
            <div className="space-y-2">
              {remsQ.data.reminders.map((r) => (
                <SurfaceCard key={r.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className={cn("text-sm font-semibold", r.dismissed && "line-through text-[var(--ink-muted)]")}>
                      {r.title}
                    </div>
                    {r.message && <p className="text-xs text-[var(--ink-muted)]">{r.message}</p>}
                    <div className="flex items-center gap-2 text-[11px] text-[var(--ink-muted)] mt-1">
                      <span>{formatDateTime(r.remind_at)}</span>
                      {r.repeat_rule !== "none" && <Badge tone="accent">{r.repeat_rule}</Badge>}
                      {r.dismissed && <Badge tone="neutral">Dismissed</Badge>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!r.dismissed && (
                      <Button size="sm" variant="soft" onClick={() => snoozeRem.mutate({ id: r.id, minutes: 30 })}>
                        +30m
                      </Button>
                    )}
                    <Button size="sm" variant="secondary" onClick={() => toggleDismissRem.mutate(r)}>
                      {r.dismissed ? "Restore" : "Dismiss"}
                    </Button>
                    <Button size="icon" variant="ghost" onClick={() => { setEditRem(r); setRemOpen(true); }} aria-label="Edit reminder">
                      <Pencil className="h-[18px] w-[18px]" />
                    </Button>
                    <Button size="icon" variant="ghost" onClick={() => delRem.mutate(r.id)} aria-label="Delete reminder">
                      <Trash2 className="h-[18px] w-[18px] text-[var(--danger)]" />
                    </Button>
                  </div>
                </SurfaceCard>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Dialogs */}
      <TaskDialog open={taskOpen} onClose={() => setTaskOpen(false)} initial={editTask} today={today} onSave={(d) => saveTask.mutateAsync(d)} saving={saveTask.isPending} />
      <RoutineDialog open={routineOpen} onClose={() => setRoutineOpen(false)} initial={editRoutine} onSave={(d) => saveRoutine.mutateAsync(d)} saving={saveRoutine.isPending} />
      <HabitDialog open={habitOpen} onClose={() => setHabitOpen(false)} initial={editHabit} onSave={(d) => saveHabit.mutateAsync(d)} saving={saveHabit.isPending} />
      <GoalDialog open={goalOpen} onClose={() => setGoalOpen(false)} initial={editGoal} onSave={(d) => saveGoal.mutateAsync(d)} saving={saveGoal.isPending} />
      <ReminderDialog open={remOpen} onClose={() => setRemOpen(false)} initial={editRem} onSave={(d) => saveRem.mutateAsync(d)} saving={saveRem.isPending} />
    </div>
  );
}
