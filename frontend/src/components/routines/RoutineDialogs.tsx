import React, { useEffect, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import SlideCommit from "@/components/ui/SlideCommit";
import { Button, Field, Input, ModalSheet, Select, Textarea } from "@/components/ui/primitives";
import { WEEKDAYS } from "@/lib/format";
import { useTheme } from "@/lib/theme";
import type { Goal, Habit, Priority, Reminder, Routine, Task, TaskCategory } from "@/types/api";

function useDelayedClose(onClose: () => void, open: boolean) {
  const tRef = useRef<number>(0);
  useEffect(() => {
    if (!open && tRef.current) {
      window.clearTimeout(tRef.current);
      tRef.current = 0;
    }
    return () => {
      if (tRef.current) window.clearTimeout(tRef.current);
    };
  }, [open]);
  return (delay = 650) => {
    if (tRef.current) window.clearTimeout(tRef.current);
    tRef.current = window.setTimeout(() => {
      tRef.current = 0;
      onClose();
    }, delay);
  };
}

function CommitActions({
  label,
  doneLabel,
  errorLabel,
  handleColor,
  trackLight,
  trackDark,
  onConfirm,
  onDone,
  onClose,
}: {
  label: string;
  doneLabel: string;
  errorLabel: string;
  handleColor: string;
  trackLight: string;
  trackDark: string;
  onConfirm: () => Promise<unknown>;
  onDone: () => void;
  onClose: () => void;
}) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  return (
    <div className="space-y-2 pt-2">
      <SlideCommit
        label={label}
        doneLabel={doneLabel}
        errorLabel={errorLabel}
        handleColor={handleColor}
        trackColor={isDark ? trackDark : trackLight}
        labelColor={isDark ? "rgba(241,245,255,0.82)" : undefined}
        successColor={isDark ? "#10b981" : "#0ea371"}
        dangerColor={isDark ? "#f43f5e" : "#e03c48"}
        holdMs={950}
        onConfirm={onConfirm}
        onDone={onDone}
      />
      <div className="flex justify-center">
        <button
          type="button"
          onClick={onClose}
          className="text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] px-3 py-1.5 rounded-full cursor-pointer transition"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Task Dialog                                                                */
/* -------------------------------------------------------------------------- */
export function TaskDialog({
  open,
  onClose,
  initial,
  today,
  onSave,
  saving,
}: {
  open: boolean;
  onClose: () => void;
  initial: Task | null;
  today: string;
  onSave: (data: Record<string, unknown>) => Promise<unknown> | void;
  saving?: boolean;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [scheduledDate, setScheduledDate] = useState(today);
  const [startTime, setStartTime] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [category, setCategory] = useState<TaskCategory>("study");
  const [err, setErr] = useState("");
  const scheduleClose = useDelayedClose(onClose, open);

  useEffect(() => {
    if (!open) return;
    setTitle(initial?.title ?? "");
    setDescription(initial?.description ?? "");
    setScheduledDate(initial?.scheduled_date ?? today);
    setStartTime(initial?.start_time ?? "");
    setDueDate(initial?.due_date ?? "");
    setPriority(initial?.priority ?? "medium");
    setCategory(initial?.category ?? "study");
    setErr("");
  }, [open, initial, today]);

  const validateAndSave = async () => {
    if (!title.trim()) {
      setErr("Task title is required.");
      throw new Error("Task title is required.");
    }
    setErr("");
    return await onSave({
      title: title.trim(),
      description: description.trim(),
      scheduled_date: scheduledDate || today,
      start_time: startTime || null,
      due_date: dueDate || null,
      priority,
      category,
    });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!initial) return;
    validateAndSave().catch(() => {});
  };

  return (
    <ModalSheet open={open} onClose={onClose} title={initial ? "Edit Task" : "New Task"}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Title" error={err}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Revise Percentage formulas" />
        </Field>
        <Field label="Notes (optional)">
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Details, links, or checklist notes" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Scheduled Date">
            <Input type="date" value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)} />
          </Field>
          <Field label="Start Time">
            <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Due Date (optional)">
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
          <Field label="Priority">
            <Select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </Select>
          </Field>
        </div>
        <Field label="Category">
          <Select value={category} onChange={(e) => setCategory(e.target.value as TaskCategory)}>
            <option value="study">Study</option>
            <option value="work">Work</option>
            <option value="health">Health</option>
            <option value="personal">Personal</option>
            <option value="other">Other</option>
          </Select>
        </Field>
        {initial ? (
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save Changes"}</Button>
          </div>
        ) : (
          <CommitActions
            label="Slide to create task"
            doneLabel="Task created"
            errorLabel="Add a title first"
            handleColor="#2575fc"
            trackLight="rgba(37, 117, 252, 0.11)"
            trackDark="rgba(96, 165, 250, 0.16)"
            onConfirm={validateAndSave}
            onDone={() => scheduleClose(650)}
            onClose={onClose}
          />
        )}
      </form>
    </ModalSheet>
  );
}

