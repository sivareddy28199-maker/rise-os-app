import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, ChevronLeft, ChevronRight, Repeat, Target } from "lucide-react";
import { Badge, Button, SurfaceCard } from "@/components/ui/primitives";
import { CalendarSkeleton, ErrorState, InlineError } from "@/components/ui/states";
import { api, ApiError } from "@/lib/api";
import { formatShortDate, WEEKDAYS } from "@/lib/format";
import { useOnlineStatus } from "@/lib/pwa";
import { cn } from "@/lib/utils";
import type { Goal, Task } from "@/types/api";

interface CalendarDay {
  tasks: Task[];
  goals: Goal[];
  routines: { id: string; title: string; time_of_day: string; category: string }[];
}

interface CalendarResponse {
  month: string;
  today: string;
  days: Record<string, CalendarDay>;
}

export function CalendarScheduleView() {
  const online = useOnlineStatus();
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["calendar", month],
    queryFn: () => api.get<CalendarResponse>(`/api/calendar?month=${month}`),
  });

  const shiftMonth = (delta: number) => {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  const gridCells = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    const first = new Date(y, m - 1, 1);
    const offset = (first.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(y, m, 0).getDate();
    const cells: (string | null)[] = Array(offset).fill(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(`${month}-${String(d).padStart(2, "0")}`);
    }
    return cells;
  }, [month]);

  const monthLabel = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  }, [month]);

  const activeDay = data?.days[selectedDate];

  if (error && !data) {
    return (
      <ErrorState
        offline={!online}
        title="Unable to load calendar"
        description={error instanceof ApiError ? error.detail : "Check your connection and try again."}
        onRetry={() => refetch()}
        retrying={isFetching}
      />
    );
  }

  return (
    <div className="space-y-3">
      {error && data && (
        <InlineError
          offline={!online}
          message={online ? "Couldn't refresh calendar — showing saved schedule." : "Offline — showing saved schedule."}
          onRetry={() => refetch()}
          retrying={isFetching}
        />
      )}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
      <SurfaceCard className="lg:col-span-3 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[var(--ink)]">{monthLabel}</h3>
          <div className="flex gap-1">
            <Button size="icon" variant="ghost" onClick={() => shiftMonth(-1)} aria-label="Previous month">
              <ChevronLeft className="h-4 w-4" strokeWidth={2} />
            </Button>
            <Button
              size="sm"
              variant="soft"
              onClick={() => {
                const t = data?.today || new Date().toISOString().slice(0, 10);
                setMonth(t.slice(0, 7));
                setSelectedDate(t);
              }}
            >
              Today
            </Button>
            <Button size="icon" variant="ghost" onClick={() => shiftMonth(1)} aria-label="Next month">
              <ChevronRight className="h-4 w-4" strokeWidth={2} />
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[var(--ink-muted)]">
          {WEEKDAYS.map((w) => (
            <div key={w} className="py-1">{w}</div>
          ))}
        </div>

        {isLoading ? (
          <CalendarSkeleton />
        ) : (
          <div className="grid grid-cols-7 gap-1">
            {gridCells.map((iso, i) => {
              if (!iso) return <div key={`empty-${i}`} />;
              const info = data?.days[iso];
              const isToday = iso === data?.today;
              const isSel = iso === selectedDate;
              const hasTask = Boolean(info?.tasks.length);
              const hasGoal = Boolean(info?.goals.length);
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setSelectedDate(iso)}
                  className={cn(
                    "pressable min-h-[46px] rounded-[14px] flex flex-col items-center justify-center gap-1 transition cursor-pointer border",
                    isSel
                      ? "bg-[var(--primary)] text-[var(--on-primary)] border-[var(--primary)] font-bold shadow-[var(--card-shadow)]"
                      : isToday
                      ? "bg-[var(--secondary-container)]/75 text-[var(--on-secondary-container)] border-[var(--secondary)]/30 font-bold"
                      : "border-transparent hover:bg-[var(--card-hover)] text-[var(--ink)]"
                  )}
                >
                  <span className="text-xs tabular-nums">{Number(iso.slice(8))}</span>
                  <div className="flex gap-0.5 h-1.5">
                    {hasTask && <span className={cn("h-1.5 w-1.5 rounded-full", isSel ? "bg-[var(--brand-pink)]" : "bg-[var(--brand-muted-blue)]")} />}
                    {hasGoal && <span className={cn("h-1.5 w-1.5 rounded-full", isSel ? "bg-white/80" : "bg-[var(--brand-pink)]")} />}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </SurfaceCard>

      <SurfaceCard className="lg:col-span-2 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[var(--ink)] truncate">
            {formatShortDate(selectedDate)}
          </h3>
          {selectedDate === data?.today && <Badge tone="accent">Today</Badge>}
        </div>

        {!activeDay ||
        (!activeDay.tasks.length && !activeDay.goals.length && !activeDay.routines.length) ? (
          <p className="text-xs text-[var(--ink-muted)] py-4 text-left">
            Nothing scheduled.
          </p>
        ) : (
          <div className="space-y-3">
            {activeDay.tasks.map((t) => (
              <div key={t.id} className="flex items-start gap-2.5 p-2.5 rounded-xl border border-[var(--line)]">
                <CheckCircle2
                  strokeWidth={2}
                  className={cn(
                    "h-4 w-4 mt-0.5 shrink-0",
                    t.status === "completed" ? "text-[var(--success)]" : "text-[var(--ink-muted)]"
                  )}
                />
                <div className="min-w-0 text-left">
                  <div className="text-xs font-semibold text-[var(--ink)] break-words">{t.title}</div>
                  <div className="text-[11px] text-[var(--ink-muted)]">
                    Task{t.start_time ? ` • ${t.start_time}` : ""} • {t.priority}
                  </div>
                </div>
              </div>
            ))}
            {activeDay.routines.map((r) => (
              <div key={r.id} className="flex items-start gap-2.5 p-2.5 rounded-xl border border-[var(--line)]">
                <Repeat strokeWidth={2} className="h-4 w-4 mt-0.5 text-[var(--ink-muted)] shrink-0" />
                <div className="min-w-0 text-left">
                  <div className="text-xs font-semibold text-[var(--ink)] break-words">{r.title}</div>
                  <div className="text-[11px] text-[var(--ink-muted)]">Routine • {r.time_of_day}</div>
                </div>
              </div>
            ))}
            {activeDay.goals.map((g) => (
              <div key={g.id} className="flex items-start gap-2.5 p-2.5 rounded-xl border border-[var(--line)]">
                <Target strokeWidth={2} className="h-4 w-4 mt-0.5 text-[var(--ink-muted)] shrink-0" />
                <div className="min-w-0 text-left">
                  <div className="text-xs font-semibold text-[var(--ink)] break-words">{g.title}</div>
                  <div className="text-[11px] font-normal tabular-nums text-[var(--ink-muted)]">Goal • {g.progress_pct}%</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>
      </div>
    </div>
  );
}
