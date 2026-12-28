import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Info, Loader2, RefreshCw, WifiOff } from "lucide-react";
import { Button, Skeleton, SurfaceCard } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/* Error State (full card with readable message & retry recovery action)      */
/* -------------------------------------------------------------------------- */
export function ErrorState({
  title = "Couldn't load this view",
  description = "Check your connection and try again.",
  onRetry,
  retrying = false,
  retryLabel = "Retry",
  offline = false,
  secondaryAction,
  className,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  retrying?: boolean;
  retryLabel?: string;
  offline?: boolean;
  secondaryAction?: React.ReactNode;
  className?: string;
}) {
  const Icon = offline ? WifiOff : AlertCircle;
  return (
    <div
      role="alert"
      className={cn(
        "surface-card rounded-[20px] p-5 text-left flex flex-col items-start gap-3 border",
        offline ? "border-[var(--warning)]/35" : "border-[var(--danger)]/30",
        className
      )}
    >
      <div
        className={cn(
          "h-10 w-10 rounded-xl flex items-center justify-center shrink-0",
          offline
            ? "bg-[var(--warning-soft)] text-[var(--warning)]"
            : "bg-[var(--danger-soft)] text-[var(--danger)]"
        )}
      >
        <Icon className="h-5 w-5" strokeWidth={2} />
      </div>
      <div className="space-y-1 max-w-md">
        <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--ink)]">{title}</h3>
        <p className="text-[13px] font-normal text-[var(--ink-muted)] leading-snug break-words">
          {offline ? "You're offline. Reconnect to load fresh data." : description}
        </p>
      </div>
      {(onRetry || secondaryAction) && (
        <div className="flex flex-wrap items-center gap-2">
          {onRetry && (
            <Button
              size="sm"
              variant="secondary"
              onClick={onRetry}
              loading={retrying}
              disabled={retrying}
            >
              {!retrying && <RefreshCw className="h-4 w-4" strokeWidth={2} />}
              {retrying ? "Retrying…" : retryLabel}
            </Button>
          )}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Inline Error Banner (keeps cached content visible while offering retry)    */
/* -------------------------------------------------------------------------- */
export function InlineError({
  message,
  onRetry,
  retrying = false,
  onDismiss,
  offline = false,
  className,
}: {
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
  onDismiss?: () => void;
  offline?: boolean;
  className?: string;
}) {
  const Icon = offline ? WifiOff : AlertCircle;
  return (
    <div
      role="alert"
      className={cn(
        "rounded-[16px] border px-3.5 py-2.5 flex items-start justify-between gap-3 text-left text-xs",
        offline
          ? "bg-[var(--warning-soft)] border-[var(--warning)]/30 text-[var(--warning)]"
          : "bg-[var(--danger-soft)] border-[var(--danger)]/30 text-[var(--danger)]",
        className
      )}
    >
      <div className="flex items-start gap-2 min-w-0">
        <Icon className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={2} />
        <span className="font-medium leading-snug break-words">{message}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            disabled={retrying}
            className="pressable inline-flex items-center gap-1 font-semibold underline-offset-2 hover:underline cursor-pointer disabled:opacity-50"
          >
            {retrying ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} />
            )}
            <span>Retry</span>
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="pressable font-semibold opacity-80 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Disabled Reason Hint                                                       */
/* -------------------------------------------------------------------------- */
export function DisabledHint({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p className={cn("flex items-center gap-1.5 text-[11.5px] font-normal text-[var(--ink-subtle)] text-left", className)}>
      <Info className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
      <span>{children}</span>
    </p>
  );
}

/* -------------------------------------------------------------------------- */
/* Inline Success Flash Banner & Hook                                         */
/* -------------------------------------------------------------------------- */
export function useSavedFlash(durationMs = 2000) {
  const [savedLabel, setSavedLabel] = useState<string | null>(null);
  const timerRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const trigger = (label = "Saved") => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setSavedLabel(label);
    timerRef.current = window.setTimeout(() => setSavedLabel(null), durationMs);
  };

  const clear = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setSavedLabel(null);
  };

  return { savedLabel, isSaved: Boolean(savedLabel), trigger, clear };
}

export function SuccessNotice({
  message,
  className,
}: {
  message: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        "rounded-[14px] border border-[var(--success)]/30 bg-[var(--success-soft)] px-3.5 py-2 flex items-center gap-2 text-xs font-medium text-[var(--success)] text-left",
        className
      )}
    >
      <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={2} />
      <span>{message}</span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Subtle Refreshing Indicator (non-blocking during background refetch)       */