/* -------------------------------------------------------------------------- */
/* Routine Dialog                                                             */
/* -------------------------------------------------------------------------- */
export function RoutineDialog({
  open,
  onClose,
  initial,
  onSave,
  saving,
}: {
  open: boolean;
  onClose: () => void;
  initial: Routine | null;
  onSave: (data: Record<string, unknown>) => Promise<unknown> | void;
  saving?: boolean;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [frequency, setFrequency] = useState<"daily" | "weekly" | "custom">("daily");
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [timeOfDay, setTimeOfDay] = useState("07:00");
  const [duration, setDuration] = useState(45);
  const [category, setCategory] = useState("study");
  const [items, setItems] = useState<string[]>([""]);
  const [err, setErr] = useState("");
  const scheduleClose = useDelayedClose(onClose, open);

  useEffect(() => {
    if (!open) return;
    setTitle(initial?.title ?? "");
    setDescription(initial?.description ?? "");
    setFrequency(initial?.frequency ?? "daily");
    setDays(initial?.days_of_week ?? [0, 1, 2, 3, 4, 5, 6]);
    setTimeOfDay(initial?.time_of_day ?? "07:00");
    setDuration(initial?.duration_minutes ?? 45);
    setCategory(initial?.category ?? "study");
    setItems(initial?.checklist_items?.length ? initial.checklist_items : [""]);
    setErr("");
  }, [open, initial]);

  const toggleDay = (d: number) => {
    setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort()));
  };

  const validateAndSave = async () => {
    if (!title.trim()) {
      setErr("Routine title is required.");
      throw new Error("Routine title is required.");
    }
    setErr("");
    return await onSave({
      title: title.trim(),
      description: description.trim(),
      frequency,
      days_of_week: frequency === "daily" ? [0, 1, 2, 3, 4, 5, 6] : days,
      time_of_day: timeOfDay,
      duration_minutes: Math.max(5, Number(duration) || 30),
      category,
      checklist_items: items.map((i) => i.trim()).filter(Boolean),
    });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!initial) return;
    validateAndSave().catch(() => {});
  };

  return (
    <ModalSheet open={open} onClose={onClose} title={initial ? "Edit Routine" : "New Routine"}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Routine Title" error={err}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Morning SSC Prep Block" />
        </Field>
        <div className="grid grid-cols-3 gap-2.5">
          <Field label="Frequency">
            <Select value={frequency} onChange={(e) => setFrequency(e.target.value as "daily" | "weekly" | "custom")}>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="custom">Custom</option>
            </Select>
          </Field>
          <Field label="Time">
            <Input type="time" value={timeOfDay} onChange={(e) => setTimeOfDay(e.target.value)} />
          </Field>
          <Field label="Minutes">
            <Input type="number" min={5} max={480} value={duration} onChange={(e) => setDuration(Number(e.target.value))} />
          </Field>
        </div>
        {frequency !== "daily" && (
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-[var(--ink-muted)]">Repeat Days</span>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((wd, idx) => (
                <button
                  key={wd}
                  type="button"
                  onClick={() => toggleDay(idx)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition ${
                    days.includes(idx)
                      ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                      : "bg-[var(--card)] text-[var(--ink-muted)] border-[var(--line-strong)]"
                  }`}
                >
                  {wd}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--ink-muted)]">Checklist Steps</span>
            <Button type="button" size="sm" variant="soft" onClick={() => setItems((p) => [...p, ""])}>
              <Plus className="h-3.5 w-3.5" /> Add step
            </Button>
          </div>
          {items.map((item, idx) => (
            <div key={idx} className="flex gap-2">
              <Input
                value={item}
                onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? e.target.value : x)))}
                placeholder={`Step ${idx + 1}`}
              />
              {items.length > 1 && (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() => setItems((p) => p.filter((_, i) => i !== idx))}
                  aria-label="Remove step"
                >
                  <Trash2 className="h-4 w-4 text-[var(--danger)]" />
                </Button>
              )}
            </div>
          ))}
        </div>
        {initial ? (
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save Routine"}</Button>
          </div>
        ) : (
          <CommitActions
            label="Slide to create routine"
            doneLabel="Routine created"
            errorLabel="Add a title first"
            handleColor="#6366f1"
            trackLight="rgba(99, 102, 241, 0.11)"
            trackDark="rgba(129, 140, 248, 0.16)"
            onConfirm={validateAndSave}
            onDone={() => scheduleClose(650)}
            onClose={onClose}
          />
        )}
      </form>
    </ModalSheet>
  );
}

/* -------------------------------------------------------------------------- */
/* Habit Dialog                                                               */
/* -------------------------------------------------------------------------- */
const HABIT_COLORS = ["#007aff", "#10b981", "#7c3aed", "#f59e0b", "#ec4899", "#0ea5e9"];

export function HabitDialog({
  open,
  onClose,
  initial,
  onSave,
  saving,
}: {
  open: boolean;
  onClose: () => void;
  initial: Habit | null;
  onSave: (data: Record<string, unknown>) => Promise<unknown> | void;
  saving?: boolean;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("study");
  const [targetPerWeek, setTargetPerWeek] = useState(7);
  const [color, setColor] = useState("#007aff");
  const [err, setErr] = useState("");
  const scheduleClose = useDelayedClose(onClose, open);

  useEffect(() => {
    if (!open) return;
    setName(initial?.name ?? "");
    setDescription(initial?.description ?? "");
    setCategory(initial?.category ?? "study");
    setTargetPerWeek(initial?.target_per_week ?? 7);
    setColor(initial?.color ?? "#007aff");
    setErr("");
  }, [open, initial]);

  const validateAndSave = async () => {
    if (!name.trim()) {
      setErr("Habit name is required.");
      throw new Error("Habit name is required.");
    }
    setErr("");
    return await onSave({ name: name.trim(), description: description.trim(), category, target_per_week: targetPerWeek, color });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!initial) return;
    validateAndSave().catch(() => {});
  };

  return (
    <ModalSheet open={open} onClose={onClose} title={initial ? "Edit Habit" : "New Habit"}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Habit Name" error={err}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., 30-min Vocabulary" />
        </Field>
        <Field label="Description (optional)">
          <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short cue or goal" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category">
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="study">Study</option>
              <option value="health">Health</option>
              <option value="mindset">Mindset</option>
              <option value="personal">Personal</option>
            </Select>
          </Field>
          <Field label="Target Days / Week" hint={targetPerWeek === 7 ? "Daily streak mode" : "Weekly streak mode"}>
            <Select value={String(targetPerWeek)} onChange={(e) => setTargetPerWeek(Number(e.target.value))}>
              {[7, 6, 5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>{n} {n === 7 ? "(Daily)" : "days/wk"}</option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="space-y-1.5">
          <span className="text-xs font-semibold text-[var(--ink-muted)]">Accent Color</span>
          <div className="flex gap-2">
            {HABIT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={`Select color ${c}`}
                className={`h-8 w-8 rounded-full cursor-pointer transition ${color === c ? "ring-2 ring-offset-2 ring-[var(--accent)] scale-110" : ""}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>
        {initial ? (
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save Habit"}</Button>
          </div>
        ) : (
          <CommitActions
            label="Slide to create habit"
            doneLabel="Habit created"
            errorLabel="Add a name first"
            handleColor="#0ea371"
            trackLight="rgba(14, 163, 113, 0.11)"
            trackDark="rgba(52, 211, 153, 0.16)"
            onConfirm={validateAndSave}
            onDone={() => scheduleClose(650)}
            onClose={onClose}
          />
        )}
      </form>
    </ModalSheet>
  );
}

/* -------------------------------------------------------------------------- */
/* Goal Dialog                                                                */
/* -------------------------------------------------------------------------- */
export function GoalDialog({
  open,
  onClose,
  initial,
  onSave,
  saving,
}: {
  open: boolean;
  onClose: () => void;
  initial: Goal | null;
  onSave: (data: Record<string, unknown>) => Promise<unknown> | void;
  saving?: boolean;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [horizon, setHorizon] = useState<"short_term" | "long_term">("short_term");
  const [targetValue, setTargetValue] = useState(100);
  const [currentValue, setCurrentValue] = useState(0);
  const [unit, setUnit] = useState("%");
  const [deadline, setDeadline] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [milestones, setMilestones] = useState<{ id: string; title: string; done: boolean }[]>([]);
  const [newMilestone, setNewMilestone] = useState("");
  const [err, setErr] = useState("");
  const scheduleClose = useDelayedClose(onClose, open);

  useEffect(() => {
    if (!open) return;
    setTitle(initial?.title ?? "");
    setDescription(initial?.description ?? "");
    setHorizon(initial?.horizon ?? "short_term");
    setTargetValue(initial?.target_value ?? 100);
    setCurrentValue(initial?.current_value ?? 0);
    setUnit(initial?.unit ?? "%");
    setDeadline(initial?.deadline ?? "");
    setPriority(initial?.priority ?? "medium");
    setMilestones(initial?.milestones ?? []);
    setNewMilestone("");
    setErr("");
  }, [open, initial]);

  const addMilestone = () => {
    if (!newMilestone.trim()) return;
    setMilestones((p) => [...p, { id: crypto.randomUUID().slice(0, 8), title: newMilestone.trim(), done: false }]);
    setNewMilestone("");
  };

  const validateAndSave = async () => {
    if (!title.trim()) {
      setErr("Goal title is required.");
      throw new Error("Goal title is required.");
    }
    setErr("");
    return await onSave({
      title: title.trim(),
      description: description.trim(),
      horizon,
      target_value: Math.max(1, Number(targetValue) || 100),
      current_value: Math.max(0, Number(currentValue) || 0),
      unit: unit.trim() || "%",
      deadline: deadline || null,
      priority,
      milestones,
    });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!initial) return;
    validateAndSave().catch(() => {});
  };

  return (
    <ModalSheet open={open} onClose={onClose} title={initial ? "Edit Goal" : "New Goal"}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Goal Title" error={err}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Score 160+ in SSC CGL Tier-I Mock" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Horizon">
            <Select value={horizon} onChange={(e) => setHorizon(e.target.value as "short_term" | "long_term")}>
              <option value="short_term">Short-term</option>
              <option value="long_term">Long-term</option>
            </Select>
          </Field>
          <Field label="Priority">
            <Select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          <Field label="Current">
            <Input type="number" min={0} value={currentValue} onChange={(e) => setCurrentValue(Number(e.target.value))} />
          </Field>
          <Field label="Target">
            <Input type="number" min={1} value={targetValue} onChange={(e) => setTargetValue(Number(e.target.value))} />
          </Field>
          <Field label="Unit">
            <Input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="%, mocks, hrs" />
          </Field>
        </div>
        <Field label="Target Date (optional)">
          <Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </Field>
        <div className="space-y-2">
          <span className="text-xs font-semibold text-[var(--ink-muted)]">Milestones</span>
          <div className="flex gap-2">
            <Input
              value={newMilestone}
              onChange={(e) => setNewMilestone(e.target.value)}
              placeholder="Add milestone..."
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addMilestone();
                }
              }}
            />
            <Button type="button" variant="soft" onClick={addMilestone}>Add</Button>
          </div>
          {milestones.map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-xl border border-[var(--line)]">
              <span className="truncate">{m.title}</span>
              <button
                type="button"
                onClick={() => setMilestones((p) => p.filter((x) => x.id !== m.id))}
                className="text-[var(--danger)] cursor-pointer"
                aria-label="Remove milestone"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
        {initial ? (
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save Goal"}</Button>
          </div>
        ) : (
          <CommitActions
            label="Slide to create goal"
            doneLabel="Goal created"
            errorLabel="Add a title first"
            handleColor="#f59e0b"
            trackLight="rgba(245, 158, 11, 0.13)"
            trackDark="rgba(251, 191, 36, 0.16)"
            onConfirm={validateAndSave}
            onDone={() => scheduleClose(650)}
            onClose={onClose}
          />
        )}
      </form>
    </ModalSheet>
  );
}

