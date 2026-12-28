import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarPlus,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  Moon,
  Pencil,
  Plus,
  Repeat,
  Search,
  Sun,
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

type RoutinesTab = "all" | "routines" | "habits" | "tasks" | "goals" | "calendar";

const VALID_TABS: RoutinesTab[] = ["all", "routines", "habits", "tasks", "goals", "calendar"];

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

function isEveningTime(timeOfDay?: string): boolean {
  if (!timeOfDay) return false;
  const hour = Number(timeOfDay.split(":")[0]);
  return Number.isFinite(hour) && (hour >= 17 || hour < 4);
}

export function RoutinesPage() {
  const online = useOnlineStatus();
  const [params, setParams] = useSearchParams();
  const rawTab = params.get("tab") as RoutinesTab | null;
  const [tab, setTab] = useState<RoutinesTab>(
    rawTab && VALID_TABS.includes(rawTab) ? rawTab : "all"
  );
  const qc = useQueryClient();

  useEffect(() => {
    const t = params.get("tab") as RoutinesTab | null;
    if (t && VALID_TABS.includes(t)) {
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
      if (tab === "habits") { setEditHabit(null); setHabitOpen(true); }
      else if (tab === "goals") { setEditGoal(null); setGoalOpen(true); }
      else if (tab === "routines") { setEditRoutine(null); setRoutineOpen(true); }
      else { setEditTask(null); setTaskOpen(true); }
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

  const today = tasksQ.data?.today || routinesQ.data?.date || toIsoDate(new Date());
  const [selectedDate, setSelectedDate] = useState<string>(today);

  useEffect(() => {
    if (tasksQ.data?.today && !selectedDate) {
      setSelectedDate(tasksQ.data.today);
    }
  }, [tasksQ.data?.today, selectedDate]);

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

  const allTasks = tasksQ.data?.tasks || [];
  const allRoutines = routinesQ.data?.routines || [];
  const allHabits = habitsQ.data?.habits || [];
  const allGoals = goalsQ.data?.goals || [];

  const todayTasks = allTasks.filter((t) => t.scheduled_date === today || t.is_overdue);
  const selectedDayTasks = useMemo(() => {
    if (selectedDate === today) return todayTasks;
    return allTasks.filter((t) => t.scheduled_date === selectedDate);
  }, [allTasks, selectedDate, today, todayTasks]);

  const progressList = taskBucket === "today" ? allTasks : todayTasks.length > 0 ? todayTasks : allTasks;
  const completedCount = progressList.filter((t) => t.status === "completed").length;
  const totalCount = progressList.length;
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const habitsDoneCount = allHabits.filter((h) => h.completed_today).length;
  const selectedDayDoneCount = selectedDayTasks.filter((t) => t.status === "completed").length;
  const dayItemCount =
    selectedDayTasks.length + (selectedDate === today ? allRoutines.length : 0);

  const primaryHabit = allHabits[0];
  const weekDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const last7 = primaryHabit?.history?.slice(-7) || [];

  const handleQuickAdd = () => {
    if (tab === "routines") { setEditRoutine(null); setRoutineOpen(true); }
    else if (tab === "habits") { setEditHabit(null); setHabitOpen(true); }
    else if (tab === "goals") { setEditGoal(null); setGoalOpen(true); }
    else { setEditTask(null); setTaskOpen(true); }
  };

  const renderTaskRow = (t: Task, compact = false) => {
    const busy =
      (toggleTask.isPending && toggleTask.variables?.id === t.id) ||
      (delTask.isPending && delTask.variables === t.id);
    const isDone = t.status === "completed";
    return (
      <div
        key={t.id}
        className={cn(
          compact
            ? "surface-card rounded-[16px] px-4 py-3 flex items-center gap-3 transition"
            : "p-2.5 flex items-start gap-3 hover:bg-[var(--card-hover)] rounded-[14px] transition",
          isDone && compact && "opacity-75",
          busy && "opacity-60"
        )}
      >
        <button
          type="button"
          disabled={busy || !online}
          onClick={() => toggleTask.mutate(t)}
          aria-label={`Toggle ${t.title}`}
          className="pressable shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed mt-0.5"
        >
          {isDone ? (
            <CheckCircle2
              className="h-[22px] w-[22px] text-[var(--success)]"
              strokeWidth={2.2}
            />
          ) : (
            <Circle
              className="h-[22px] w-[22px] text-[var(--secondary)]"
              strokeWidth={1.9}
            />
          )}
        </button>

        <div className="min-w-0 flex-1 text-left">
          <div
            className={cn(
              "text-[14.5px] font-semibold leading-snug text-[var(--ink)] break-words",
              isDone && "line-through text-[var(--ink-muted)]"
            )}
          >
            {t.title}
          </div>
          {!compact && t.description && (
            <p className="text-[12.5px] text-[var(--ink-muted)] break-words mt-0.5">
              {t.description}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5 text-[12px] text-[var(--ink-muted)]">
            <span className="tabular-nums inline-flex items-center gap-1">
              <Clock className="h-3 w-3" strokeWidth={2} />
              {formatShortDate(t.scheduled_date)}
              {t.start_time ? ` · ${t.start_time}` : ""}
            </span>
            <span className="capitalize">• {t.category}</span>
            {t.is_overdue && <Badge tone="danger">Overdue</Badge>}
            {!compact && t.due_date && (
              <span className="text-[var(--ink-subtle)]">
                Due {formatShortDate(t.due_date)}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {t.priority === "high" && <Badge tone="pink">High</Badge>}
          {t.priority === "medium" && <Badge tone="accent">Med</Badge>}
          {!compact && t.priority === "low" && <Badge tone="neutral">Low</Badge>}
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            disabled={busy || !online}
            onClick={() => { setEditTask(t); setTaskOpen(true); }}
            aria-label="Edit task"
          >
            <Pencil className="h-3.5 w-3.5" strokeWidth={2} />
          </Button>
          {!compact && (
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              loading={delTask.isPending && delTask.variables === t.id}
              disabled={busy || !online}
              onClick={() => delTask.mutate(t.id)}
              aria-label="Delete task"
            >
              <Trash2 className="h-3.5 w-3.5 text-[var(--danger)]" strokeWidth={2} />
            </Button>
          )}
        </div>
      </div>
    );
  };

  const renderRoutineCard = (r: Routine, compact = false) => {
    const evening = isEveningTime(r.time_of_day);
    const totalSteps = r.checklist_items.length;
    const doneSteps = r.checked_items.length;
    const Icon = evening ? Moon : Sun;
    return (
      <SurfaceCard key={r.id} className="space-y-3.5 p-4 text-left">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={cn(
                "w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0",
                evening
                  ? "bg-[var(--tertiary-container)]/90 text-[var(--on-tertiary-container)]"
                  : "bg-[var(--secondary-container)]/90 text-[var(--on-secondary-container)]"
              )}
            >
              <Icon className="h-5 w-5" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold text-[var(--ink)] break-words leading-snug">
                {r.title}
              </h3>
              <p className="text-[12px] text-[var(--ink-muted)] tabular-nums">
                {r.time_of_day} • <span className="capitalize">{r.frequency}</span>
                {!compact ? ` • ${r.duration_minutes}m` : ""}
              </p>
            </div>
          </div>

          <span
            className={cn(
              "px-2.5 py-0.5 rounded-full font-mono text-[11px] font-semibold tabular-nums shrink-0",
              evening
                ? "bg-[var(--tertiary-container)]/90 text-[var(--on-tertiary-container)]"
                : "bg-[var(--secondary-container)]/90 text-[var(--on-secondary-container)]"
            )}
          >
            {totalSteps > 0 ? `${doneSteps}/${totalSteps}` : `${r.progress_pct}%`}
          </span>
        </div>

        <div className="w-full h-1.5 rounded-full bg-[var(--surface-highest)] overflow-hidden">
          <div
            className={cn(
              "h-full rounded-full transition-all duration-300",
              evening ? "bg-[var(--brand-muted-blue)] dark:bg-[var(--secondary)]" : "bg-[var(--primary)]"
            )}
            style={{ width: `${r.progress_pct}%` }}
          />
        </div>

        {totalSteps > 0 && (
          <ul className="space-y-0.5">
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
                    className="pressable w-full flex items-center gap-2.5 text-left rounded-[12px] px-1.5 py-1.5 hover:bg-[var(--card-hover)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                  >
                    {checked ? (
                      <CheckCircle2
                        className="h-[19px] w-[19px] text-[var(--success)] shrink-0"
                        strokeWidth={2.2}
                      />
                    ) : (
                      <Circle
                        className="h-[19px] w-[19px] text-[var(--secondary)] shrink-0"
                        strokeWidth={1.9}
                      />
                    )}
                    <span
                      className={cn(
                        "text-[13.5px] leading-snug break-words",
                        checked ? "line-through text-[var(--ink-muted)]" : "text-[var(--ink)]"
                      )}
                    >
                      {step}
                    </span>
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
            <CalendarPlus className="h-3.5 w-3.5" strokeWidth={2} /> Add to Today
          </Button>
          <div className="flex gap-1">
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              disabled={!online}
              onClick={() => { setEditRoutine(r); setRoutineOpen(true); }}
              aria-label="Edit routine"
            >
              <Pencil className="h-4 w-4" strokeWidth={2} />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              loading={delRoutine.isPending && delRoutine.variables === r.id}
              disabled={!online}
              onClick={() => delRoutine.mutate(r.id)}
              aria-label="Delete routine"
            >
              <Trash2 className="h-4 w-4 text-[var(--danger)]" strokeWidth={2} />
            </Button>
          </div>
        </div>
      </SurfaceCard>
    );
  };

  return (
    <div className="space-y-5">
      {/* Screen Title & Quick Add CTA (matching reference) */}
      <section aria-label="Routines header" className="flex items-end justify-between gap-3">
        <div className="min-w-0 text-left space-y-0.5">
          <h1 className="font-display text-[30px] sm:text-[32px] font-bold tracking-[-0.025em] leading-[1.15] text-[var(--ink)] truncate">
            Routines
          </h1>
          <p className="text-[13.5px] font-normal text-[var(--ink-muted)] truncate">
            Build daily rhythm &amp; momentum
          </p>
        </div>

        <button
          type="button"
          disabled={!online}
          onClick={handleQuickAdd}
          className="pressable shrink-0 inline-flex items-center gap-1 px-4 h-10 rounded-full bg-[var(--primary)] text-[var(--on-primary)] text-[13.5px] font-semibold shadow-[var(--card-shadow)] cursor-pointer disabled:opacity-45"
        >
          <Plus className="h-[18px] w-[18px]" strokeWidth={2.4} />
          <span>New</span>
        </button>
      </section>

      {/* Frosted Weekly Calendar Strip */}
      <section
        aria-label="Weekly calendar"
        className="surface-card rounded-[24px] p-3.5 sm:p-4 flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="text-[15px] font-semibold text-[var(--ink)] truncate">
            {weekStrip.monthLabel}
          </span>
          <span className="text-[12px] font-medium text-[var(--ink-muted)] tabular-nums shrink-0">
            Week {weekStrip.weekNum} • {dayItemCount}{" "}
            {dayItemCount === 1 ? "item" : "items"}
            {selectedDate === today ? " today" : ""}
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {weekStrip.days.map((d) => {
            const active = selectedDate === d.iso;
            const hasTasks = allTasks.some((t) => t.scheduled_date === d.iso);
            const hasHigh = allTasks.some(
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
                    active || hasHigh
                      ? "bg-[var(--brand-pink)] opacity-100"
                      : hasTasks || d.isToday
                      ? "bg-[var(--brand-muted-blue)]/80 opacity-100"
                      : "opacity-0"
                  )}
                />
              </button>
            );
          })}
        </div>
      </section>

      {/* Category Filter Chips (matching reference) */}
      <section
        aria-label="Filter routines"
        className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar -mx-1 px-1"
      >
        {(
          [
            ["all", "All"],
            ["routines", "Routines"],
            ["habits", "Habits"],
            ["tasks", "Tasks"],
            ["goals", "Goals"],
            ["calendar", "Calendar"],
          ] as [RoutinesTab, string][]
        ).map(([val, label]) => {
          const active = tab === val;
          return (
            <button
              key={val}
              type="button"
              onClick={() => switchTab(val)}
              className={cn(
                "pressable shrink-0 inline-flex items-center justify-center h-9 px-4 rounded-full text-[13px] font-semibold cursor-pointer transition",
                active
                  ? "bg-[var(--primary)] text-[var(--on-primary)] shadow-[var(--card-shadow)]"
                  : "glass-pill text-[var(--ink-muted)] hover:text-[var(--ink)]"
              )}
            >
              {label}
            </button>
          );
        })}
      </section>

      {/* ALL — Unified Rhythm View (exact reference layout) */}
      {tab === "all" && (
        <div className="space-y-6">
          {/* SECTION 1: Recurring Routines */}
          <section aria-label="Recurring routines" className="space-y-3">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="font-display text-[19px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                Recurring Routines
              </h2>
              <span className="text-[12px] font-medium text-[var(--ink-muted)] tabular-nums">
                {allRoutines.length} active
              </span>
            </div>

            {routinesQ.isLoading ? (
              <CardGridSkeleton cards={2} />
            ) : !allRoutines.length ? (
              <EmptyState
                icon={<Repeat className="h-5 w-5" strokeWidth={2} />}
                title="No routines yet"
                description="Create a morning or evening checklist."
                action={
                  <Button
                    size="sm"
                    onClick={() => { setEditRoutine(null); setRoutineOpen(true); }}
                    disabled={!online}
                  >
                    <Plus className="h-4 w-4" strokeWidth={2} /> Add Routine
                  </Button>
                }
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {allRoutines.map((r) => renderRoutineCard(r, true))}
              </div>
            )}
          </section>

          {/* SECTION 2: Daily Habits (2-col frosted cards) */}
          <section aria-label="Daily habits" className="space-y-3">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="font-display text-[19px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                Daily Habits
              </h2>
              <span className="text-[12px] font-medium text-[var(--ink-muted)] tabular-nums">
                {habitsDoneCount} of {allHabits.length} done
              </span>
            </div>

            {habitsQ.isLoading ? (
              <CardGridSkeleton cards={2} />
            ) : !allHabits.length ? (
              <EmptyState
                icon={<Flame className="h-5 w-5" strokeWidth={2} />}
                title="No habits yet"
                description="Track daily streaks and consistency."
                action={
                  <Button
                    size="sm"
                    onClick={() => { setEditHabit(null); setHabitOpen(true); }}
                    disabled={!online}
                  >
                    <Plus className="h-4 w-4" strokeWidth={2} /> Add Habit
                  </Button>
                }
              />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                {allHabits.map((h, idx) => {
                  const busy = toggleHabit.isPending && toggleHabit.variables?.id === h.id;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      disabled={!online || busy}
                      onClick={() => toggleHabit.mutate({ id: h.id })}
                      className={cn(
                        "pressable text-left surface-card rounded-[16px] p-3.5 flex flex-col justify-between gap-4 transition cursor-pointer disabled:opacity-60",
                        h.completed_today &&
                          "border-[var(--success)]/50 bg-[var(--card-hover)]"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            "inline-flex items-center px-2 py-0.5 rounded-full font-mono text-[11px] font-semibold tabular-nums",
                            idx % 2 === 0
                              ? "bg-[var(--tertiary-container)]/90 text-[var(--on-tertiary-container)]"
                              : "bg-[var(--secondary-container)]/90 text-[var(--on-secondary-container)]"
                          )}
                        >
                          {h.current_streak}d
                        </span>
                        {h.completed_today ? (
                          <CheckCircle2
                            className="h-[20px] w-[20px] text-[var(--success)] shrink-0"
                            strokeWidth={2.2}
                          />
                        ) : (
                          <Circle
                            className="h-[20px] w-[20px] text-[var(--secondary)] shrink-0"
                            strokeWidth={1.9}
                          />
                        )}
                      </div>
                      <div className="space-y-0.5 min-w-0">
                        <div className="text-[14px] font-semibold text-[var(--ink)] leading-snug break-words">
                          {h.name}
                        </div>
                        <div className="text-[11.5px] text-[var(--ink-muted)] truncate capitalize">
                          {h.description || `${h.target_per_week}x/wk • ${h.category}`}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* SECTION 3: Tasks */}
          <section aria-label="Tasks" className="space-y-3">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="font-display text-[19px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                Tasks
              </h2>
              <span className="text-[12px] font-medium text-[var(--ink-muted)] tabular-nums">
                {selectedDayDoneCount} of {selectedDayTasks.length} done
              </span>
            </div>

            {tasksQ.isLoading ? (
              <RoutinesListSkeleton rows={3} />
            ) : !selectedDayTasks.length ? (
              <EmptyState
                icon={<CheckCircle2 className="h-5 w-5" strokeWidth={2} />}
                title={selectedDate === today ? "No tasks today" : `No tasks on ${formatShortDate(selectedDate)}`}
                description="Add a task to keep momentum moving."
                action={
                  <Button
                    size="sm"
                    onClick={() => { setEditTask(null); setTaskOpen(true); }}
                    disabled={!online}
                  >
                    <Plus className="h-4 w-4" strokeWidth={2} /> Add Task
                  </Button>
                }
              />
            ) : (
              <div className="space-y-2">
                {selectedDayTasks.map((t) => renderTaskRow(t, true))}
              </div>
            )}
          </section>

          {/* SECTION 4: Goals & Milestones */}
          <section aria-label="Goals and milestones" className="space-y-3">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="font-display text-[19px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                Goals &amp; Milestones
              </h2>
              <span className="text-[12px] font-medium text-[var(--ink-muted)] tabular-nums">
                {allGoals.length} active
              </span>
            </div>

            {goalsQ.isLoading ? (
              <CardGridSkeleton cards={2} />
            ) : !allGoals.length ? (
              <EmptyState
                icon={<Target className="h-5 w-5" strokeWidth={2} />}
                title="No goals yet"
                description="Set goals. Track milestones. Make progress."
                action={
                  <Button
                    size="sm"
                    onClick={() => { setEditGoal(null); setGoalOpen(true); }}
                    disabled={!online}
                  >
                    <Plus className="h-4 w-4" strokeWidth={2} /> Add Goal
                  </Button>
                }
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {allGoals.map((g, idx) => {
                  const nextMilestone = g.milestones.find((m) => !m.done);
                  const doneMs = g.milestones.filter((m) => m.done).length;
                  return (
                    <SurfaceCard key={g.id} className="space-y-2.5 p-4 text-left">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <h3 className="text-[15px] font-semibold text-[var(--ink)] break-words">
                            {g.title}
                          </h3>
                          <p className="text-[12px] text-[var(--ink-muted)] break-words">
                            {nextMilestone
                              ? `Next: ${nextMilestone.title} (${doneMs}/${g.milestones.length})`
                              : `${g.current_value}/${g.target_value} ${g.unit}`}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "px-2.5 py-0.5 rounded-full font-mono text-[11px] font-semibold tabular-nums shrink-0",
                            idx % 2 === 0
                              ? "bg-[var(--primary)] text-[var(--on-primary)]"
                              : "bg-[var(--brand-muted-blue)] dark:bg-[var(--secondary)] text-white dark:text-[var(--on-primary)]"
                          )}
                        >
                          {g.progress_pct}%
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[var(--surface-highest)] overflow-hidden">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all duration-300",
                            idx % 2 === 0
                              ? "bg-[var(--primary)]"
                              : "bg-[var(--brand-muted-blue)] dark:bg-[var(--secondary)]"
                          )}
                          style={{ width: `${g.progress_pct}%` }}
                        />
                      </div>
                    </SurfaceCard>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TASKS */}
      {tab === "tasks" && (
        <div className="space-y-4">
          {/* Frosted Navy Progress Banner */}
          <div className="hero-solid-blue rounded-[24px] p-5 text-white flex items-center justify-between gap-4 text-left">
            <div className="space-y-2.5 min-w-0">
              <div className="text-[12.5px] font-semibold text-white/85 uppercase tracking-[0.06em] truncate">
                Task Progress
              </div>
              <div className="flex items-center gap-4">
                <ProgressRing
                  value={progressPct}
                  size={74}
                  stroke={6}
                  color="#f087a7"
                  trackColor="rgba(255,255,255,0.22)"
                >
                  <span className="font-mono text-[16px] font-semibold tabular-nums text-white leading-none">
                    {progressPct}%
                  </span>
                </ProgressRing>
                <div className="space-y-0.5 min-w-0">
                  <div className="font-display text-[17px] font-bold tabular-nums">
                    {completedCount} of {totalCount} done
                  </div>
                  <div className="text-xs font-medium text-white/80">
                    {progressPct >= 75 ? "Strong momentum" : totalCount === 0 ? "Plan your day" : "Keep going"}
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
                className="rise-select flex-1 sm:flex-none sm:w-40 min-h-[44px] rounded-full border border-[var(--line-strong)] bg-[var(--card)] backdrop-blur-md pl-4 text-sm font-medium text-[var(--ink)] cursor-pointer"
              >
                <option value="all">All Tasks</option>
                <option value="today">Today</option>
                <option value="overdue">Overdue</option>
                <option value="upcoming">Upcoming</option>
                <option value="completed">Completed</option>
              </select>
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
              <div className="divide-y divide-[var(--line)]">
                {allTasks.map((t) => renderTaskRow(t, false))}
              </div>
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
                <Flame className="h-[18px] w-[18px] text-[var(--brand-pink)] fill-[var(--brand-pink)] shrink-0" strokeWidth={2} />
                <span className="font-mono tabular-nums shrink-0">{primaryHabit.current_streak}d</span>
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
                          "h-8 w-8 rounded-full flex items-center justify-center transition",
                          done
                            ? "bg-[var(--primary)] text-[var(--on-primary)]"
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
          <div className="flex justify-between items-center px-0.5">
            <p className="text-[13px] text-[var(--ink-muted)]">Daily &amp; weekly checklists.</p>
            <Button size="sm" onClick={() => { setEditRoutine(null); setRoutineOpen(true); }} disabled={!online}>
              <Plus className="h-4 w-4" strokeWidth={2} /> Routine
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
          ) : !allRoutines.length ? (
            <EmptyState
              icon={<Repeat className="h-5 w-5" strokeWidth={2} />}
              title="No routines"
              description="Create a daily or weekly routine."
              action={<Button onClick={() => { setEditRoutine(null); setRoutineOpen(true); }} disabled={!online}><Plus className="h-4 w-4" strokeWidth={2} /> Add Routine</Button>}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {allRoutines.map((r) => renderRoutineCard(r, false))}
            </div>
          )}
        </div>
      )}

      {/* HABITS */}
      {tab === "habits" && (
        <div className="space-y-3">
          <div className="flex justify-between items-center px-0.5">
            <p className="text-[13px] text-[var(--ink-muted)]">28-day streaks &amp; history.</p>
            <Button size="sm" onClick={() => { setEditHabit(null); setHabitOpen(true); }} disabled={!online}>
              <Plus className="h-4 w-4" strokeWidth={2} /> Habit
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
          ) : !allHabits.length ? (
            <EmptyState
              icon={<Flame className="h-5 w-5" strokeWidth={2} />}
              title="No habits"
              description="Build daily or weekly habits."
              action={<Button onClick={() => { setEditHabit(null); setHabitOpen(true); }} disabled={!online}><Plus className="h-4 w-4" strokeWidth={2} /> Add Habit</Button>}
            />
          ) : (
            <div className="space-y-3">
              {allHabits.map((h) => {
                const habitBusy = (toggleHabit.isPending && toggleHabit.variables?.id === h.id) || (delHabit.isPending && delHabit.variables === h.id);
                return (
                <SurfaceCard key={h.id} className={cn("space-y-3 p-4", habitBusy && "opacity-70")}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        disabled={!online || habitBusy}
                        onClick={() => toggleHabit.mutate({ id: h.id })}
                        aria-label={`Toggle ${h.name}`}
                        className={cn(
                          "pressable h-10 w-10 rounded-[14px] flex items-center justify-center cursor-pointer shrink-0 border disabled:opacity-45 disabled:cursor-not-allowed transition",
                          h.completed_today
                            ? "text-[var(--on-primary)] border-transparent bg-[var(--primary)]"
                            : "bg-[var(--card-inset)] border-[var(--line-strong)] text-[var(--ink-subtle)]"
                        )}
                      >
                        <Check className="h-5 w-5" strokeWidth={2.4} />
                      </button>
                      <div className="min-w-0 text-left">
                        <div className="text-[15px] font-semibold text-[var(--ink)] break-words">{h.name}</div>
                        <div className="flex flex-wrap items-center gap-2 text-[12px] font-normal text-[var(--ink-muted)] tabular-nums">
                          <span className="inline-flex items-center gap-1 font-semibold text-[var(--tertiary)]">
                            <Flame className="h-3.5 w-3.5 fill-[var(--brand-pink)] text-[var(--brand-pink)]" strokeWidth={2} />
                            {h.current_streak} {h.streak_unit}
                          </span>
                          <span>Best {h.longest_streak} {h.streak_unit}</span>
                          <span>• {h.target_per_week}/wk</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <Button size="icon" variant="ghost" className="h-8 w-8" disabled={!online || habitBusy} onClick={() => { setEditHabit(h); setHabitOpen(true); }} aria-label="Edit habit">
                        <Pencil className="h-4 w-4" strokeWidth={2} />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        loading={delHabit.isPending && delHabit.variables === h.id}
                        disabled={!online || habitBusy}
                        onClick={() => delHabit.mutate(h.id)}
                        aria-label="Delete habit"
                      >
                        <Trash2 className="h-4 w-4 text-[var(--danger)]" strokeWidth={2} />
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
                          className="pressable h-4 rounded-[5px] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                          style={{
                            backgroundColor: cell.completed ? "var(--primary)" : "var(--surface-highest)",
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
                <button
                  key={h}
                  type="button"
                  onClick={() => setGoalHorizon(h)}
                  className={cn(
                    "pressable h-8 px-3.5 rounded-full text-xs font-semibold cursor-pointer transition",
                    goalHorizon === h
                      ? "bg-[var(--primary)] text-[var(--on-primary)]"
                      : "glass-pill text-[var(--ink-muted)]"
                  )}
                >
                  {h === "all" ? "All" : h === "short_term" ? "Short-term" : "Long-term"}
                </button>
              ))}
            </div>
            <Button size="sm" onClick={() => { setEditGoal(null); setGoalOpen(true); }} disabled={!online}>
              <Plus className="h-4 w-4" strokeWidth={2} /> Goal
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
          ) : !allGoals.length ? (
            <EmptyState
              icon={<Target className="h-5 w-5" strokeWidth={2} />}
              title="No goals"
              description="Set goals. Track milestones. Make progress."
              action={<Button onClick={() => { setEditGoal(null); setGoalOpen(true); }} disabled={!online}><Plus className="h-4 w-4" strokeWidth={2} /> Add Goal</Button>}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {allGoals.map((g, idx) => (
                <SurfaceCard key={g.id} className="space-y-3 p-4 text-left">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-[15px] font-semibold text-[var(--ink)] break-words">{g.title}</h3>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <Badge tone={g.status === "completed" ? "success" : "accent"}>{g.status}</Badge>
                        <Badge tone="neutral">{g.horizon === "short_term" ? "Short-term" : "Long-term"}</Badge>
                        {g.deadline && <span className="text-[11px] text-[var(--ink-muted)]">Due {formatShortDate(g.deadline)}</span>}
                      </div>
                    </div>
                    <span
                      className={cn(
                        "px-2.5 py-0.5 rounded-full font-mono text-[11px] font-semibold tabular-nums shrink-0",
                        idx % 2 === 0
                          ? "bg-[var(--primary)] text-[var(--on-primary)]"
                          : "bg-[var(--brand-muted-blue)] dark:bg-[var(--secondary)] text-white dark:text-[var(--on-primary)]"
                      )}
                    >
                      {g.progress_pct}%
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="h-2 rounded-full bg-[var(--surface-highest)] overflow-hidden">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all",
                          idx % 2 === 0 ? "bg-[var(--primary)]" : "bg-[var(--brand-muted-blue)] dark:bg-[var(--secondary)]"
                        )}
                        style={{ width: `${g.progress_pct}%` }}
                      />
                    </div>
                    <div className="text-[11.5px] text-[var(--ink-muted)] tabular-nums">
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
                            className="pressable flex items-center gap-2 text-[13px] py-1 cursor-pointer w-full text-left disabled:opacity-45 disabled:cursor-not-allowed"
                          >
                            {m.done ? <CheckCircle2 className="h-[18px] w-[18px] text-[var(--success)] shrink-0" strokeWidth={2.2} /> : <Circle className="h-[18px] w-[18px] text-[var(--secondary)] shrink-0" strokeWidth={1.9} />}
                            <span className={cn("break-words", m.done && "line-through text-[var(--ink-muted)]")}>{m.title}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="flex justify-end gap-1 pt-2 border-t border-[var(--line)]">
                    <Button size="icon" variant="ghost" className="h-8 w-8" disabled={!online} onClick={() => { setEditGoal(g); setGoalOpen(true); }} aria-label="Edit goal">
                      <Pencil className="h-4 w-4" strokeWidth={2} />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      loading={delGoal.isPending && delGoal.variables === g.id}
                      disabled={!online}
                      onClick={() => delGoal.mutate(g.id)}
                      aria-label="Delete goal"
                    >
                      <Trash2 className="h-4 w-4 text-[var(--danger)]" strokeWidth={2} />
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
