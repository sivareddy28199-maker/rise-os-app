import React, { useCallback, useMemo, useState } from "react";
import { Reorder, useDragControls, useReducedMotion } from "motion/react";
import { Clock, Flame, Pencil, Trash2 } from "lucide-react";
import {
  AnimatedCheckmark,
  DragHandle,
  NumberOdometer,
  SwipeActionRow,
} from "@/components/ui/motion";
import { Badge, Button, SurfaceCard } from "@/components/ui/primitives";
import { formatShortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Goal, Habit, Task } from "@/types/api";

/* -------------------------------------------------------------------------- */
/* Persisted Client Order Hook (non-destructive overlay on server order)      */
/* -------------------------------------------------------------------------- */
export function usePersistedOrder<T extends { id: string }>(
  storageKey: string,
  items: T[]
): [T[], (next: T[]) => void] {
  const [ids, setIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const ordered = useMemo(() => {
    if (!ids.length) return items;
    const rank = new Map(ids.map((id, idx) => [id, idx]));
    return [...items].sort((a, b) => {
      const ra = rank.has(a.id) ? rank.get(a.id)! : Number.MAX_SAFE_INTEGER;
      const rb = rank.has(b.id) ? rank.get(b.id)! : Number.MAX_SAFE_INTEGER;
      return ra - rb;
    });
  }, [items, ids]);

  const setOrdered = useCallback(
    (next: T[]) => {
      const nextIds = next.map((i) => i.id);
      setIds(nextIds);
      try {
        localStorage.setItem(storageKey, JSON.stringify(nextIds));
      } catch {
        // ignore storage quota errors
      }
    },
    [storageKey]
  );

  return [ordered, setOrdered];
}

/* -------------------------------------------------------------------------- */
/* Reorderable, Swipeable Task Row                                            */
/* -------------------------------------------------------------------------- */
export function ReorderableTaskItem({
  task: t,
  online,
  busy,
  deleting,
  onToggle,
  onEdit,
  onDelete,
}: {
  task: Task;
  online: boolean;
  busy: boolean;
  deleting: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const controls = useDragControls();
  const reduced = useReducedMotion();
  const isDone = t.status === "completed";

  return (
    <Reorder.Item
      value={t}
      id={t.id}
      dragListener={false}
      dragControls={controls}
      layout={reduced ? undefined : "position"}
      initial={reduced ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={
        reduced
          ? { opacity: 0 }
          : {
              opacity: 0,
              height: 0,
              scale: 0.96,
              overflow: "hidden",
              transition: { height: { duration: 0.24 }, opacity: { duration: 0.16 } },
            }
      }
      whileDrag={
        reduced
          ? undefined
          : {
              scale: 1.022,
              zIndex: 30,
              boxShadow: "0 18px 38px rgba(36, 36, 36, 0.18), 0 0 0 1.5px rgba(255, 181, 71, 0.65)",
            }
      }
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="relative rounded-[14px] list-none"
    >
      <SwipeActionRow
        radiusClass="rounded-[14px]"
        completed={isDone}
        disabled={busy || !online}
        onComplete={onToggle}
        onEdit={onEdit}
        onDelete={onDelete}
      >
        <div
          className={cn(
            "px-2.5 py-2.5 flex items-start gap-2.5 hover:bg-[var(--card-hover)] rounded-[14px] transition-colors",
            busy && "opacity-60"
          )}
        >
          <DragHandle
            onPointerDown={(e) => controls.start(e)}
            label={`Reorder ${t.title}`}
            className="mt-0.5"
          />

          <button
            type="button"
            disabled={busy || !online}
            onClick={onToggle}
            aria-label={`Toggle ${t.title}`}
            className="pressable shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed mt-1"
          >
            <AnimatedCheckmark checked={isDone} size={22} />
          </button>

          <div className="min-w-0 flex-1 text-left">
            <div
              className={cn(
                "text-[14.5px] font-semibold leading-snug text-[var(--ink)] break-words transition-colors",
                isDone && "line-through text-[var(--ink-muted)]"
              )}
            >
              {t.title}
            </div>
            {t.description && (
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
              {t.due_date && (
                <span className="text-[var(--ink-subtle)]">
                  Due {formatShortDate(t.due_date)}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {t.priority === "high" && <Badge tone="warning">High</Badge>}
            {t.priority === "medium" && <Badge tone="accent">Med</Badge>}
            {t.priority === "low" && <Badge tone="neutral">Low</Badge>}
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 hidden sm:inline-flex"
              disabled={busy || !online}
              onClick={onEdit}
              aria-label="Edit task"
            >
              <Pencil className="h-3.5 w-3.5" strokeWidth={2} />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 hidden sm:inline-flex"
              loading={deleting}
              disabled={busy || !online}
              onClick={onDelete}
              aria-label="Delete task"
            >
              <Trash2 className="h-3.5 w-3.5 text-[var(--danger)]" strokeWidth={2} />
            </Button>
          </div>
        </div>
      </SwipeActionRow>
    </Reorder.Item>
  );
}

/* -------------------------------------------------------------------------- */
/* Reorderable, Swipeable Habit Card                                          */
/* -------------------------------------------------------------------------- */
export function ReorderableHabitItem({
  habit: h,
  online,
  busy,
  deleting,
  onToggleToday,
  onToggleDate,
  onEdit,
  onDelete,
}: {
  habit: Habit;
  online: boolean;
  busy: boolean;
  deleting: boolean;
  onToggleToday: () => void;
  onToggleDate: (date: string) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const controls = useDragControls();
  const reduced = useReducedMotion();

  return (
    <Reorder.Item
      value={h}
      id={h.id}
      dragListener={false}
      dragControls={controls}
      layout={reduced ? undefined : "position"}
      initial={reduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={
        reduced
          ? { opacity: 0 }
          : {
              opacity: 0,
              height: 0,
              scale: 0.96,
              marginBottom: 0,
              overflow: "hidden",
              transition: { height: { duration: 0.25 }, opacity: { duration: 0.16 } },
            }
      }
      whileDrag={
        reduced
          ? undefined
          : {
              scale: 1.02,
              zIndex: 30,
              boxShadow: "0 20px 42px rgba(36, 36, 36, 0.2), 0 0 0 1.5px rgba(255, 181, 71, 0.65)",
            }
      }
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-[20px] list-none"
    >
      <SwipeActionRow
        radiusClass="rounded-[20px]"
        completed={h.completed_today}
        disabled={busy || !online}
        onComplete={onToggleToday}
        onEdit={onEdit}
        onDelete={onDelete}
      >
        <SurfaceCard className={cn("space-y-3 p-4 rounded-[20px]", busy && "opacity-70")}>
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <DragHandle
                onPointerDown={(e) => controls.start(e)}
                label={`Reorder ${h.name}`}
                className="mt-1"
              />
              <button
                type="button"
                disabled={!online || busy}
                onClick={onToggleToday}
                aria-label={`Toggle ${h.name}`}
                className="pressable shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed mt-0.5"
              >
                <AnimatedCheckmark checked={h.completed_today} size={38} variant="rounded" />
              </button>
              <div className="min-w-0 text-left">
                <div className="text-[15px] font-semibold text-[var(--ink)] break-words">
                  {h.name}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[12px] font-normal text-[var(--ink-muted)] tabular-nums">
                  <span className="inline-flex items-center gap-1 font-semibold text-[var(--accent-text)]">
                    <Flame className="h-3.5 w-3.5 fill-[#ffb547] text-[#e07a16]" strokeWidth={2} />
                    <NumberOdometer value={h.current_streak} duration={0.45} /> {h.streak_unit}
                  </span>
                  <span>Best {h.longest_streak} {h.streak_unit}</span>
                  <span>• {h.target_per_week}/wk</span>
                </div>
              </div>
            </div>
            <div className="flex gap-1 shrink-0">
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8 hidden sm:inline-flex"
                disabled={!online || busy}
                onClick={onEdit}
                aria-label="Edit habit"
              >
                <Pencil className="h-4 w-4" strokeWidth={2} />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8 hidden sm:inline-flex"
                loading={deleting}
                disabled={!online || busy}
                onClick={onDelete}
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
                  disabled={!online || busy}
                  title={`${formatShortDate(cell.date)}${cell.completed ? " (Done)" : ""}`}
                  onClick={() => onToggleDate(cell.date)}
                  className="pressable h-4 rounded-[5px] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                  style={{
                    backgroundColor: cell.completed ? "var(--primary)" : "var(--surface-highest)",
                  }}
                />
              ))}
            </div>
          )}
        </SurfaceCard>
      </SwipeActionRow>
    </Reorder.Item>
  );
}

/* -------------------------------------------------------------------------- */
/* Reorderable, Swipeable Goal Card                                           */
/* -------------------------------------------------------------------------- */
export function ReorderableGoalItem({
  goal: g,
  index,
  online,
  deleting,
  milestoneBusy,
  onToggleMilestone,
  onEdit,
  onDelete,
}: {
  goal: Goal;
  index: number;
  online: boolean;
  deleting: boolean;
  milestoneBusy: boolean;
  onToggleMilestone: (mid: string) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const controls = useDragControls();
  const reduced = useReducedMotion();

  return (
    <Reorder.Item
      value={g}
      id={g.id}
      dragListener={false}
      dragControls={controls}
      layout={reduced ? undefined : "position"}
      initial={reduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={
        reduced
          ? { opacity: 0 }
          : {
              opacity: 0,
              height: 0,
              scale: 0.96,
              overflow: "hidden",
              transition: { height: { duration: 0.25 }, opacity: { duration: 0.16 } },
            }
      }
      whileDrag={
        reduced
          ? undefined
          : {
              scale: 1.02,
              zIndex: 30,
              boxShadow: "0 20px 42px rgba(36, 36, 36, 0.2), 0 0 0 1.5px rgba(255, 181, 71, 0.65)",
            }
      }
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-[20px] list-none"
    >
      <SwipeActionRow
        radiusClass="rounded-[20px]"
        disabled={!online}
        onEdit={onEdit}
        onDelete={onDelete}
      >
        <SurfaceCard className="space-y-3 p-4 text-left rounded-[20px]">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <DragHandle
                onPointerDown={(e) => controls.start(e)}
                label={`Reorder ${g.title}`}
              />
              <div className="min-w-0">
                <h3 className="text-[15px] font-semibold text-[var(--ink)] break-words">
                  {g.title}
                </h3>
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  <Badge tone={g.status === "completed" ? "success" : "accent"}>
                    {g.status}
                  </Badge>
                  <Badge tone="neutral">
                    {g.horizon === "short_term" ? "Short-term" : "Long-term"}
                  </Badge>
                  {g.deadline && (
                    <span className="text-[11px] text-[var(--ink-muted)]">
                      Due {formatShortDate(g.deadline)}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <span
              className={cn(
                "px-2.5 py-0.5 rounded-full font-mono text-[11px] font-semibold tabular-nums shrink-0",
                index % 2 === 0
                  ? "bg-[var(--primary)] text-[var(--on-primary)]"
                  : "bg-[#242424] text-[#f5f1e8] dark:bg-[#f5f1e8] dark:text-[#242424]"
              )}
            >
              <NumberOdometer value={g.progress_pct} suffix="%" duration={0.45} />
            </span>
          </div>

          <div className="space-y-1">
            <div className="h-2 rounded-full bg-[var(--surface-highest)] overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-500",
                  index % 2 === 0 ? "bg-[var(--primary)]" : "bg-[#242424] dark:bg-[#c7c1b4]"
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
                    disabled={!online || milestoneBusy}
                    onClick={() => onToggleMilestone(m.id)}
                    className="pressable flex items-center gap-2.5 text-[13px] py-1 cursor-pointer w-full text-left disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <AnimatedCheckmark checked={m.done} size={20} />
                    <span className={cn("break-words", m.done && "line-through text-[var(--ink-muted)]")}>
                      {m.title}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="hidden sm:flex justify-end gap-1 pt-2 border-t border-[var(--line)]">
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              disabled={!online}
              onClick={onEdit}
              aria-label="Edit goal"
            >
              <Pencil className="h-4 w-4" strokeWidth={2} />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              loading={deleting}
              disabled={!online}
              onClick={onDelete}
              aria-label="Delete goal"
            >
              <Trash2 className="h-4 w-4 text-[var(--danger)]" strokeWidth={2} />
            </Button>
          </div>
        </SurfaceCard>
      </SwipeActionRow>
    </Reorder.Item>
  );
}