/* -------------------------------------------------------------------------- */
/* Reminder Dialog                                                            */
/* -------------------------------------------------------------------------- */
export function ReminderDialog({
  open,
  onClose,
  initial,
  onSave,
  saving,
}: {
  open: boolean;
  onClose: () => void;
  initial: Reminder | null;
  onSave: (data: Record<string, unknown>) => Promise<unknown> | void;
  saving?: boolean;
}) {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [when, setWhen] = useState("");
  const [repeatRule, setRepeatRule] = useState<"none" | "daily" | "weekly">("none");
  const [err, setErr] = useState("");
  const scheduleClose = useDelayedClose(onClose, open);

  useEffect(() => {
    if (!open) return;
    setTitle(initial?.title ?? "");
    setMessage(initial?.message ?? "");
    if (initial?.remind_at) {
      const d = new Date(initial.remind_at);
      const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      setWhen(local);
    } else {
      const d = new Date(Date.now() + 3600_000);
      const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      setWhen(local);
    }
    setRepeatRule(initial?.repeat_rule ?? "none");
    setErr("");
  }, [open, initial]);

  const validateAndSave = async () => {
    if (!title.trim()) {
      setErr("Reminder title is required.");
      throw new Error("Reminder title is required.");
    }
    if (!when) {
      setErr("Please pick a date and time.");
      throw new Error("Please pick a date and time.");
    }
    setErr("");
    return await onSave({
      title: title.trim(),
      message: message.trim(),
      remind_at: new Date(when).toISOString(),
      repeat_rule: repeatRule,
    });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!initial) return;
    validateAndSave().catch(() => {});
  };

  return (
    <ModalSheet open={open} onClose={onClose} title={initial ? "Edit Reminder" : "New Reminder"}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Title" error={err}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Take Daily Quiz" />
        </Field>
        <Field label="Message (optional)">
          <Input value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Extra note..." />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date & Time">
            <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          </Field>
          <Field label="Repeat">
            <Select value={repeatRule} onChange={(e) => setRepeatRule(e.target.value as "none" | "daily" | "weekly")}>
              <option value="none">Once</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
            </Select>
          </Field>
        </div>
        {initial ? (
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save Reminder"}</Button>
          </div>
        ) : (
          <CommitActions
            label="Slide to save reminder"
            doneLabel="Reminder saved"
            errorLabel="Add title & time"
            handleColor="#7c5dfa"
            trackLight="rgba(124, 93, 250, 0.12)"
            trackDark="rgba(167, 139, 250, 0.16)"
            onConfirm={validateAndSave}
            onDone={() => scheduleClose(650)}
            onClose={onClose}
          />
        )}
      </form>
    </ModalSheet>
  );
}
