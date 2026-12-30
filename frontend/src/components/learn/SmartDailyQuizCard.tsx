import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  History,
  Play,
  RefreshCw,
  Settings2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  Field,
  ModalSheet,
  Select,
  SurfaceCard,
} from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";
import { formatShortDate } from "@/lib/format";
import { useOnlineStatus } from "@/lib/pwa";
import { cn } from "@/lib/utils";
import type {
  DailyQuizResponse,
  LearningPreferences,
  QuizAttempt,
  Subject,
} from "@/types/api";

export function SmartDailyQuizCard({ subjects }: { subjects: Subject[] }) {
  const online = useOnlineStatus();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [prefsOpen, setPrefsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [prefSubjects, setPrefSubjects] = useState<string[]>([]);
  const [prefDifficulty, setPrefDifficulty] =
    useState<LearningPreferences["preferred_difficulty"]>("mixed");
  const [prefCount, setPrefCount] = useState(10);
  const [prefAuto, setPrefAuto] = useState(true);

  const smartQ = useQuery({
    queryKey: ["daily-smart-quiz"],
    queryFn: () =>
      api.get<DailyQuizResponse>(`/api/intelligence/daily-quiz?auto=${online ? "true" : "false"}`),
    staleTime: 60_000,
    retry: 1,
  });

  useEffect(() => {
    const prefs = smartQ.data?.preferences;
    if (!prefs) return;
    setPrefSubjects(prefs.preferred_subject_ids || []);
    setPrefDifficulty(prefs.preferred_difficulty || "mixed");
    setPrefCount(prefs.daily_quiz_count || 10);
    setPrefAuto(Boolean(prefs.auto_generate_daily));
  }, [smartQ.data?.preferences]);

  const onErr = (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Action failed.");

  const savePrefs = useMutation({
    mutationFn: () =>
      api.put<{ preferences: LearningPreferences }>("/api/intelligence/preferences", {
        preferred_subject_ids: prefSubjects,
        preferred_difficulty: prefDifficulty,
        daily_quiz_count: prefCount,
        auto_generate_daily: prefAuto,
      }),
    onSuccess: () => {
      toast.success("Quiz preferences saved.");
      setPrefsOpen(false);
      qc.invalidateQueries({ queryKey: ["daily-smart-quiz"] });
    },
    onError: onErr,
  });

  const generateFresh = useMutation({
    mutationFn: (force: boolean) =>
      api.post("/api/intelligence/daily-quiz/generate", { force }),
    onSuccess: () => {
      toast.success("Fresh quiz ready!");
      qc.invalidateQueries({ queryKey: ["daily-smart-quiz"] });
      qc.invalidateQueries({ queryKey: ["questions"] });
    },
    onError: onErr,
  });

  const startQuiz = useMutation({
    mutationFn: (quizId: string) =>
      api.post<QuizAttempt>(`/api/intelligence/daily-quiz/${quizId}/start`),
    onSuccess: (attempt) => navigate(`/learn/quiz?id=${attempt.id}`),
    onError: onErr,
  });

  const deleteQuiz = useMutation({
    mutationFn: (quizId: string) => api.delete(`/api/intelligence/daily-quiz/${quizId}`),
    onSuccess: () => {
      toast.success("Saved quiz removed.");
      qc.invalidateQueries({ queryKey: ["daily-smart-quiz"] });
    },
    onError: onErr,
  });

  const toggleSubject = (id: string) => {
    setPrefSubjects((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const todayQuiz = smartQ.data?.today_quiz ?? null;
  const history = smartQ.data?.history ?? [];
  const configured = smartQ.data?.configured ?? false;

  return (
    <>
      <SurfaceCard className="p-4 sm:p-5 space-y-3.5 text-left">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="accent">
                <Sparkles className="h-3 w-3 mr-1" strokeWidth={2.2} />
                Smart Daily Quiz
              </Badge>
              {todayQuiz && (
                <Badge tone="neutral">{todayQuiz.difficulty}</Badge>
              )}
            </div>
            <h3 className="font-display text-[17px] sm:text-[18px] font-bold text-[var(--ink)] truncate">
              {todayQuiz ? todayQuiz.title : "Personalized Daily Practice"}
            </h3>
            <p className="text-xs text-[var(--ink-muted)]">
              {todayQuiz
                ? `${todayQuiz.question_count} fresh Q${todayQuiz.subject_names.length ? ` • ${todayQuiz.subject_names.join(", ")}` : ""}`
                : "Tailored MCQs generated automatically from your subjects."}
            </p>
          </div>
          <Button
            size="icon"
            variant="ghost"
            onClick={() => setPrefsOpen(true)}
            aria-label="Daily quiz preferences"
            title="Preferences"
          >
            <Settings2 className="h-[18px] w-[18px]" strokeWidth={2} />
          </Button>
        </div>

        {smartQ.isLoading ? (
          <div className="rounded-xl bg-[var(--card-inset)] p-3.5 text-xs text-[var(--ink-muted)] flex items-center gap-2">
            <RefreshCw className="h-4 w-4 animate-spin text-[var(--accent-text)] shrink-0" strokeWidth={2} />
            Preparing today&apos;s quiz…
          </div>
        ) : !configured ? (
          <div className="rounded-xl border border-[var(--line)] bg-[var(--card-inset)] p-3.5 text-xs text-[var(--ink-muted)] flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 text-[var(--warning)] shrink-0 mt-0.5" strokeWidth={2} />
            <span>
              {smartQ.data?.status?.message ||
                "Set GEMINI_API_KEY on the backend to enable automatic daily quizzes."}
            </span>
          </div>
        ) : smartQ.data?.error && !todayQuiz ? (
          <div className="rounded-xl border border-[var(--danger)]/25 bg-[var(--danger-soft)] p-3.5 text-xs text-[var(--ink)] flex items-start justify-between gap-3">
            <span>{smartQ.data.error}</span>
            <Button
              size="sm"
              variant="secondary"
              loading={generateFresh.isPending}
              disabled={!online}
              onClick={() => generateFresh.mutate(false)}
            >
              Retry
            </Button>
          </div>
        ) : null}

        {configured && (
          <div className="flex flex-wrap items-center gap-2">
            {todayQuiz ? (
              <>
                <Button
                  disabled={!online || startQuiz.isPending}
                  loading={startQuiz.isPending && startQuiz.variables === todayQuiz.id}
                  onClick={() => startQuiz.mutate(todayQuiz.id)}
                >
                  {!(startQuiz.isPending && startQuiz.variables === todayQuiz.id) && (
                    <Play className="h-4 w-4" strokeWidth={2.2} />
                  )}
                  Start Quiz
                </Button>
                <Button
                  variant="secondary"
                  disabled={!online || generateFresh.isPending}
                  loading={generateFresh.isPending}
                  onClick={() => generateFresh.mutate(true)}
                >
                  {!generateFresh.isPending && <RefreshCw className="h-4 w-4" strokeWidth={2} />}
                  New Set
                </Button>
              </>
            ) : (
              <Button
                disabled={!online || generateFresh.isPending}
                loading={generateFresh.isPending}
                onClick={() => generateFresh.mutate(false)}
              >
                {!generateFresh.isPending && <Sparkles className="h-4 w-4" strokeWidth={2} />}
                Generate Today&apos;s Quiz
              </Button>
            )}

            {history.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setHistoryOpen((v) => !v)}
                className="ml-auto"
              >
                <History className="h-4 w-4" strokeWidth={2} />
                Saved ({history.length})
                {historyOpen ? (
                  <ChevronUp className="h-4 w-4" strokeWidth={2} />
                ) : (
                  <ChevronDown className="h-4 w-4" strokeWidth={2} />
                )}
              </Button>
            )}
          </div>
        )}

        {historyOpen && history.length > 0 && (
          <div className="pt-2 border-t border-[var(--line)] divide-y divide-[var(--line)]">
            {history.map((q) => (
              <div key={q.id} className="py-2.5 flex items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--ink)] truncate">{q.title}</div>
                  <div className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                    {formatShortDate(q.quiz_date)} • {q.question_count} Q • {q.difficulty}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    size="sm"
                    variant="soft"
                    disabled={!online || startQuiz.isPending}
                    loading={startQuiz.isPending && startQuiz.variables === q.id}
                    onClick={() => startQuiz.mutate(q.id)}
                  >
                    Retake
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    disabled={!online || deleteQuiz.isPending}
                    onClick={() => deleteQuiz.mutate(q.id)}
                    aria-label="Delete saved quiz"
                  >
                    <Trash2 className="h-4 w-4 text-[var(--danger)]" strokeWidth={2} />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>

      <ModalSheet
        open={prefsOpen}
        onClose={() => setPrefsOpen(false)}
        title="Daily Quiz Preferences"
        subtitle="Customize topics, level, and automatic generation."
      >
        <div className="space-y-4 text-left">
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--ink)]">
              Subjects (leave empty to include all)
            </div>
            <div className="flex flex-wrap gap-2">
              {subjects.map((s) => {
                const active = prefSubjects.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => toggleSubject(s.id)}
                    className={cn(
                      "pressable px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer border transition",
                      active
                        ? "bg-[var(--primary)] text-[var(--on-primary)] border-transparent"
                        : "bg-[var(--card-inset)] text-[var(--ink-muted)] border-[var(--line)] hover:text-[var(--ink)]"
                    )}
                  >
                    {s.short_name || s.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Difficulty">
              <Select
                value={prefDifficulty}
                onChange={(e) =>
                  setPrefDifficulty(e.target.value as LearningPreferences["preferred_difficulty"])
                }
              >
                <option value="mixed">Mixed</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </Select>
            </Field>
            <Field label="Questions">
              <Select
                value={String(prefCount)}
                onChange={(e) => setPrefCount(Number(e.target.value))}
              >
                {[5, 8, 10, 12, 15, 20].map((n) => (
                  <option key={n} value={n}>
                    {n} questions
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <label className="flex items-center justify-between gap-3 rounded-xl bg-[var(--card-inset)] p-3 cursor-pointer">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--ink)]">Auto-generate daily</div>
              <div className="text-[11px] text-[var(--ink-muted)]">
                Create one fresh quiz automatically each day.
              </div>
            </div>
            <input
              type="checkbox"
              checked={prefAuto}
              onChange={(e) => setPrefAuto(e.target.checked)}
              className="h-4 w-4 accent-[#ffb547] shrink-0"
            />
          </label>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={() => setPrefsOpen(false)}>
              Cancel
            </Button>
            <Button loading={savePrefs.isPending} disabled={!online} onClick={() => savePrefs.mutate()}>
              Save Preferences
            </Button>
          </div>
        </div>
      </ModalSheet>
    </>
  );
}
