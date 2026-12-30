import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  Pin,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Trash2,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import { CurrentAffairsView } from "@/components/learn/CurrentAffairsView";
import { QuestionBankManager } from "@/components/learn/QuestionBankManager";
import { SmartDailyQuizCard } from "@/components/learn/SmartDailyQuizCard";
import { SmartNotesModal } from "@/components/learn/SmartNotesModal";
import { BooksStackArt } from "@/components/ui/BrandArt";
import { TextDecode } from "@/components/ui/motion";
import SlideCommit from "@/components/ui/SlideCommit";
import {
  Badge,
  Button,
  EmptyState,
  Field,
  FloatingActionButton,
  Input,
  ModalSheet,
  SegmentedTabs,
  Select,
  SurfaceCard,
  Textarea,
} from "@/components/ui/primitives";
import {
  CardGridSkeleton,
  DisabledHint,
  ErrorState,
  InlineError,
  LearnSubjectsSkeleton,
  RoutinesListSkeleton,
} from "@/components/ui/states";
import { api, ApiError } from "@/lib/api";
import { formatClock, formatDuration, formatShortDate, quizModeLabel } from "@/lib/format";
import { useOnlineStatus } from "@/lib/pwa";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import type { Note, QuizAttempt, QuizMode, RevisionItem, StudySession, Subject, Topic } from "@/types/api";

type LearnTab = "subjects" | "notes" | "practice" | "current_affairs" | "revision" | "timer";