/* -------------------------------------------------------------------------- */
export function SyncingPill({ label = "Syncing…" }: { label?: string }) {
  return (
    <span
      role="status"
      className="inline-flex items-center gap-1.5 rounded-full bg-[var(--card-solid)] border border-[var(--line)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-muted)] shrink-0"
    >
      <Loader2 className="h-3 w-3 animate-spin text-[var(--accent)]" strokeWidth={2.2} />
      <span>{label}</span>
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Layout-Matching Skeletons                                                  */
/* -------------------------------------------------------------------------- */
export function ShellSkeleton() {
  return (
    <div className="min-h-[100dvh] flex flex-col lg:flex-row pt-safe px-safe" aria-busy="true" aria-label="Loading Rise OS">
      <div className="hidden lg:flex fixed left-4 top-4 bottom-4 w-[232px] surface-card rounded-[20px] p-4 flex-col gap-3">
        <Skeleton className="h-10 w-36 rounded-xl" />
        <div className="space-y-2 mt-4 flex-1">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-12 w-full rounded-xl" />
      </div>
      <div className="flex-1 lg:pl-[264px] w-full max-w-[1040px] mx-auto px-3 sm:px-5 lg:pr-6 pt-4 pb-24">
        <HomeSkeleton />
      </div>
    </div>
  );
}

export function HomeSkeleton() {
  return (
    <div className="flex flex-col gap-4 sm:gap-5" aria-busy="true" aria-label="Loading dashboard">
      {/* Score card skeleton */}
      <SurfaceCard className="p-4 sm:p-5 rounded-[24px] flex items-center gap-4 sm:gap-6">
        <Skeleton className="h-[112px] w-[112px] rounded-full shrink-0" />
        <div className="w-px self-stretch bg-[var(--line)] shrink-0" />
        <div className="flex-1 space-y-2.5 min-w-0">
          <Skeleton className="h-4 w-36 rounded-lg" />
          <Skeleton className="h-5 w-24 rounded-full" />
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-3 w-28 rounded-lg" />
        </div>
      </SurfaceCard>

      {/* 4-column metrics skeleton */}
      <div className="grid grid-cols-4 gap-2 sm:gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <SurfaceCard key={i} className="p-3 rounded-[18px] flex flex-col items-center gap-2">
            <Skeleton className="h-5 w-5 rounded-full" />
            <Skeleton className="h-3 w-10 rounded-md" />
            <Skeleton className="h-4 w-12 rounded-md" />
            <Skeleton className="h-1.5 w-full rounded-full" />
          </SurfaceCard>
        ))}
      </div>

      {/* Next Task skeleton */}
      <SurfaceCard className="p-4 rounded-[22px] flex items-center gap-3.5">
        <Skeleton className="h-12 w-12 rounded-full shrink-0" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-24 rounded-full" />
          <Skeleton className="h-4 w-44 rounded-lg" />
          <Skeleton className="h-3 w-28 rounded-md" />
        </div>
        <Skeleton className="h-9 w-9 rounded-full shrink-0" />
      </SurfaceCard>

      {/* Deep Work skeleton */}
      <SurfaceCard className="p-4 sm:p-5 rounded-[22px] flex items-center justify-between gap-4">
        <div className="space-y-3 flex-1">
          <Skeleton className="h-4 w-36 rounded-lg" />
          <Skeleton className="h-3 w-28 rounded-md" />
          <Skeleton className="h-10 w-32 rounded-full" />
        </div>
        <Skeleton className="h-16 w-24 rounded-2xl shrink-0" />
      </SurfaceCard>

      {/* Bottom 2-column skeleton */}
      <div className="grid grid-cols-12 gap-3">
        <SurfaceCard className="col-span-7 p-4 rounded-[22px] space-y-3">
          <Skeleton className="h-4 w-28 rounded-lg" />
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </SurfaceCard>
        <SurfaceCard className="col-span-5 p-4 rounded-[22px] space-y-2.5">
          <Skeleton className="h-8 w-8 rounded-full" />
          <Skeleton className="h-6 w-20 rounded-lg" />
          <Skeleton className="h-3 w-16 rounded-md" />
        </SurfaceCard>
      </div>
    </div>
  );
}

export function RoutinesListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <SurfaceCard className="p-2" aria-busy="true" aria-label="Loading items">
      <div className="divide-y divide-[var(--line)]">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="p-3 flex items-start gap-3">
            <Skeleton className="h-6 w-6 rounded-full shrink-0 mt-0.5" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-3/4 rounded-lg" />
              <div className="flex gap-2">
                <Skeleton className="h-5 w-14 rounded-full" />
                <Skeleton className="h-5 w-16 rounded-full" />
                <Skeleton className="h-5 w-20 rounded-full" />
              </div>
            </div>
            <Skeleton className="h-8 w-8 rounded-full shrink-0" />
          </div>
        ))}
      </div>
    </SurfaceCard>
  );
}

