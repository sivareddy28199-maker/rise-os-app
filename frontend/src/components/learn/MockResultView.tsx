import React from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, MinusCircle, Trophy, XCircle } from "lucide-react";
import { Badge, Button, SurfaceCard } from "@/components/ui/primitives";
import { formatDuration, quizModeLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { QuizAttempt } from "@/types/api";

export function MockResultView({ attempt }: { attempt: QuizAttempt }) {
  const navigate = useNavigate();
  const pct = attempt.max_score > 0 ? Math.round((Math.max(0, attempt.score) / attempt.max_score) * 100) : 0;
  const accuracy =
    attempt.correct_count + attempt.wrong_count > 0
      ? Math.round((attempt.correct_count / (attempt.correct_count + attempt.wrong_count)) * 100)
      : 0;

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <SurfaceCard className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 text-left">
            <Badge tone="accent">{quizModeLabel(attempt.mode)}</Badge>
            <h2 className="text-2xl font-bold text-[var(--ink)] tabular-nums">
              {attempt.score} / {attempt.max_score} marks
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              {formatDuration(attempt.duration_seconds)} • {accuracy}% accuracy • {pct}% score
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => navigate("/progress")}>
              Analytics
            </Button>
            <Button onClick={() => navigate("/learn?tab=practice")}>
              <Trophy className="h-4 w-4" strokeWidth={2} /> Practice
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-xl bg-[var(--success-soft)] p-3 text-left">
            <div className="text-lg font-bold text-[var(--success)] tabular-nums">{attempt.correct_count}</div>
            <div className="text-[11px] font-semibold text-[var(--success)]">Correct</div>
          </div>
          <div className="rounded-xl bg-[var(--danger-soft)] p-3 text-left">
            <div className="text-lg font-bold text-[var(--danger)] tabular-nums">{attempt.wrong_count}</div>
            <div className="text-[11px] font-semibold text-[var(--danger)]">Wrong</div>
          </div>
          <div className="rounded-xl bg-[var(--line)] p-3 text-left">
            <div className="text-lg font-bold text-[var(--ink-muted)] tabular-nums">{attempt.skipped_count}</div>
            <div className="text-[11px] font-semibold text-[var(--ink-muted)]">Skipped</div>
          </div>
        </div>
      </SurfaceCard>

      {attempt.section_breakdown && attempt.section_breakdown.length > 0 && (
        <SurfaceCard className="space-y-3">
          <h3 className="text-sm font-semibold text-[var(--ink)] truncate">Section Breakdown</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {attempt.section_breakdown.map((sec) => {
              const sp = sec.max_score ? Math.round((Math.max(0, sec.score) / sec.max_score) * 100) : 0;
              return (
                <div key={sec.subject_id} className="rounded-xl border border-[var(--line)] p-3.5 space-y-2 text-left">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--ink)] break-words">{sec.subject_name}</span>
                    <span className="text-xs font-bold tabular-nums text-[var(--accent)] shrink-0">
                      {sec.score}/{sec.max_score}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--line)] overflow-hidden">
                    <div className="h-full bg-[var(--accent)] rounded-full" style={{ width: `${sp}%` }} />
                  </div>
                  <div className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                    {sec.correct} right • {sec.wrong} wrong • {sec.skipped} skipped
                  </div>
                </div>
              );
            })}
          </div>
        </SurfaceCard>
      )}

      {/* Detailed Answer Review */}
      <SurfaceCard className="space-y-3">
        <h3 className="text-sm font-semibold text-[var(--ink)] truncate">Answer Review</h3>
        <div className="space-y-3">
          {(attempt.questions || []).map((q, idx) => {
            const sel = q.selected_index;
            const isSkipped = sel === null || sel === undefined;
            const isCorrect = !isSkipped && !q.deleted && sel === q.correct_index;
            return (
              <div
                key={q.id}
                className="rounded-[20px] border border-[var(--line)] p-4 space-y-2.5 text-left"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold text-[var(--ink-muted)]">Q{idx + 1}.</span>
                    <Badge tone="neutral">{q.subject_short_name}</Badge>
                    <Badge tone="neutral">{q.topic_name}</Badge>
                  </div>
                  {isSkipped ? (
                    <Badge tone="neutral"><MinusCircle className="h-3 w-3" strokeWidth={2} /> Skipped</Badge>
                  ) : isCorrect ? (
                    <Badge tone="success"><CheckCircle2 className="h-3 w-3" strokeWidth={2} /> Correct</Badge>
                  ) : (
                    <Badge tone="danger"><XCircle className="h-3 w-3" strokeWidth={2} /> Wrong</Badge>
                  )}
                </div>
                <p className="text-sm font-medium text-[var(--ink)]">{q.prompt}</p>
                {!q.deleted && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {q.options.map((opt, oi) => {
                      const chosen = oi === sel;
                      const right = oi === q.correct_index;
                      return (
                        <div
                          key={oi}
                          className={cn(
                            "rounded-xl px-3 py-2 text-xs border",
                            right
                              ? "bg-[var(--success-soft)] border-[var(--success)]/50 text-[var(--success)] font-semibold"
                              : chosen
                              ? "bg-[var(--danger-soft)] border-[var(--danger)]/50 text-[var(--danger)] font-semibold"
                              : "border-[var(--line)] text-[var(--ink-muted)]"
                          )}
                        >
                          <strong className="mr-1.5">{String.fromCharCode(65 + oi)}.</strong>
                          {opt}
                        </div>
                      );
                    })}
                  </div>
                )}
                {q.explanation && (
                  <p className="text-xs text-[var(--ink-muted)] bg-[var(--bg-canvas)] rounded-xl px-3 py-2 leading-relaxed">
                    <strong>Explanation:</strong> {q.explanation}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </SurfaceCard>
    </div>
  );
}