export function LearnPage() {
  const online = useOnlineStatus();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [tab, setTab] = useState<LearnTab>((params.get("tab") as LearnTab) || "subjects");

  useEffect(() => {
    const t = params.get("tab") as LearnTab | null;
    if (t && ["subjects", "notes", "practice", "current_affairs", "revision", "timer"].includes(t)) {
      setTab(t);
    }
  }, [params]);

  const switchTab = (next: LearnTab) => {
    setTab(next);
    setParams({ tab: next }, { replace: true });
  };

  // Data queries
  const subjectsQ = useQuery({
    queryKey: ["subjects"],
    queryFn: () => api.get<{ subjects: Subject[] }>("/api/learn/subjects"),
  });
  const notesQ = useQuery({
    queryKey: ["notes"],
    queryFn: () => api.get<{ notes: Note[] }>("/api/learn/notes"),
  });
  const dailyQ = useQuery({
    queryKey: ["daily-quiz-status"],
    queryFn: () => api.get<{ today: string; completed: boolean; attempt: QuizAttempt | null }>("/api/quizzes/daily-status"),
  });
  const attemptsQ = useQuery({
    queryKey: ["quiz-attempts"],
    queryFn: () => api.get<{ attempts: QuizAttempt[] }>("/api/quizzes/attempts"),
  });
  const revQ = useQuery({
    queryKey: ["revisions"],
    queryFn: () => api.get<{ today: string; revisions: RevisionItem[] }>("/api/learn/revisions"),
  });
  const sessionsQ = useQuery({
    queryKey: ["sessions"],
    queryFn: () => api.get<{ sessions: StudySession[] }>("/api/learn/sessions"),
  });
  const activeSessQ = useQuery({
    queryKey: ["active-session"],
    queryFn: () => api.get<{ session: StudySession | null }>("/api/learn/sessions/active"),
  });

  const subjects = subjectsQ.data?.subjects || [];

  // Subject / Topic creation & mastery
  const [newSubjOpen, setNewSubjOpen] = useState(false);
  const [subjName, setSubjName] = useState("");
  const [subjShort, setSubjShort] = useState("");
  const [editTopic, setEditTopic] = useState<Topic | null>(null);
  const [tMastery, setTMastery] = useState<Topic["mastery_status"]>("learning");
  const [tConf, setTConf] = useState(3);

  // Notes state
  const [noteSearch, setNoteSearch] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const [editNote, setEditNote] = useState<Note | null>(null);
  const [nTitle, setNTitle] = useState("");
  const [nContent, setNContent] = useState("");
  const [nTags, setNTags] = useState("");
  const [nSubj, setNSubj] = useState("");
  const [summaryPreview, setSummaryPreview] = useState<{ noteId: string; text: string } | null>(null);
  const [smartNoteOpen, setSmartNoteOpen] = useState(false);

  useEffect(() => {
    if (params.get("new") === "1" && tab === "notes") {
      setEditNote(null);
      setNTitle("");
      setNContent("");
      setNTags("");
      setNoteOpen(true);
      params.delete("new");
      setParams(params, { replace: true });
    }
  }, [params, setParams, tab]);

  // Practice filters
  const [pSubj, setPSubj] = useState("");
  const [pDiff, setPDiff] = useState("");
  const [pCount, setPCount] = useState(10);

  // Revision state
  const [revTitle, setRevTitle] = useState("");

  // Study timer state
  const [timerMode, setTimerMode] = useState<"stopwatch" | "pomodoro">("pomodoro");
  const [targetMins, setTargetMins] = useState(25);
  const [timerSubj, setTimerSubj] = useState("");
  const [timerNotes, setTimerNotes] = useState("");
  const [elapsed, setElapsed] = useState(0);

  const activeSession = activeSessQ.data?.session || null;
  useEffect(() => {
    if (!activeSession) {
      setElapsed(0);
      return;
    }
    const tick = () => {
      const s = new Date(activeSession.started_at).getTime();
      setElapsed(Math.max(0, Math.floor((Date.now() - s) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [activeSession?.id, activeSession?.started_at]);

  const onErr = (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Action failed.");

  // Mutations
  const createSubject = useMutation({
    mutationFn: () =>
      api.post("/api/learn/subjects", { name: subjName.trim(), short_name: subjShort.trim() || subjName.trim().slice(0, 8) }),
    onSuccess: () => { toast.success("Subject added."); setSubjName(""); setSubjShort(""); qc.invalidateQueries({ queryKey: ["subjects"] }); },
    onError: onErr,
  });
  const saveMastery = useMutation({
    mutationFn: () => api.put(`/api/learn/topics/${editTopic?.id}/progress`, { mastery_status: tMastery, confidence: tConf }),
    onSuccess: () => { toast.success("Topic progress updated."); setEditTopic(null); qc.invalidateQueries({ queryKey: ["subjects"] }); },
    onError: onErr,
  });

  const saveNote = useMutation({
    mutationFn: () => {
      const body = {
        title: nTitle.trim(),
        content: nContent,
        subject_id: nSubj || null,
        tags: nTags.split(",").map((x) => x.trim()).filter(Boolean),
      };
      return editNote ? api.patch(`/api/learn/notes/${editNote.id}`, body) : api.post("/api/learn/notes", body);
    },
    onSuccess: () => {
      toast.success(editNote ? "Note updated." : "Note saved.");
      if (editNote) setNoteOpen(false);
      qc.invalidateQueries({ queryKey: ["notes"] });
    },
    onError: onErr,
  });
  const delNote = useMutation({
    mutationFn: (id: string) => api.delete(`/api/learn/notes/${id}`),
    onSuccess: () => { toast.success("Note deleted."); qc.invalidateQueries({ queryKey: ["notes"] }); },
    onError: onErr,
  });
  const togglePin = useMutation({
    mutationFn: (n: Note) => api.patch(`/api/learn/notes/${n.id}`, { pinned: !n.pinned }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notes"] }),
  });
  const summarizeNote = useMutation({
    mutationFn: (id: string) =>
      api.post<{ note_id: string; summary_preview: string }>(`/api/intelligence/smart-notes/${id}/summarize`),
    onSuccess: (res) => setSummaryPreview({ noteId: res.note_id, text: res.summary_preview }),
    onError: onErr,
  });
  const saveSummary = useMutation({
    mutationFn: ({ noteId, text }: { noteId: string; text: string }) =>
      api.patch(`/api/learn/notes/${noteId}`, { ai_summary: text }),
    onSuccess: () => {
      toast.success("Summary saved to note.");
      setSummaryPreview(null);
      qc.invalidateQueries({ queryKey: ["notes"] });
    },
    onError: onErr,
  });

  const startQuiz = useMutation({
    mutationFn: (mode: QuizMode) =>
      api.post<QuizAttempt>("/api/quizzes/start", {
        mode,
        subject_id: mode === "practice" && pSubj ? pSubj : null,
        difficulty: mode === "practice" && pDiff ? pDiff : null,
        count: mode === "practice" ? pCount : 10,
      }),
    onSuccess: (att) => {
      navigate(`/learn/quiz?id=${att.id}`);
    },
    onError: onErr,
  });

  const addRevision = useMutation({
    mutationFn: () => api.post("/api/learn/revisions", { title: revTitle.trim() }),
    onSuccess: () => { toast.success("Revision scheduled."); setRevTitle(""); qc.invalidateQueries({ queryKey: ["revisions"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); },
    onError: onErr,
  });
  const completeRevision = useMutation({
    mutationFn: (id: string) => api.post(`/api/learn/revisions/${id}/complete`),
    onSuccess: () => { toast.success("Reviewed! Next spaced-repetition date scheduled."); qc.invalidateQueries({ queryKey: ["revisions"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); },
    onError: onErr,
  });
  const deleteRevision = useMutation({
    mutationFn: (id: string) => api.delete(`/api/learn/revisions/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["revisions"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); },
  });

  const startTimer = useMutation({
    mutationFn: () =>
      api.post("/api/learn/sessions/start", {
        session_type: timerMode === "pomodoro" ? "focus" : "study",
        subject_id: timerSubj || null,
        notes: timerNotes.trim(),
      }),
    onSuccess: () => {
      toast.success("Study timer running.");
      qc.invalidateQueries({ queryKey: ["active-session"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: onErr,
  });
  const stopTimer = useMutation({
    mutationFn: (id: string) => api.post(`/api/learn/sessions/${id}/stop`, { notes: timerNotes.trim() }),
    onSuccess: () => {
      toast.success("Study session saved.");
      setTimerNotes("");
      qc.invalidateQueries({ queryKey: ["active-session"] });
      qc.invalidateQueries({ queryKey: ["sessions"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["analytics"] });
    },
    onError: onErr,
  });
  const delSession = useMutation({
    mutationFn: (id: string) => api.delete(`/api/learn/sessions/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["sessions"] }); qc.invalidateQueries({ queryKey: ["analytics"] }); },
  });

  const filteredNotes = (notesQ.data?.notes || []).filter(
    (n) =>
      !noteSearch.trim() ||
      n.title.toLowerCase().includes(noteSearch.toLowerCase()) ||
      n.content.toLowerCase().includes(noteSearch.toLowerCase())
  );

  const remainingCountdown = Math.max(0, targetMins * 60 - elapsed);
  const totalTopics = subjects.reduce((acc, s) => acc + s.topic_count, 0);
  const totalMastered = subjects.reduce((acc, s) => acc + s.mastered_count, 0);
  const learningPct = totalTopics > 0 ? Math.round((totalMastered / totalTopics) * 100) : 0;
  const dueRevCount = (revQ.data?.revisions || []).filter((r) => r.status !== "completed").length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0 text-left space-y-0.5">
          <h1 className="font-display text-[30px] sm:text-[32px] font-bold tracking-[-0.025em] leading-[1.15] text-[var(--ink)] truncate">
            <TextDecode text="Learn" durationMs={360} />
          </h1>
          <p className="text-[13.5px] font-normal text-[var(--ink-muted)] truncate">
            Study, notes &amp; SSC CGL mocks
          </p>
        </div>
        <button
          type="button"
          onClick={() => switchTab("notes")}
          aria-label="Search notes"
          className="pressable h-10 w-10 rounded-full glass-pill flex items-center justify-center text-[var(--ink)] transition cursor-pointer shrink-0"
        >
          <Search className="h-[18px] w-[18px]" strokeWidth={2} />
        </button>
      </div>

      <SegmentedTabs
        value={tab}
        onChange={switchTab}
        items={[
          { value: "subjects", label: "Subjects" },
          { value: "notes", label: "Notes" },
          { value: "practice", label: "Practice" },
          { value: "current_affairs", label: "Affairs" },
          { value: "revision", label: "Revision", badge: dueRevCount },
          { value: "timer", label: "Timer" },
        ]}
      />

      {/* SUBJECTS */}
      {tab === "subjects" && (
        <div className="space-y-4">
          {/* Learning Progress Focal Card */}
          <button
            type="button"
            onClick={() => switchTab("practice")}
            className="pressable surface-card-tinted w-full rounded-[24px] p-4 flex items-center gap-4 text-left cursor-pointer transition"
          >
            <BooksStackArt className="w-12 h-11 shrink-0" />
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-muted)] truncate">
                Learning Progress
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-[22px] font-semibold tabular-nums text-[var(--ink)] leading-none">
                  {learningPct}%
                </span>
                <span className="text-xs font-medium text-[var(--ink-subtle)] tabular-nums">
                  {totalMastered}/{totalTopics} mastered
                </span>
              </div>
              <div className="h-2 rounded-full bg-[var(--surface-highest)] overflow-hidden max-w-sm">
                <div
                  className="h-full rounded-full bg-[var(--primary)] transition-all"
                  style={{ width: `${learningPct}%` }}
                />
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-[var(--ink-subtle)] shrink-0" strokeWidth={2} />
          </button>

          {/* Subjects Header */}
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h3 className="font-display text-[19px] font-bold tracking-[-0.02em] text-[var(--ink)] truncate">
              Subjects
            </h3>
            <span className="text-[12px] font-medium text-[var(--ink-muted)] tabular-nums">
              {subjects.length} subjects
            </span>
          </div>

          {subjectsQ.error && subjectsQ.data && (
            <InlineError
              offline={!online}
              message={online ? "Couldn't refresh subjects — showing saved list." : "Offline — showing saved subjects."}
              onRetry={() => subjectsQ.refetch()}
              retrying={subjectsQ.isFetching}
            />
          )}

          {subjectsQ.isLoading ? (
            <LearnSubjectsSkeleton />
          ) : subjectsQ.error && !subjectsQ.data ? (
            <ErrorState
              offline={!online}
              title="Unable to load subjects"
              description={subjectsQ.error instanceof ApiError ? subjectsQ.error.detail : "Check your connection and retry."}
              onRetry={() => subjectsQ.refetch()}
              retrying={subjectsQ.isFetching}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {subjects.map((s) => {
                const subjPct = s.topic_count > 0 ? Math.round((s.mastered_count / s.topic_count) * 100) : 0;
                return (
                  <SurfaceCard key={s.id} className="space-y-3 p-4 text-left">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-10 w-10 rounded-[14px] bg-[var(--secondary-container)]/85 text-[var(--on-secondary-container)] flex items-center justify-center shrink-0">
                          <BookOpen className="h-5 w-5" strokeWidth={2} />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--ink)] break-words">{s.name}</h3>
                          <p className="text-[12px] font-medium text-[var(--ink-muted)] tabular-nums">
                            {subjPct}% • {s.mastered_count}/{s.topic_count} • {s.study_hours}h
                          </p>
                        </div>
                      </div>
                      {s.is_system && <Badge tone="neutral">Core</Badge>}
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--surface-highest)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--brand-muted-blue)] dark:bg-[var(--secondary)] transition-all"
                        style={{ width: `${subjPct}%` }}
                      />
                    </div>
                    <div className="divide-y divide-[var(--line)]">
                      {s.topics.map((t) => (
                        <div key={t.id} className="py-1.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[13px] font-semibold text-[var(--ink)] break-words">{t.name}</div>
                            <div className="text-[11px] text-[var(--ink-subtle)] tabular-nums">
                              {t.attempts > 0 ? `${t.accuracy}% • ${t.attempts} Q` : "Not attempted"}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => { setEditTopic(t); setTMastery(t.mastery_status); setTConf(t.confidence); }}
                            className="pressable cursor-pointer shrink-0 min-h-[36px] inline-flex items-center px-1"
                          >
                            <Badge
                              className="py-1 px-3"
                              tone={
                                t.mastery_status === "mastered"
                                  ? "success"
                                  : t.mastery_status === "revising"
                                  ? "warning"
                                  : t.mastery_status === "learning"
                                  ? "accent"
                                  : "neutral"
                              }
                            >
                              {t.mastery_status.replace("_", " ")}
                            </Badge>
                          </button>
                        </div>
                      ))}
                    </div>
                  </SurfaceCard>
                );
              })}
            </div>
          )}

          {/* Quick Access 3-Tile Row */}
          <div className="space-y-2.5">
            <h3 className="font-display text-[19px] font-bold tracking-[-0.02em] text-[var(--ink)] truncate px-0.5">
              Quick Access
            </h3>
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => startQuiz.mutate("daily")}
                disabled={startQuiz.isPending}
                className="pressable surface-card rounded-[20px] p-3.5 flex flex-col items-start text-left gap-1.5 cursor-pointer transition"
              >
                <div className="h-9 w-9 rounded-[12px] bg-[var(--tertiary-container)]/85 text-[var(--on-tertiary-container)] flex items-center justify-center">
                  <Sparkles className="h-[18px] w-[18px]" strokeWidth={2} />
                </div>
                <div className="text-[12.5px] font-semibold text-[var(--ink)] truncate w-full">Daily Quiz</div>
                <div className="font-mono text-[10.5px] text-[var(--ink-subtle)] tabular-nums">10 Q • 10m</div>
              </button>

              <button
                type="button"
                onClick={() => switchTab("practice")}
                className="pressable surface-card rounded-[20px] p-3.5 flex flex-col items-start text-left gap-1.5 cursor-pointer transition"
              >
                <div className="h-9 w-9 rounded-[12px] bg-[var(--secondary-container)]/85 text-[var(--on-secondary-container)] flex items-center justify-center">
                  <Trophy className="h-[18px] w-[18px]" strokeWidth={2} />
                </div>
                <div className="text-[12.5px] font-semibold text-[var(--ink)] truncate w-full">Mock Test</div>
                <div className="font-mono text-[10.5px] text-[var(--ink-subtle)] tabular-nums">100 Q • 60m</div>
              </button>

              <button
                type="button"
                onClick={() => switchTab("revision")}
                className="pressable surface-card rounded-[20px] p-3.5 flex flex-col items-start text-left gap-1.5 cursor-pointer transition"
              >
                <div className="h-9 w-9 rounded-[12px] bg-[var(--card-inset)] text-[var(--ink)] flex items-center justify-center">
                  <Clock className="h-[18px] w-[18px]" strokeWidth={2} />
                </div>
                <div className="text-[12.5px] font-semibold text-[var(--ink)] truncate w-full">Revision</div>
                <div className="font-mono text-[10.5px] text-[var(--ink-subtle)] tabular-nums">{dueRevCount} due</div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NOTES */}
      {tab === "notes" && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="h-[18px] w-[18px] absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-subtle)]" strokeWidth={2} />
              <Input className="pl-10 rounded-full" placeholder="Search notes..." value={noteSearch} onChange={(e) => setNoteSearch(e.target.value)} />
            </div>
            <Button
              size="sm"
              variant="soft"
              disabled={!online}
              onClick={() => setSmartNoteOpen(true)}
              className="shrink-0 h-10 px-3.5"
            >
              <Sparkles className="h-4 w-4" strokeWidth={2} />
              Smart Note
            </Button>
          </div>
          {notesQ.error && notesQ.data && (
            <InlineError
              offline={!online}
              message={online ? "Couldn't refresh notes — showing saved notes." : "Offline — showing saved notes."}
              onRetry={() => notesQ.refetch()}
              retrying={notesQ.isFetching}
            />
          )}
          {notesQ.isLoading ? (
            <CardGridSkeleton cards={4} />
          ) : notesQ.error && !notesQ.data ? (
            <ErrorState
              offline={!online}
              title="Unable to load notes"
              description={notesQ.error instanceof ApiError ? notesQ.error.detail : "Check your connection and retry."}
              onRetry={() => notesQ.refetch()}
              retrying={notesQ.isFetching}
            />
          ) : !filteredNotes.length ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" strokeWidth={2} />}
              title="No notes"
              description="Save formulas, or generate a Smart Note."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button variant="soft" onClick={() => setSmartNoteOpen(true)} disabled={!online}>
                    <Sparkles className="h-[18px] w-[18px]" strokeWidth={2} /> Smart Note
                  </Button>
                  <Button onClick={() => { setEditNote(null); setNoteOpen(true); }} disabled={!online}>
                    <Plus className="h-[18px] w-[18px]" strokeWidth={2} /> Add Note
                  </Button>
                </div>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredNotes.map((n) => (
                <SurfaceCard key={n.id} className="space-y-2.5 text-left">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      {n.is_ai_generated && (
                        <Badge tone="accent">
                          <Sparkles className="h-3 w-3 mr-1" strokeWidth={2.2} />
                          Smart Note
                        </Badge>
                      )}
                      <h3 className="text-sm font-semibold text-[var(--ink)] break-words min-w-0">{n.title}</h3>
                    </div>
                    <button type="button" disabled={!online} onClick={() => togglePin.mutate(n)} aria-label="Pin note" className="pressable cursor-pointer shrink-0 p-1 disabled:opacity-45 disabled:cursor-not-allowed">
                      <Pin strokeWidth={2} className={cn("h-[18px] w-[18px]", n.pinned ? "text-[var(--highlight)] fill-[var(--highlight)]" : "text-[var(--ink-subtle)]")} />
                    </button>
                  </div>
                  <p className="text-xs text-[var(--ink-muted)] whitespace-pre-wrap line-clamp-4 break-words">{n.content}</p>
                  {n.ai_summary && (
                    <div className="rounded-xl bg-[var(--accent-soft)] p-2.5 text-[11px] text-[var(--ink)] break-words">
                      <strong>Summary:</strong> {n.ai_summary}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1">
                    {n.tags.map((tg) => <Badge key={tg} tone="neutral">#{tg}</Badge>)}
                  </div>
                  <div className="pt-2 border-t border-[var(--line)] flex items-center justify-between gap-2">
                    <Button
                      size="sm"
                      variant="soft"
                      loading={summarizeNote.isPending && summarizeNote.variables === n.id}
                      disabled={!online || summarizeNote.isPending}
                      onClick={() => summarizeNote.mutate(n.id)}
                    >
                      {!(summarizeNote.isPending && summarizeNote.variables === n.id) && <Sparkles className="h-4 w-4" strokeWidth={2} />}
                      {summarizeNote.isPending && summarizeNote.variables === n.id ? "Summarizing…" : "Summarize"}
                    </Button>
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" disabled={!online} onClick={() => { setEditNote(n); setNTitle(n.title); setNContent(n.content); setNTags(n.tags.join(", ")); setNSubj(n.subject_id || ""); setNoteOpen(true); }}>
                        Edit
                      </Button>
                      <Button size="icon" variant="ghost" loading={delNote.isPending && delNote.variables === n.id} disabled={!online} onClick={() => delNote.mutate(n.id)} aria-label="Delete note">
                        <Trash2 className="h-[18px] w-[18px] text-[var(--danger)]" strokeWidth={2} />
                      </Button>
                    </div>
                  </div>
                </SurfaceCard>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PRACTICE & SSC CGL MOCK TESTS */}
      {tab === "practice" && (
        <div className="space-y-4">
          {!online && (
            <InlineError offline message="Offline — reconnect to start quizzes or mock tests." />
          )}
          {/* Gemini-powered Daily Smart Quiz */}
          <SmartDailyQuizCard subjects={subjects} />
          {/* Primary SSC CGL Tier-I Full Mock Card */}
          <div className="hero-solid-blue rounded-[24px] p-5 text-[#f5f1e8] text-left">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#f5f1e8]/14 text-[#f5f1e8] text-[11px] font-semibold">
                    SSC CGL Tier-I
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#ffb547] text-[#1f1b15] font-mono text-[11px] font-semibold">
                    +2 / −0.5
                  </span>
                </div>
                <h3 className="font-display text-[20px] sm:text-[22px] font-bold tracking-[-0.02em] text-[#f5f1e8] truncate">
                  Tier-I Mock (100 Q)
                </h3>
                <p className="text-[12.5px] text-[#f5f1e8]/80 max-w-xl">
                  Quant • Reasoning • English • GA • 60 min • Max 200 marks
                </p>
              </div>
              <button
                type="button"
                disabled={!online || startQuiz.isPending}
                onClick={() => startQuiz.mutate("mock_100")}
                className="pressable shrink-0 inline-flex items-center justify-center gap-2 h-11 px-5 rounded-full bg-[#ffb547] text-[#1f1b15] font-semibold text-[13.5px] shadow-sm cursor-pointer disabled:opacity-50"
              >
                <Trophy className="h-[18px] w-[18px]" strokeWidth={2.2} />
                {startQuiz.isPending && startQuiz.variables === "mock_100" ? "Starting…" : "Start Mock"}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <SurfaceCard className="space-y-2.5 flex flex-col justify-between text-left">
              <div className="space-y-1">
                <Badge tone={dailyQ.data?.completed ? "success" : "accent"}>
                  {dailyQ.data?.completed ? "Done Today" : "Daily"}
                </Badge>
                <h4 className="text-sm font-semibold truncate">Daily Quiz (10 Q)</h4>
                <p className="text-xs text-[var(--ink-muted)]">10 min • +2 / −0.5</p>
              </div>
              <Button
                variant={dailyQ.data?.completed ? "secondary" : "primary"}
                loading={startQuiz.isPending && startQuiz.variables === "daily"}
                disabled={!online || startQuiz.isPending}
                onClick={() => startQuiz.mutate("daily")}
              >
                {dailyQ.data?.completed ? "Review Quiz" : "Start Quiz"}
              </Button>
            </SurfaceCard>

            <SurfaceCard className="space-y-2.5 flex flex-col justify-between text-left">
              <div className="space-y-1">
                <Badge tone="neutral">Sprint</Badge>
                <h4 className="text-sm font-semibold truncate">Quick Mock (25 Q)</h4>
                <p className="text-xs text-[var(--ink-muted)]">15 min • +2 / −0.5</p>
              </div>
              <Button
                variant="secondary"
                loading={startQuiz.isPending && startQuiz.variables === "mock_25"}
                disabled={!online || startQuiz.isPending}
                onClick={() => startQuiz.mutate("mock_25")}
              >
                Start 25 Q
              </Button>
            </SurfaceCard>

            <SurfaceCard className="space-y-2.5 flex flex-col justify-between text-left">
              <div className="space-y-1">
                <Badge tone="neutral">Half</Badge>
                <h4 className="text-sm font-semibold truncate">Mini Mock (50 Q)</h4>
                <p className="text-xs text-[var(--ink-muted)]">30 min • +2 / −0.5</p>
              </div>
              <Button
                variant="secondary"
                loading={startQuiz.isPending && startQuiz.variables === "mock_50"}
                disabled={!online || startQuiz.isPending}
                onClick={() => startQuiz.mutate("mock_50")}
              >
                Start 50 Q
              </Button>
            </SurfaceCard>
          </div>

          {/* Custom Topic Practice */}
          <SurfaceCard className="space-y-3 text-left">
            <h4 className="text-sm font-semibold truncate">Topic Practice</h4>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <Select value={pSubj} onChange={(e) => setPSubj(e.target.value)} aria-label="Practice subject">
                <option value="">All Subjects</option>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
              <Select value={pDiff} onChange={(e) => setPDiff(e.target.value)} aria-label="Practice difficulty">
                <option value="">All Levels</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </Select>
              <Select value={String(pCount)} onChange={(e) => setPCount(Number(e.target.value))} aria-label="Question count">
                {[5, 10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} questions</option>)}
              </Select>
              <Button
                loading={startQuiz.isPending && startQuiz.variables === "practice"}
                disabled={!online || startQuiz.isPending}
                onClick={() => startQuiz.mutate("practice")}
              >
                Start
              </Button>
            </div>
          </SurfaceCard>

          {/* Recent Attempts */}
          {(attemptsQ.data?.attempts || []).length > 0 && (
            <SurfaceCard className="space-y-2.5 text-left">
              <h4 className="text-sm font-semibold truncate">Recent Attempts</h4>
              <div className="divide-y divide-[var(--line)]">
                {attemptsQ.data!.attempts.slice(0, 8).map((a) => (
                  <div key={a.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--ink)] break-words">{quizModeLabel(a.mode)}</div>
                      <div className="text-[11px] text-[var(--ink-muted)]">
                        {formatShortDate(a.attempt_date)} • {a.completed_at ? `${a.score}/${a.max_score}` : "In progress"}
                      </div>
                    </div>
                    <Button size="sm" variant="soft" onClick={() => navigate(`/learn/quiz?id=${a.id}`)} className="shrink-0">
                      {a.completed_at ? "Review" : "Resume"}
                    </Button>
                  </div>
                ))}
              </div>
            </SurfaceCard>
          )}

          {/* Custom Question Bank */}
          {subjects.length > 0 && <QuestionBankManager subjects={subjects} />}
        </div>
      )}

      {/* CURRENT AFFAIRS & STATIC GK (Strictly Separated) */}
      {tab === "current_affairs" && <CurrentAffairsView />}

      {/* REVISION PLANNER */}
      {tab === "revision" && (
        <div className="space-y-4">
          <SurfaceCard className="space-y-3 text-left">
            <h3 className="text-sm font-semibold truncate">Spaced Revision Queue</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!revTitle.trim()) return;
                addRevision.mutate();
              }}
              className="flex gap-2"
            >
              <Input
                value={revTitle}
                onChange={(e) => setRevTitle(e.target.value)}
                placeholder="Topic or formula..."
                disabled={!online}
              />
              <Button type="submit" loading={addRevision.isPending} disabled={!online || !revTitle.trim()}>
                {!addRevision.isPending && <Plus className="h-[18px] w-[18px]" strokeWidth={2} />} Add
              </Button>
            </form>
            {!revTitle.trim() && online && (
              <DisabledHint>Enter a topic or formula to add.</DisabledHint>
            )}
          </SurfaceCard>

          {revQ.error && revQ.data && (
            <InlineError
              offline={!online}
              message={online ? "Couldn't refresh revisions — showing saved queue." : "Offline — showing saved revisions."}
              onRetry={() => revQ.refetch()}
              retrying={revQ.isFetching}
            />
          )}

          {revQ.isLoading ? (
            <RoutinesListSkeleton rows={3} />
          ) : revQ.error && !revQ.data ? (
            <ErrorState
              offline={!online}
              title="Unable to load revisions"
              description={revQ.error instanceof ApiError ? revQ.error.detail : "Check your connection and retry."}
              onRetry={() => revQ.refetch()}
              retrying={revQ.isFetching}
            />
          ) : !revQ.data?.revisions.length ? (
            <EmptyState
              icon={<RotateCcw className="h-5 w-5" strokeWidth={2} />}
              title="No revisions"
              description="Add topics for spaced review."
            />
          ) : (
            <div className="space-y-2">
              {revQ.data.revisions.map((r) => (
                <SurfaceCard key={r.id} className="p-3.5 flex items-center justify-between gap-3 text-left">
                  <div className="min-w-0">
                    <div className={cn("text-sm font-semibold break-words", r.status === "completed" && "line-through text-[var(--ink-muted)]")}>
                      {r.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-[var(--ink-muted)]">
                      <span>{formatShortDate(r.scheduled_date)}</span>
                      <Badge tone="neutral">{r.interval_days}d</Badge>
                      {r.is_overdue && <Badge tone="danger">Overdue</Badge>}
                      {r.is_due_today && <Badge tone="warning">Today</Badge>}
                      {r.status === "completed" && <Badge tone="success">Done</Badge>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {r.status === "pending" && (
                      <Button
                        size="sm"
                        variant="soft"
                        loading={completeRevision.isPending && completeRevision.variables === r.id}
                        disabled={!online}
                        onClick={() => completeRevision.mutate(r.id)}
                      >
                        <CheckCircle2 className="h-4 w-4" strokeWidth={2} /> Done
                      </Button>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      loading={deleteRevision.isPending && deleteRevision.variables === r.id}
                      disabled={!online}
                      onClick={() => deleteRevision.mutate(r.id)}
                      aria-label="Delete revision"
                    >
                      <Trash2 className="h-[18px] w-[18px] text-[var(--danger)]" strokeWidth={2} />
                    </Button>
                  </div>
                </SurfaceCard>
              ))}
            </div>
          )}
        </div>
      )}

      {/* STUDY TIMER & SESSION HISTORY */}
      {tab === "timer" && (
        <div className="space-y-4">
          <SurfaceCard className="p-5 text-left space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant={timerMode === "pomodoro" ? "primary" : "secondary"} onClick={() => setTimerMode("pomodoro")} disabled={Boolean(activeSession)}>
                Timer
              </Button>
              <Button size="sm" variant={timerMode === "stopwatch" ? "primary" : "secondary"} onClick={() => setTimerMode("stopwatch")} disabled={Boolean(activeSession)}>
                Stopwatch
              </Button>
            </div>
            {Boolean(activeSession) && (
              <DisabledHint>Stop the active session to switch mode.</DisabledHint>
            )}

            <div className="font-mono text-5xl sm:text-6xl font-semibold tabular-nums tracking-tight text-[var(--ink)]">
              {activeSession
                ? formatClock(timerMode === "pomodoro" ? remainingCountdown : elapsed)
                : formatClock(timerMode === "pomodoro" ? targetMins * 60 : 0)}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-w-xl">
              {timerMode === "pomodoro" && !activeSession && (
                <Select value={String(targetMins)} onChange={(e) => setTargetMins(Number(e.target.value))}>
                  {[15, 25, 45, 50, 60, 90].map((m) => <option key={m} value={m}>{m} min</option>)}
                </Select>
              )}
              <Select value={timerSubj} onChange={(e) => setTimerSubj(e.target.value)} disabled={Boolean(activeSession)}>
                <option value="">Any subject</option>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
              <Input
                value={timerNotes}
                onChange={(e) => setTimerNotes(e.target.value)}
                placeholder="Session note..."
                className={timerMode === "pomodoro" && !activeSession ? "" : "sm:col-span-2"}
              />
            </div>

            <div className="space-y-1.5">
              {activeSession ? (
                <Button size="lg" variant="danger" loading={stopTimer.isPending} disabled={!online} onClick={() => stopTimer.mutate(activeSession.id)}>
                  {!stopTimer.isPending && <Square className="h-[18px] w-[18px]" strokeWidth={2} />} Stop & Save
                </Button>
              ) : (
                <Button size="lg" loading={startTimer.isPending} disabled={!online} onClick={() => startTimer.mutate()}>
                  {!startTimer.isPending && <Play className="h-[18px] w-[18px]" strokeWidth={2} />} Start Focus
                </Button>
              )}
              {!online && (
                <DisabledHint>Timer sync requires an internet connection.</DisabledHint>
              )}
            </div>
          </SurfaceCard>

          <SurfaceCard className="space-y-3 text-left">
            <h4 className="text-sm font-semibold truncate">Session History</h4>
            {sessionsQ.error && !sessionsQ.data ? (
              <InlineError
                offline={!online}
                message={sessionsQ.error instanceof ApiError ? sessionsQ.error.detail : "Couldn't load session history."}
                onRetry={() => sessionsQ.refetch()}
                retrying={sessionsQ.isFetching}
              />
            ) : !sessionsQ.data?.sessions.filter((s) => s.ended_at).length ? (
              <p className="text-xs text-[var(--ink-muted)] py-3 text-left">No sessions yet.</p>
            ) : (
              <div className="divide-y divide-[var(--line)]">
                {sessionsQ.data!.sessions
                  .filter((s) => s.ended_at)
                  .map((s) => {
                    const subj = subjects.find((x) => x.id === s.subject_id);
                    return (
                      <div key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-[var(--ink)] flex items-center gap-2">
                            <Clock className="h-4 w-4 text-[var(--ink-muted)] shrink-0" strokeWidth={2} />
                            <span className="capitalize truncate">{s.session_type}</span>
                            {subj && <Badge tone="neutral">{subj.short_name}</Badge>}
                          </div>
                          <div className="text-[11.5px] font-normal text-[var(--ink-muted)] tabular-nums mt-0.5 break-words">
                            {formatShortDate(s.local_date)} • {formatDuration(s.duration_seconds)}
                            {s.notes ? ` • ${s.notes}` : ""}
                          </div>
                        </div>
                        <Button size="icon" variant="ghost" loading={delSession.isPending && delSession.variables === s.id} disabled={!online} onClick={() => delSession.mutate(s.id)} aria-label="Delete session">
                          <Trash2 className="h-[18px] w-[18px] text-[var(--danger)]" strokeWidth={2} />
                        </Button>
                      </div>
                    );
                  })}
              </div>
            )}
          </SurfaceCard>
        </div>
      )}

      {/* Modals */}
      <ModalSheet open={newSubjOpen} onClose={() => setNewSubjOpen(false)} title="Add Custom Subject">
        <form onSubmit={(e) => e.preventDefault()} className="space-y-4">
          <Field label="Subject Name"><Input value={subjName} onChange={(e) => setSubjName(e.target.value)} required placeholder="e.g., Computer Awareness" /></Field>
          <Field label="Short Name"><Input value={subjShort} onChange={(e) => setSubjShort(e.target.value)} placeholder="e.g., Comp" /></Field>
          <div className="space-y-2 pt-2">
            <SlideCommit
              label="Slide to add subject"
              doneLabel="Subject added"
              errorLabel="Add a name first"
              handleColor="#ffb547"
              trackColor={isDark ? "rgba(245, 241, 232, 0.14)" : "rgba(36, 36, 36, 0.10)"}
              labelColor={isDark ? "rgba(245,241,232,0.88)" : undefined}
              successColor={isDark ? "#5fd6a0" : "#1b7f56"}
              dangerColor={isDark ? "#ff9c8f" : "#bf3626"}
              holdMs={950}
              onConfirm={async () => {
                if (!subjName.trim()) throw new Error("Subject name is required.");
                return await createSubject.mutateAsync();
              }}
              onDone={() => window.setTimeout(() => setNewSubjOpen(false), 650)}
            />
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setNewSubjOpen(false)}
                className="text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] px-3 py-1.5 rounded-full cursor-pointer transition"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      </ModalSheet>

      <ModalSheet open={Boolean(editTopic)} onClose={() => setEditTopic(null)} title={editTopic?.name || "Topic Mastery"}>
        <div className="space-y-4">
          <Field label="Mastery Status">
            <Select value={tMastery} onChange={(e) => setTMastery(e.target.value as Topic["mastery_status"])}>
              <option value="not_started">Not started</option>
              <option value="learning">Learning</option>
              <option value="revising">Revising</option>
              <option value="mastered">Mastered</option>
            </Select>
          </Field>
          <Field label={`Confidence (${tConf}/5)`}>
            <input type="range" min={1} max={5} value={tConf} onChange={(e) => setTConf(Number(e.target.value))} className="w-full accent-[var(--primary)]" />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" disabled={saveMastery.isPending} onClick={() => setEditTopic(null)}>Cancel</Button>
            <Button loading={saveMastery.isPending} disabled={!online} onClick={() => saveMastery.mutate()}>
              {saveMastery.isPending ? "Saving…" : "Save Progress"}
            </Button>
          </div>
        </div>
      </ModalSheet>

      <ModalSheet open={noteOpen} onClose={() => setNoteOpen(false)} title={editNote ? "Edit Note" : "New Study Note"}>
        <form onSubmit={(e) => { e.preventDefault(); if (editNote && nTitle.trim()) saveNote.mutate(); }} className="space-y-4">
          <Field label="Title"><Input value={nTitle} onChange={(e) => setNTitle(e.target.value)} required /></Field>
          <Field label="Subject (optional)">
            <Select value={nSubj} onChange={(e) => setNSubj(e.target.value)}>
              <option value="">General</option>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
          <Field label="Content"><Textarea className="min-h-[160px]" value={nContent} onChange={(e) => setNContent(e.target.value)} required /></Field>
          <Field label="Tags (comma-separated)"><Input value={nTags} onChange={(e) => setNTags(e.target.value)} placeholder="formula, polity, revision" /></Field>
          {editNote ? (
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" disabled={saveNote.isPending} onClick={() => setNoteOpen(false)}>Cancel</Button>
              <Button type="submit" loading={saveNote.isPending} disabled={!online}>
                {saveNote.isPending ? "Saving…" : "Save Note"}
              </Button>
            </div>
          ) : (
            <div className="space-y-2 pt-1">
              <SlideCommit
                label="Slide to save note"
                doneLabel="Note saved"
                errorLabel="Add title & content"
                handleColor="#ffb547"
                trackColor={isDark ? "rgba(245, 241, 232, 0.14)" : "rgba(36, 36, 36, 0.10)"}
                labelColor={isDark ? "rgba(245,241,232,0.88)" : undefined}
                successColor={isDark ? "#5fd6a0" : "#1b7f56"}
                dangerColor={isDark ? "#ff9c8f" : "#bf3626"}
                holdMs={950}
                onConfirm={async () => {
                  if (!nTitle.trim() || !nContent.trim()) throw new Error("Title and content are required.");
                  return await saveNote.mutateAsync();
                }}
                onDone={() => window.setTimeout(() => setNoteOpen(false), 650)}
              />
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setNoteOpen(false)}
                  className="text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] px-3 py-1.5 rounded-full cursor-pointer transition"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </form>
      </ModalSheet>

      <ModalSheet
        open={Boolean(summaryPreview)}
        onClose={() => setSummaryPreview(null)}
        title="Smart Summary Preview"
        subtitle="Review before saving to your note."
      >
        {summaryPreview && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-canvas)] p-3.5 text-xs whitespace-pre-wrap leading-relaxed">
              {summaryPreview.text}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={saveSummary.isPending} onClick={() => setSummaryPreview(null)}>Cancel</Button>
              <Button loading={saveSummary.isPending} disabled={!online} onClick={() => saveSummary.mutate(summaryPreview)}>
                {saveSummary.isPending ? "Saving…" : "Save Summary to Note"}
              </Button>
            </div>
          </div>
        )}
      </ModalSheet>

      <SmartNotesModal
        open={smartNoteOpen}
        onClose={() => setSmartNoteOpen(false)}
        subjects={subjects}
      />

      {tab === "subjects" && (
        <FloatingActionButton
          icon={<Plus className="h-5 w-5" strokeWidth={2.4} />}
          label="Add Subject"
          onClick={() => setNewSubjOpen(true)}
          disabled={!online}
        />
      )}
      {tab === "notes" && (
        <FloatingActionButton
          icon={<Plus className="h-5 w-5" strokeWidth={2.4} />}
          label="New Note"
          onClick={() => {
            setEditNote(null);
            setNTitle("");
            setNContent("");
            setNTags("");
            setNSubj("");
            setNoteOpen(true);
          }}
          disabled={!online}
        />
      )}
    </div>
  );
}
