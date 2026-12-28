import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ChevronLeft, ChevronRight, Clock, Flag, Grid3X3 } from "lucide-react";
import { toast } from "sonner";
import { MockResultView } from "@/components/learn/MockResultView";
import { Badge, Button, EmptyState, ModalSheet, SurfaceCard } from "@/components/ui/primitives";
import { DisabledHint, ErrorState, InlineError, QuizSkeleton } from "@/components/ui/states";
import { api, ApiError } from "@/lib/api";
import { formatClock, quizModeLabel } from "@/lib/format";
import { useOnlineStatus } from "@/lib/pwa";
import { cn } from "@/lib/utils";
import type { QuizAttempt } from "@/types/api";

export function QuizPage() {
  const online = useOnlineStatus();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const attemptId = params.get("id");

  const { data: attempt, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["attempt", attemptId],
    queryFn: () => api.get<QuizAttempt>(`/api/quizzes/attempts/${attemptId}`),
    enabled: Boolean(attemptId),
    refetchOnWindowFocus: false,
  });

  const [answers, setAnswers] = useState<Record<string, number | null>>({});
  const [marked, setMarked] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submittedAttempt, setSubmittedAttempt] = useState<QuizAttempt | null>(null);
  const hydratedRef = useRef<string | null>(null);
  const autoSubmittedRef = useRef(false);

  useEffect(() => {
    if (attempt && hydratedRef.current !== attempt.id) {
      hydratedRef.current = attempt.id;
      setAnswers(attempt.answers || {});
      setMarked(attempt.marked_review || []);
      setElapsed(attempt.duration_seconds || 0);
    }
  }, [attempt]);

  const activeAttempt = submittedAttempt || attempt;
  const isCompleted = Boolean(activeAttempt?.completed_at);

  useEffect(() => {
    if (!activeAttempt || isCompleted) return;
    const id = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => window.clearInterval(id);
  }, [activeAttempt?.id, isCompleted]);

  const submitMut = useMutation({
    mutationFn: () =>
      api.post<QuizAttempt>(`/api/quizzes/attempts/${attemptId}/submit`, {
        answers,
        marked_review: marked,
        duration_seconds: elapsed,
      }),
    onSuccess: (res) => {
      setSubmittedAttempt(res);
      setConfirmOpen(false);
      toast.success(`Submitted! Score: ${res.score}/${res.max_score}`);
      qc.invalidateQueries({ queryKey: ["quiz-attempts"] });
      qc.invalidateQueries({ queryKey: ["daily-quiz-status"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["analytics"] });
      qc.invalidateQueries({ queryKey: ["subjects"] });
    },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Could not submit quiz."),
  });

  // Auto-submit on countdown expiry
  const timeLeft = activeAttempt?.time_limit_seconds
    ? Math.max(0, activeAttempt.time_limit_seconds - elapsed)
    : null;
  useEffect(() => {
    if (timeLeft === 0 && activeAttempt && !isCompleted && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      toast("Time is up — submitting automatically.");
      submitMut.mutate();
    }
  }, [timeLeft, activeAttempt, isCompleted]);

  // Periodic progress save so reloads never lose exam answers
  useEffect(() => {
    if (!attemptId || !activeAttempt || isCompleted) return;
    const timer = window.setTimeout(() => {
      api
        .post(`/api/quizzes/attempts/${attemptId}/save-progress`, {
          answers,
          marked_review: marked,
          duration_seconds: elapsed,
        })
        .catch(() => {});
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [answers, marked, attemptId, isCompleted]);

  const questions = activeAttempt?.questions || [];
  const currentQ = questions[index];

  const sections = useMemo(() => {
    const seen = new Map<string, number>();
    questions.forEach((q, idx) => {
      if (q.subject_short_name && !seen.has(q.subject_short_name)) {
        seen.set(q.subject_short_name, idx);
      }
    });
    return Array.from(seen.entries());
  }, [questions]);

  if (!attemptId) {
    return (
      <EmptyState
        icon={<Clock className="h-5 w-5" strokeWidth={2} />}
        title="No quiz selected"
        description="Start a quiz or mock test from Learn."
        action={<Button onClick={() => navigate("/learn?tab=practice")}>Go to Practice</Button>}
      />
    );
  }

  if (isLoading) return <QuizSkeleton />;
  if (error || !activeAttempt) {
    return (
      <ErrorState
        offline={!online}
        title="Unable to load quiz"
        description={error instanceof ApiError ? error.detail : "Could not load this attempt."}
        onRetry={() => refetch()}
        retrying={isFetching}
        secondaryAction={
          <Button size="sm" variant="ghost" onClick={() => navigate("/learn?tab=practice")}>
            Back to Learn
          </Button>
        }
      />
    );
  }

  if (isCompleted) return <MockResultView attempt={activeAttempt} />;

  const answeredCount = Object.values(answers).filter((v) => v !== null && v !== undefined).length;
  const isMarked = currentQ ? marked.includes(currentQ.id) : false;

  const toggleOption = (qId: string, optIdx: number) => {
    setAnswers((prev) => ({ ...prev, [qId]: prev[qId] === optIdx ? null : optIdx }));
  };

  const toggleMark = (qId: string) => {
    setMarked((prev) => (prev.includes(qId) ? prev.filter((x) => x !== qId) : [...prev, qId]));
  };

  return (
    <div className="space-y-4 max-w-4xl mx-auto pb-8">
      {/* Compact Exam Header */}
      <div className="glass-header rounded-[20px] p-3 sm:p-4 flex items-center justify-between gap-2 sticky top-[max(env(safe-area-inset-top,0px),8px)] z-20">
        <div className="flex items-center gap-2 min-w-0">
          <Button size="icon" variant="ghost" onClick={() => navigate("/learn?tab=practice")} aria-label="Exit to Learn">
            <ArrowLeft className="h-4 w-4" strokeWidth={2} />
          </Button>
          <div className="min-w-0 text-left">
            <div className="font-display text-xs sm:text-sm font-bold text-[var(--ink)] truncate">
              {quizModeLabel(activeAttempt.mode)}
            </div>
            <div className="text-[11px] text-[var(--ink-muted)] tabular-nums">
              {answeredCount}/{questions.length} done • {marked.length} marked
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 min-h-[38px] font-mono text-xs font-semibold tabular-nums",
              timeLeft !== null && timeLeft < 300
                ? "bg-[var(--danger-soft)] text-[var(--danger)]"
                : "bg-[var(--secondary-container)]/90 text-[var(--on-secondary-container)]"
            )}
          >
            <Clock className="h-3.5 w-3.5" strokeWidth={2} />
            <span>{formatClock(timeLeft !== null ? timeLeft : elapsed)}</span>
          </div>
          <Button size="sm" variant="secondary" onClick={() => setPaletteOpen(true)} aria-label="Open question palette">
            <Grid3X3 className="h-4 w-4" strokeWidth={2} />
          </Button>
          <Button size="sm" onClick={() => setConfirmOpen(true)}>Submit</Button>
        </div>
      </div>

      {/* Section Switcher Tabs (especially for 100-Q SSC CGL Tier-I Mock) */}
      {sections.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {sections.map(([label, startIdx]) => {
            const active = currentQ?.subject_short_name === label;
            return (
              <button
                key={label}
                type="button"
                onClick={() => setIndex(startIdx)}
                className={cn(
                  "pressable px-3.5 min-h-[38px] rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer",
                  active
                    ? "bg-[var(--primary)] text-[var(--on-primary)] shadow-[var(--card-shadow)]"
                    : "glass-pill text-[var(--ink-muted)] hover:text-[var(--ink)]"
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      {/* Question Card */}
      {currentQ && (
        <SurfaceCard className="p-4 sm:p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="accent">Q {index + 1} / {questions.length}</Badge>
              <Badge tone="neutral">{currentQ.subject_short_name}</Badge>
              <Badge tone="neutral">{currentQ.difficulty}</Badge>
            </div>
            <Button
              size="sm"
              variant={isMarked ? "primary" : "ghost"}
              onClick={() => toggleMark(currentQ.id)}
            >
              <Flag className="h-3.5 w-3.5" strokeWidth={2} /> {isMarked ? "Marked" : "Mark"}
            </Button>
          </div>

          <p className="text-base sm:text-lg font-semibold text-[var(--ink)] leading-relaxed text-left break-words">
            {currentQ.prompt}
          </p>

          <div className="space-y-2.5">
            {currentQ.options.map((opt, oi) => {
              const selected = answers[currentQ.id] === oi;
              return (
                <button
                  key={oi}
                  type="button"
                  onClick={() => toggleOption(currentQ.id, oi)}
                  className={cn(
                    "pressable w-full text-left rounded-[16px] border p-3.5 min-h-[52px] flex items-center gap-3 text-sm transition cursor-pointer",
                    selected
                      ? "bg-[var(--secondary-container)]/65 border-[var(--primary)] text-[var(--ink)] font-semibold"
                      : "bg-[var(--card-low)] border-[var(--card-border)] text-[var(--ink)] hover:bg-[var(--card-hover)]"
                  )}
                >
                  <span
                    className={cn(
                      "h-7 w-7 rounded-[10px] flex items-center justify-center font-mono text-xs font-semibold shrink-0",
                      selected ? "bg-[var(--primary)] text-[var(--on-primary)]" : "bg-[var(--surface-highest)] text-[var(--ink-muted)]"
                    )}
                  >
                    {String.fromCharCode(65 + oi)}
                  </span>
                  <span className="break-words">{opt}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-[var(--line)] flex items-center justify-between gap-2">
            <Button
              variant="secondary"
              disabled={index === 0}
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
            >
              <ChevronLeft className="h-4 w-4" /> Previous
            </Button>
            {index < questions.length - 1 ? (
              <Button onClick={() => setIndex((i) => Math.min(questions.length - 1, i + 1))}>
                Next <ChevronRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button onClick={() => setConfirmOpen(true)}>Review & Submit</Button>
            )}
          </div>
        </SurfaceCard>
      )}

      {/* Question Palette Sheet */}
      <ModalSheet
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        title="Question Palette"
        subtitle={`${answeredCount} answered • ${marked.length} marked • ${questions.length - answeredCount} unanswered`}
      >
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
          {questions.map((q, i) => {
            const ans = answers[q.id] !== null && answers[q.id] !== undefined;
            const mk = marked.includes(q.id);
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => { setIndex(i); setPaletteOpen(false); }}
                className={cn(
                  "pressable min-h-[40px] rounded-xl text-xs font-bold tabular-nums border cursor-pointer transition",
                  i === index && "ring-2 ring-[var(--accent)] ring-offset-1",
                  mk
                    ? "bg-[var(--warning-soft)] border-[var(--warning)] text-[var(--warning)]"
                    : ans
                    ? "bg-[var(--success-soft)] border-[var(--success)]/50 text-[var(--success)]"
                    : "bg-[var(--card-solid)] border-[var(--line-strong)] text-[var(--ink-muted)]"
                )}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
      </ModalSheet>

      {/* Submit Confirmation Modal */}
      <ModalSheet
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Submit Test?"
        subtitle="Review before submitting."
      >
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3 text-left">
            <div className="rounded-xl bg-[var(--success-soft)] p-3">
              <div className="text-lg font-bold text-[var(--success)] tabular-nums">{answeredCount}</div>
              <div className="text-[11px]">Answered</div>
            </div>
            <div className="rounded-xl bg-[var(--warning-soft)] p-3">
              <div className="text-lg font-bold text-[var(--warning)] tabular-nums">{marked.length}</div>
              <div className="text-[11px]">Marked</div>
            </div>
            <div className="rounded-xl bg-[var(--line)] p-3">
              <div className="text-lg font-bold text-[var(--ink-muted)] tabular-nums">{questions.length - answeredCount}</div>
              <div className="text-[11px]">Unanswered</div>
            </div>
          </div>
          {submitMut.isError && (
            <InlineError
              offline={!online}
              message={submitMut.error instanceof ApiError ? submitMut.error.detail : "Could not submit — your answers are kept."}
            />
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" disabled={submitMut.isPending} onClick={() => setConfirmOpen(false)}>Keep Going</Button>
            <Button
              loading={submitMut.isPending}
              disabled={!online}
              onClick={() => submitMut.mutate()}
            >
              {submitMut.isPending ? "Submitting…" : "Confirm & Submit"}
            </Button>
          </div>
          {!online && (
            <DisabledHint>Offline — reconnect to submit. Your answers remain saved on this screen.</DisabledHint>
          )}
        </div>
      </ModalSheet>
    </div>
  );
}
