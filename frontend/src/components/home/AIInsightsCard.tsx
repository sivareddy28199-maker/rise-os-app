import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, Check, ChevronRight, RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import { useOnlineStatus } from "@/lib/pwa";
import { cn } from "@/lib/utils";
import type { HomeInsight, HomeInsightsResponse } from "@/types/api";

function categoryBadgeStyle(insight: HomeInsight): string {
  if (insight.tone === "positive") {
    return "bg-[var(--success-soft)] text-[var(--on-success-soft)]";
  }
  if (insight.tone === "attention") {
    return "bg-[var(--accent-soft)] text-[var(--accent-text)]";
  }
  return "bg-[var(--card-inset)] text-[var(--ink-muted)]";
}

export function AIInsightsCard() {
  const online = useOnlineStatus();
  const qc = useQueryClient();
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);

  const insightsQ = useQuery({
    queryKey: ["home-ai-insights"],
    queryFn: () =>
      api.get<HomeInsightsResponse>(
        `/api/intelligence/home-insights?auto=${online ? "true" : "false"}`
      ),
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const refresh = useMutation({
    mutationFn: () =>
      api.post<HomeInsightsResponse>("/api/intelligence/home-insights/refresh"),
    onSuccess: (res) => {
      qc.setQueryData(["home-ai-insights"], res);
      setIndex(0);
      if (res.insights.length > 0) {
        toast.success("AI insights updated.");
      }
    },
    onError: (e: Error) => {
      toast.error(
        e instanceof ApiError ? e.detail : "Could not refresh AI insights."
      );
    },
  });

  const data = insightsQ.data;
  const insights = data?.insights ?? [];
  const safeIndex = insights.length > 0 ? index % insights.length : 0;
  const active = insights[safeIndex] ?? null;

  useEffect(() => {
    if (index >= insights.length && insights.length > 0) {
      setIndex(0);
    }
  }, [index, insights.length]);

  const canRefresh = Boolean(online && data?.configured && !data?.needs_data);

  const handleNext = () => {
    if (insights.length <= 1) return;
    setIndex((prev) => (prev + 1) % insights.length);
  };

  return (
    <section
      aria-label="AI Insights"
      className={cn(
        "rise-enter rise-enter-2 relative overflow-hidden rounded-[22px]",
        "border border-[#ffb547]/35 dark:border-[#ffb547]/25",
        "bg-gradient-to-br from-[#fffdf8] via-[#fff9ee] to-[#f4ead6]",
        "dark:from-[#26231e] dark:via-[#221f1a] dark:to-[#1b1814]",
        "shadow-[0_6px_24px_-12px_rgba(36,36,36,0.14)] dark:shadow-[0_8px_28px_-14px_rgba(0,0,0,0.45)]",
        "px-4 py-3.5 sm:px-5 sm:py-4 text-left"
      )}
    >
      {/* Subtle editorial left accent bar */}
      <span
        aria-hidden="true"
        className="absolute left-0 top-3.5 bottom-3.5 w-[3px] rounded-r-full bg-[#ffb547]"
      />

      {/* Header row */}
      <div className="flex items-center justify-between gap-2.5 pl-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#ffb547]/20 dark:bg-[#ffb547]/15 text-[#945600] dark:text-[#ffb547] shrink-0">
            <Sparkles className="h-[15px] w-[15px]" strokeWidth={2.2} />
          </span>
          <h2 className="font-display text-[14.5px] sm:text-[15.5px] font-bold tracking-[-0.015em] text-[var(--ink)] truncate">
            AI Insights
          </h2>
          {active && (
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={`cat-${safeIndex}-${active.category}`}
                initial={reduced ? false : { opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? undefined : { opacity: 0, y: -3 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className={cn(
                  "inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold leading-none shrink-0",
                  categoryBadgeStyle(active)
                )}
              >
                {active.category}
              </motion.span>
            </AnimatePresence>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {insights.length > 1 && (
            <button
              type="button"
              onClick={handleNext}
              aria-label={`Next insight (${safeIndex + 1} of ${insights.length})`}
              title="Next insight"
              className="pressable inline-flex items-center gap-0.5 h-7 pl-2 pr-1.5 rounded-full bg-[#242424]/[0.05] dark:bg-[#f5f1e8]/[0.08] hover:bg-[#242424]/[0.1] dark:hover:bg-[#f5f1e8]/[0.14] text-[11px] font-semibold tabular-nums text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer transition-colors"
            >
              <span>
                {safeIndex + 1}/{insights.length}
              </span>
              <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.3} />
            </button>
          )}

          <button
            type="button"
            disabled={!canRefresh || refresh.isPending}
            onClick={() => refresh.mutate()}
            aria-label="Refresh AI insights"
            title={
              !online
                ? "Offline"
                : !data?.configured
                ? "Gemini API key not configured"
                : "Refresh insights"
            }
            className="pressable inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#242424]/[0.05] dark:bg-[#f5f1e8]/[0.08] hover:bg-[#242424]/[0.1] dark:hover:bg-[#f5f1e8]/[0.14] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <RefreshCw
              className={cn(
                "h-3.5 w-3.5",
                (refresh.isPending || insightsQ.isFetching) && "animate-spin"
              )}
              strokeWidth={2.2}
            />
          </button>
        </div>
      </div>

      {/* Body — balanced, human observation with genuine positives + improvement notes */}
      <div className="mt-2.5 pl-1.5 min-h-[38px]" aria-live="polite">
        {insightsQ.isLoading ? (
          <div className="w-full space-y-2 py-0.5" aria-hidden="true">
            <div className="h-3 w-[88%] rounded-full bg-[#242424]/10 dark:bg-[#f5f1e8]/10 animate-pulse" />
            <div className="h-3 w-[64%] rounded-full bg-[#242424]/8 dark:bg-[#f5f1e8]/8 animate-pulse" />
          </div>
        ) : active ? (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`msg-${safeIndex}-${active.message}`}
              initial={reduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-2.5"
            >
              <p className="text-[13.5px] sm:text-[14px] leading-[1.48] font-semibold text-[var(--ink)] text-left">
                {active.message}
              </p>

              {(active.highlights?.length || active.improvements?.length) ? (
                <div className="space-y-1.5 pt-1 border-t border-[#242424]/[0.07] dark:border-[#f5f1e8]/[0.08]">
                  {active.highlights?.map((item, i) => (
                    <div
                      key={`pos-${i}`}
                      className="flex items-start gap-2 text-[12.5px] leading-[1.45] text-[var(--ink)]"
                    >
                      <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--success-soft)] text-[var(--on-success-soft)]">
                        <Check className="h-2.5 w-2.5" strokeWidth={3} />
                      </span>
                      <span>{item}</span>
                    </div>
                  ))}
                  {active.improvements?.map((item, i) => (
                    <div
                      key={`imp-${i}`}
                      className="flex items-start gap-2 text-[12.5px] leading-[1.45] text-[var(--ink-muted)]"
                    >
                      <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-text)]">
                        <ArrowUpRight className="h-2.5 w-2.5" strokeWidth={2.8} />
                      </span>
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </motion.div>
          </AnimatePresence>
        ) : data?.needs_data ? (
          <p className="text-[13px] leading-[1.45] text-[var(--ink-muted)]">
            {data.message ||
              "Log a task, habit, study session, or quiz to unlock personalized AI insights."}
          </p>
        ) : data?.error ? (
          <div className="w-full flex items-center justify-between gap-3">
            <p className="text-[13px] leading-[1.45] text-[var(--ink-muted)]">
              {data.error}
            </p>
            <button
              type="button"
              disabled={!online || insightsQ.isFetching}
              onClick={() => insightsQ.refetch()}
              className="pressable text-xs font-semibold text-[var(--accent-text)] hover:underline shrink-0 cursor-pointer disabled:opacity-45"
            >
              Retry
            </button>
          </div>
        ) : (
          <p className="text-[13px] leading-[1.45] text-[var(--ink-muted)]">
            {data?.message ||
              "Set GEMINI_API_KEY on the backend to enable proactive AI insights."}
          </p>
        )}
      </div>

      {/* Subtle progress dots when multiple observations exist */}
      {insights.length > 1 && (
        <div
          className="mt-3 pl-1.5 flex items-center gap-1.5"
          role="tablist"
          aria-label="Choose insight"
        >
          {insights.map((item, i) => {
            const selected = i === safeIndex;
            return (
              <button
                key={`${item.category}-${i}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-label={`Insight ${i + 1}: ${item.category}`}
                onClick={() => setIndex(i)}
                className={cn(
                  "h-1.5 rounded-full transition-all duration-200 cursor-pointer",
                  selected
                    ? "w-5 bg-[#ffb547]"
                    : "w-1.5 bg-[#242424]/18 dark:bg-[#f5f1e8]/20 hover:bg-[#242424]/35 dark:hover:bg-[#f5f1e8]/35"
                )}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
