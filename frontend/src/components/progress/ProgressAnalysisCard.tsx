import React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Lightbulb,
  RefreshCw,
  Sparkles,
  Target,
  TrendingDown,
} from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, SurfaceCard } from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";
import { formatShortDate } from "@/lib/format";
import { useOnlineStatus } from "@/lib/pwa";
import type { ProgressAnalysisResponse } from "@/types/api";

export function ProgressAnalysisCard({
  range,
}: {
  range: "daily" | "weekly" | "monthly";
}) {
  const online = useOnlineStatus();
  const qc = useQueryClient();

  const analysisQ = useQuery({
    queryKey: ["progress-analysis", range],
    queryFn: () =>
      api.get<ProgressAnalysisResponse>(
        `/api/intelligence/progress-analysis?range=${range}&auto=${online ? "true" : "false"}`
      ),
    staleTime: 120_000,
    retry: 1,
  });

  const refresh = useMutation({
    mutationFn: () =>
      api.post<ProgressAnalysisResponse>(
        `/api/intelligence/progress-analysis/refresh?range=${range}`
      ),
    onSuccess: (res) => {
      qc.setQueryData(["progress-analysis", range], res);
      toast.success("Progress analysis updated.");
    },
    onError: (e: Error) =>
      toast.error(e instanceof ApiError ? e.detail : "Could not refresh analysis."),
  });

  const data = analysisQ.data;
  const analysis = data?.analysis ?? null;
  const configured = data?.configured ?? false;

  return (
    <SurfaceCard className="p-4 sm:p-5 space-y-4 text-left">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="accent">
              <Sparkles className="h-3 w-3 mr-1" strokeWidth={2.2} />
              Smart Analysis
            </Badge>
            {analysis && (
              <Badge tone="neutral">
                {formatShortDate(analysis.analysis_date)}
                {analysis.cached ? " • Cached" : ""}
              </Badge>
            )}
          </div>
          <h3 className="font-display text-[17px] font-bold text-[var(--ink)] truncate">
            Performance &amp; Improvement Insights
          </h3>
        </div>
        <Button
          size="sm"
          variant="soft"
          loading={refresh.isPending}
          disabled={!online || !configured || refresh.isPending || data?.needs_data}
          onClick={() => refresh.mutate()}
        >
          {!refresh.isPending && <RefreshCw className="h-3.5 w-3.5" strokeWidth={2} />}
          Refresh
        </Button>
      </div>

      {analysisQ.isLoading ? (
        <div className="rounded-xl bg-[var(--card-inset)] p-4 text-xs text-[var(--ink-muted)] flex items-center gap-2">
          <RefreshCw className="h-4 w-4 animate-spin text-[var(--accent-text)] shrink-0" strokeWidth={2} />
          Analyzing your tasks, habits, study hours, and quiz scores…
        </div>
      ) : data?.needs_data && !analysis ? (
        <p className="text-xs text-[var(--ink-muted)] rounded-xl bg-[var(--card-inset)] p-3.5">
          {data.message || "Log tasks, habits, study sessions, or quizzes to generate insights."}
        </p>
      ) : !configured && !analysis ? (
        <div className="rounded-xl border border-[var(--line)] bg-[var(--card-inset)] p-3.5 text-xs text-[var(--ink-muted)] flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 text-[var(--warning)] shrink-0 mt-0.5" strokeWidth={2} />
          <span>
            {data?.message ||
              "Set GEMINI_API_KEY on the backend to enable automated progress analysis."}
          </span>
        </div>
      ) : data?.error && !analysis ? (
        <div className="rounded-xl border border-[var(--danger)]/25 bg-[var(--danger-soft)] p-3.5 text-xs text-[var(--ink)]">
          {data.error}
        </div>
      ) : analysis ? (
        <div className="space-y-4">
          <p className="text-[13.5px] leading-relaxed text-[var(--ink)]">{analysis.summary}</p>

          {analysis.focus_next && (
            <div className="rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/25 px-3.5 py-2.5 flex items-start gap-2.5">
              <Target className="h-4 w-4 text-[var(--accent-text)] shrink-0 mt-0.5" strokeWidth={2.2} />
              <div className="text-xs text-[var(--ink)]">
                <span className="font-semibold text-[var(--accent-text)]">Top Priority: </span>
                {analysis.focus_next}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {analysis.strengths.length > 0 && (
              <div className="rounded-xl bg-[var(--card-inset)] p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--success)]">
                  <CheckCircle2 className="h-4 w-4" strokeWidth={2} />
                  Strengths
                </div>
                <ul className="space-y-2">
                  {analysis.strengths.map((s, i) => (
                    <li key={i} className="text-xs space-y-0.5">
                      <div className="font-semibold text-[var(--ink)]">{s.title}</div>
                      {s.detail && <div className="text-[var(--ink-muted)]">{s.detail}</div>}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {analysis.weak_areas.length > 0 && (
              <div className="rounded-xl bg-[var(--card-inset)] p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--warning)]">
                  <TrendingDown className="h-4 w-4" strokeWidth={2} />
                  Areas to Improve
                </div>
                <ul className="space-y-2">
                  {analysis.weak_areas.map((w, i) => (
                    <li key={i} className="text-xs space-y-0.5">
                      <div className="font-semibold text-[var(--ink)]">{w.title}</div>
                      {w.detail && <div className="text-[var(--ink-muted)]">{w.detail}</div>}
                      {w.action && (
                        <div className="text-[var(--accent-text)] font-medium">→ {w.action}</div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {analysis.actionable_improvements.length > 0 && (
            <div className="rounded-xl bg-[var(--card-inset)] p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                <Lightbulb className="h-4 w-4 text-[var(--accent-text)]" strokeWidth={2} />
                Next 7 Days Plan
              </div>
              <ul className="space-y-1.5">
                {analysis.actionable_improvements.map((step, i) => (
                  <li key={i} className="text-xs text-[var(--ink-muted)] flex items-start gap-2">
                    <span className="font-mono text-[var(--accent-text)] font-semibold shrink-0">
                      {i + 1}.
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : null}
    </SurfaceCard>
  );
}