export function CardGridSkeleton({ cards = 4 }: { cards?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3" aria-busy="true" aria-label="Loading cards">
      {Array.from({ length: cards }).map((_, i) => (
        <SurfaceCard key={i} className="p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-2 flex-1">
              <Skeleton className="h-4 w-2/3 rounded-lg" />
              <Skeleton className="h-3 w-1/2 rounded-md" />
            </div>
            <Skeleton className="h-6 w-12 rounded-full" />
          </div>
          <Skeleton className="h-2 w-full rounded-full" />
          <Skeleton className="h-3 w-5/6 rounded-md" />
        </SurfaceCard>
      ))}
    </div>
  );
}

export function LearnSubjectsSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3" aria-busy="true" aria-label="Loading subjects">
      {Array.from({ length: 4 }).map((_, i) => (
        <SurfaceCard key={i} className="p-4 space-y-3">
          <div className="flex items-center gap-3">
            <Skeleton className="h-10 w-10 rounded-xl shrink-0" />
            <div className="space-y-1.5 flex-1">
              <Skeleton className="h-4 w-2/3 rounded-lg" />
              <Skeleton className="h-3 w-1/2 rounded-md" />
            </div>
          </div>
          <div className="space-y-2 pt-1">
            {Array.from({ length: 3 }).map((_, j) => (
              <div key={j} className="flex items-center justify-between gap-2 py-1">
                <Skeleton className="h-3.5 w-3/5 rounded-md" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
            ))}
          </div>
        </SurfaceCard>
      ))}
    </div>
  );
}

export function CalendarSkeleton() {
  return (
    <div className="grid grid-cols-7 gap-1.5" aria-busy="true" aria-label="Loading calendar">
      {Array.from({ length: 35 }).map((_, i) => (
        <Skeleton key={i} className="h-[46px] w-full rounded-xl" />
      ))}
    </div>
  );
}

export function ProgressSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading analytics">
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-7 w-32 rounded-xl" />
          <Skeleton className="h-4 w-28 rounded-lg" />
        </div>
        <Skeleton className="h-10 w-10 rounded-full" />
      </div>
      <div className="flex gap-1.5">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-9 w-20 rounded-full" />
        ))}
      </div>
      <SurfaceCard className="p-4 space-y-3">
        <Skeleton className="h-4 w-28 rounded-lg" />
        <Skeleton className="h-8 w-24 rounded-lg" />
        <Skeleton className="h-32 w-full rounded-xl" />
      </SurfaceCard>
      <div className="grid grid-cols-3 gap-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <SurfaceCard key={i} className="p-3.5 space-y-2">
            <Skeleton className="h-3.5 w-12 rounded-md" />
            <Skeleton className="h-6 w-14 rounded-lg" />
            <Skeleton className="h-3 w-10 rounded-md" />
          </SurfaceCard>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <SurfaceCard className="p-4 space-y-3">
          <Skeleton className="h-4 w-36 rounded-lg" />
          <Skeleton className="h-36 w-full rounded-xl" />
        </SurfaceCard>
        <SurfaceCard className="p-4 space-y-3">
          <Skeleton className="h-4 w-36 rounded-lg" />
          <Skeleton className="h-36 w-full rounded-xl" />
        </SurfaceCard>
      </div>
    </div>
  );
}

export function ChatMessagesSkeleton() {
  return (
    <div className="space-y-4 pt-2" aria-busy="true" aria-label="Loading conversation">
      <Skeleton className="h-6 w-36 rounded-full" />
      <div className="flex justify-end">
        <Skeleton className="h-12 w-2/3 rounded-[20px]" />
      </div>
      <div className="space-y-2 max-w-[85%]">
        <Skeleton className="h-5 w-16 rounded-full" />
        <Skeleton className="h-24 w-full rounded-[20px]" />
      </div>
      <div className="flex justify-end">
        <Skeleton className="h-10 w-1/2 rounded-[20px]" />
      </div>
    </div>
  );
}

export function QuizSkeleton() {
  return (
    <div className="space-y-4 max-w-4xl mx-auto" aria-busy="true" aria-label="Loading quiz">
      <SurfaceCard className="p-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-9 w-9 rounded-full" />
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-32 rounded-lg" />
            <Skeleton className="h-3 w-24 rounded-md" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-16 rounded-xl" />
          <Skeleton className="h-9 w-16 rounded-full" />
        </div>
      </SurfaceCard>
      <SurfaceCard className="p-5 space-y-4">
        <div className="flex justify-between gap-2">
          <Skeleton className="h-5 w-28 rounded-full" />
          <Skeleton className="h-8 w-20 rounded-full" />
        </div>
        <Skeleton className="h-6 w-full rounded-lg" />
        <Skeleton className="h-6 w-3/4 rounded-lg" />
        <div className="space-y-2.5 pt-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[52px] w-full rounded-[16px]" />
          ))}
        </div>
      </SurfaceCard>
    </div>
  );
}
