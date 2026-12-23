import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  CheckCircle2,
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
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  ModalSheet,
  SegmentedTabs,
  Select,
  Skeleton,
  SurfaceCard,
  Textarea,
} from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";
import { formatClock, formatDuration, formatShortDate, quizModeLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Note, QuizAttempt, QuizMode, RevisionItem, StudySession, Subject, Topic } from "@/types/api";

type LearnTab = "subjects" | "notes" | "practice" | "current_affairs" | "revision" | "timer";

export function LearnPage() {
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
    onSuccess: () => { toast.success("Subject added."); setNewSubjOpen(false); setSubjName(""); setSubjShort(""); qc.invalidateQueries({ queryKey: ["subjects"] }); },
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
    onSuccess: () => { toast.success("Note saved."); setNoteOpen(false); qc.invalidateQueries({ queryKey: ["notes"] }); },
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
    mutationFn: (id: string) => api.post<{ note_id: string; summary_preview: string }>("/api/ai/summarize-note", { note_id: id }),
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

  return (
    <div className="space-y-4">
      <SegmentedTabs
        value={tab}
        onChange={switchTab}
        items={[
          { value: "subjects", label: "Subjects" },
          { value: "notes", label: "Notes" },
          { value: "practice", label: "Practice & Mock" },
          { value: "current_affairs", label: "Current Affairs" },
          { value: "revision", label: "Revision" },
          { value: "timer", label: "Timer" },
        ]}
      />

      {/* SUBJECTS */}
      {tab === "subjects" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[var(--ink-muted)]">SSC CGL Tier-I subjects & custom topics with mastery tracking.</p>
            <Button size="sm" onClick={() => setNewSubjOpen(true)} className="shrink-0">
              <Plus className="h-3.5 w-3.5" /> Add Subject
            </Button>
          </div>
          {subjectsQ.isLoading ? (
            <Skeleton className="h-52 w-full" />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {subjects.map((s) => (
                <SurfaceCard key={s.id} className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3 w-3 rounded-full shrink-0"
                        style={{ backgroundColor: s.color }}
                      />
                      <div>
                        <h3 className="text-[14px] font-bold tracking-[-0.01em] text-[var(--ink)]">{s.name}</h3>
                        <p className="text-[11px] text-[var(--ink-muted)]">
                          {s.mastered_count}/{s.topic_count} mastered • {s.study_hours}h studied
                        </p>
                      </div>
                    </div>
                    {s.is_system && <Badge tone="neutral">Core</Badge>}
                  </div>
                  <div className="divide-y divide-[var(--line)]">
                    {s.topics.map((t) => (
                      <div key={t.id} className="py-1.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-semibold text-[var(--ink)] truncate">{t.name}</div>
                          <div className="text-[11px] text-[var(--ink-subtle)]">
                            {t.attempts > 0 ? `${t.accuracy}% accuracy (${t.attempts} Q)` : "No attempts yet"}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => { setEditTopic(t); setTMastery(t.mastery_status); setTConf(t.confidence); }}
                          className="cursor-pointer shrink-0 min-h-[36px] inline-flex items-center px-1"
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
              ))}
            </div>
          )}
        </div>
      )}

      {/* NOTES */}
      {tab === "notes" && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-subtle)]" />
              <Input className="pl-9" placeholder="Search notes..." value={noteSearch} onChange={(e) => setNoteSearch(e.target.value)} />
            </div>
            <Button onClick={() => { setEditNote(null); setNTitle(""); setNContent(""); setNTags(""); setNSubj(""); setNoteOpen(true); }}>
              <Plus className="h-4 w-4" /> Note
            </Button>
          </div>
          {notesQ.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : !filteredNotes.length ? (
            <EmptyState
              icon={<FileText className="h-6 w-6" />}
              title="No study notes yet"
              description="Capture formulas, vocabulary, and revision summaries tied to subjects."
              action={<Button onClick={() => { setEditNote(null); setNoteOpen(true); }}><Plus className="h-4 w-4" /> Add Note</Button>}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredNotes.map((n) => (
                <SurfaceCard key={n.id} className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-[var(--ink)]">{n.title}</h3>
                    <button type="button" onClick={() => togglePin.mutate(n)} aria-label="Pin note" className="cursor-pointer">
                      <Pin className={cn("h-4 w-4", n.pinned ? "text-[var(--accent)] fill-[var(--accent)]" : "text-[var(--ink-subtle)]")} />
                    </button>
                  </div>
                  <p className="text-xs text-[var(--ink-muted)] whitespace-pre-wrap line-clamp-4">{n.content}</p>
                  {n.ai_summary && (
                    <div className="rounded-xl bg-[var(--accent-soft)]/70 p-2.5 text-[11px] text-[var(--ink)]">
                      <strong>Saved Summary:</strong> {n.ai_summary}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1">
                    {n.tags.map((tg) => <Badge key={tg} tone="neutral">#{tg}</Badge>)}
                  </div>
                  <div className="pt-2 border-t border-[var(--line)] flex items-center justify-between gap-2">
                    <Button size="sm" variant="soft" onClick={() => summarizeNote.mutate(n.id)} disabled={summarizeNote.isPending}>
                      <Sparkles className="h-3.5 w-3.5" /> Summarize
                    </Button>
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => { setEditNote(n); setNTitle(n.title); setNContent(n.content); setNTags(n.tags.join(", ")); setNSubj(n.subject_id || ""); setNoteOpen(true); }}>
                        Edit
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => delNote.mutate(n.id)} aria-label="Delete note">
                        <Trash2 className="h-4 w-4 text-[var(--danger)]" />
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
        <div className="space-y-5">
          {/* Primary SSC CGL Tier-I Full Mock Card */}
          <SurfaceCard className="p-5 border-[var(--accent)]/30 bg-gradient-to-br from-[var(--accent-soft)] to-[var(--card)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <Badge tone="accent">SSC CGL Tier-I</Badge>
                  <Badge tone="warning">+2 / −0.5 Marking</Badge>
                </div>
                <h3 className="text-lg font-extrabold text-[var(--ink)]">Full Tier-I Mock Test (100 Questions)</h3>
                <p className="text-xs text-[var(--ink-muted)] max-w-xl">
                  25 Quant • 25 Reasoning • 25 English • 25 General Awareness • 60 minutes countdown • Max score 200 • Section switcher & full explanation review.
                </p>
              </div>
              <Button size="lg" onClick={() => startQuiz.mutate("mock_100")} disabled={startQuiz.isPending} className="shrink-0">
                <Trophy className="h-4 w-4" /> Start Full Mock
              </Button>
            </div>
          </SurfaceCard>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <SurfaceCard className="space-y-2.5 flex flex-col justify-between">
              <div className="space-y-1">
                <Badge tone={dailyQ.data?.completed ? "success" : "accent"}>
                  {dailyQ.data?.completed ? "Completed Today" : "1 Scored Attempt / Day"}
                </Badge>
                <h4 className="text-sm font-bold">Daily Quiz (10 Q)</h4>
                <p className="text-xs text-[var(--ink-muted)]">10 minutes • +2 / −0.5 mixed set</p>
              </div>
              <Button variant={dailyQ.data?.completed ? "secondary" : "primary"} onClick={() => startQuiz.mutate("daily")}>
                {dailyQ.data?.completed ? "Review Today's Quiz" : "Start Daily Quiz"}
              </Button>
            </SurfaceCard>

            <SurfaceCard className="space-y-2.5 flex flex-col justify-between">
              <div className="space-y-1">
                <Badge tone="neutral">Timed Sprint</Badge>
                <h4 className="text-sm font-bold">Quick Mock (25 Q)</h4>
                <p className="text-xs text-[var(--ink-muted)]">15 minutes • +2 / −0.5 balanced</p>
              </div>
              <Button variant="secondary" onClick={() => startQuiz.mutate("mock_25")}>
                Start 25-Q Mock
              </Button>
            </SurfaceCard>

            <SurfaceCard className="space-y-2.5 flex flex-col justify-between">
              <div className="space-y-1">
                <Badge tone="neutral">Half Test</Badge>
                <h4 className="text-sm font-bold">Mini Mock (50 Q)</h4>
                <p className="text-xs text-[var(--ink-muted)]">30 minutes • +2 / −0.5 balanced</p>
              </div>
              <Button variant="secondary" onClick={() => startQuiz.mutate("mock_50")}>
                Start 50-Q Mock
              </Button>
            </SurfaceCard>
          </div>

          {/* Custom Topic Practice */}
          <SurfaceCard className="space-y-3">
            <h4 className="text-sm font-bold">Topic / Subject Practice (+1 / 0, Untimed)</h4>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <Select value={pSubj} onChange={(e) => setPSubj(e.target.value)} aria-label="Practice subject">
                <option value="">All Subjects</option>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
              <Select value={pDiff} onChange={(e) => setPDiff(e.target.value)} aria-label="Practice difficulty">
                <option value="">All Difficulties</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </Select>
              <Select value={String(pCount)} onChange={(e) => setPCount(Number(e.target.value))} aria-label="Question count">
                {[5, 10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} questions</option>)}
              </Select>
              <Button onClick={() => startQuiz.mutate("practice")}>Start Practice</Button>
            </div>
          </SurfaceCard>

          {/* Recent Attempts */}
          {(attemptsQ.data?.attempts || []).length > 0 && (
            <SurfaceCard className="space-y-2.5">
              <h4 className="text-sm font-bold">Recent Attempts</h4>
              <div className="divide-y divide-[var(--line)]">
                {attemptsQ.data!.attempts.slice(0, 8).map((a) => (
                  <div key={a.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-[var(--ink)]">{quizModeLabel(a.mode)}</div>
                      <div className="text-[11px] text-[var(--ink-muted)]">
                        {formatShortDate(a.attempt_date)} • {a.completed_at ? `${a.score}/${a.max_score} marks` : "In progress"}
                      </div>
                    </div>
                    <Button size="sm" variant="soft" onClick={() => navigate(`/learn/quiz?id=${a.id}`)}>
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
          <SurfaceCard className="space-y-3">
            <h3 className="text-sm font-bold">Spaced-Repetition Revision Queue (1d → 3d → 7d → 14d → 30d)</h3>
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
                placeholder="Add a topic or formula to revise (e.g., Articles 12–35)"
              />
              <Button type="submit" disabled={addRevision.isPending}>
                <Plus className="h-4 w-4" /> Add
              </Button>
            </form>
          </SurfaceCard>

          {revQ.isLoading ? (
            <Skeleton className="h-36 w-full" />
          ) : !revQ.data?.revisions.length ? (
            <EmptyState
              icon={<RotateCcw className="h-6 w-6" />}
              title="No revision items scheduled"
              description="Add topics above and mark them reviewed to automatically advance intervals."
            />
          ) : (
            <div className="space-y-2">
              {revQ.data.revisions.map((r) => (
                <SurfaceCard key={r.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className={cn("text-sm font-semibold", r.status === "completed" && "line-through text-[var(--ink-muted)]")}>
                      {r.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-[var(--ink-muted)]">
                      <span>{formatShortDate(r.scheduled_date)}</span>
                      <Badge tone="neutral">{r.interval_days}d interval</Badge>
                      {r.is_overdue && <Badge tone="danger">Overdue</Badge>}
                      {r.is_due_today && <Badge tone="warning">Due Today</Badge>}
                      {r.status === "completed" && <Badge tone="success">Reviewed</Badge>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {r.status === "pending" && (
                      <Button size="sm" variant="soft" onClick={() => completeRevision.mutate(r.id)}>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Mark Reviewed
                      </Button>
                    )}
                    <Button size="icon" variant="ghost" onClick={() => deleteRevision.mutate(r.id)} aria-label="Delete revision">
                      <Trash2 className="h-4 w-4 text-[var(--danger)]" />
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
          <SurfaceCard className="p-6 text-center space-y-5">
            <div className="inline-flex gap-1.5">
              <Button size="sm" variant={timerMode === "pomodoro" ? "primary" : "secondary"} onClick={() => setTimerMode("pomodoro")} disabled={Boolean(activeSession)}>
                Pomodoro Countdown
              </Button>
              <Button size="sm" variant={timerMode === "stopwatch" ? "primary" : "secondary"} onClick={() => setTimerMode("stopwatch")} disabled={Boolean(activeSession)}>
                Free Stopwatch
              </Button>
            </div>

            <div className="text-5xl sm:text-6xl font-extrabold tabular-nums tracking-tight text-[var(--ink)]">
              {activeSession
                ? formatClock(timerMode === "pomodoro" ? remainingCountdown : elapsed)
                : formatClock(timerMode === "pomodoro" ? targetMins * 60 : 0)}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-w-xl mx-auto">
              {timerMode === "pomodoro" && !activeSession && (
                <Select value={String(targetMins)} onChange={(e) => setTargetMins(Number(e.target.value))}>
                  {[15, 25, 45, 50, 60, 90].map((m) => <option key={m} value={m}>{m} minutes</option>)}
                </Select>
              )}
              <Select value={timerSubj} onChange={(e) => setTimerSubj(e.target.value)} disabled={Boolean(activeSession)}>
                <option value="">No specific subject</option>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
              <Input
                value={timerNotes}
                onChange={(e) => setTimerNotes(e.target.value)}
                placeholder="Session goal / note..."
                className={timerMode === "pomodoro" && !activeSession ? "" : "sm:col-span-2"}
              />
            </div>

            <div>
              {activeSession ? (
                <Button size="lg" variant="danger" onClick={() => stopTimer.mutate(activeSession.id)} disabled={stopTimer.isPending}>
                  <Square className="h-4 w-4" /> Stop & Save Session
                </Button>
              ) : (
                <Button size="lg" onClick={() => startTimer.mutate()} disabled={startTimer.isPending}>
                  <Play className="h-4 w-4" /> Start Focus Session
                </Button>
              )}
            </div>
          </SurfaceCard>

          <SurfaceCard className="space-y-3">
            <h4 className="text-sm font-bold">Session History</h4>
            {!sessionsQ.data?.sessions.filter((s) => s.ended_at).length ? (
              <p className="text-xs text-[var(--ink-muted)] py-4 text-center">No completed study sessions logged yet.</p>
            ) : (
              <div className="divide-y divide-[var(--line)]">
                {sessionsQ.data!.sessions
                  .filter((s) => s.ended_at)
                  .map((s) => {
                    const subj = subjects.find((x) => x.id === s.subject_id);
                    return (
                      <div key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[var(--ink)] flex items-center gap-2">
                            <Clock className="h-3.5 w-3.5 text-[var(--accent)]" />
                            <span className="capitalize">{s.session_type}</span>
                            {subj && <Badge tone="neutral">{subj.short_name}</Badge>}
                          </div>
                          <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                            {formatShortDate(s.local_date)} • {formatDuration(s.duration_seconds)}
                            {s.notes ? ` • ${s.notes}` : ""}
                          </div>
                        </div>
                        <Button size="icon" variant="ghost" onClick={() => delSession.mutate(s.id)} aria-label="Delete session">
                          <Trash2 className="h-4 w-4 text-[var(--danger)]" />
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
        <form onSubmit={(e) => { e.preventDefault(); if (subjName.trim()) createSubject.mutate(); }} className="space-y-4">
          <Field label="Subject Name"><Input value={subjName} onChange={(e) => setSubjName(e.target.value)} required /></Field>
          <Field label="Short Name"><Input value={subjShort} onChange={(e) => setSubjShort(e.target.value)} placeholder="e.g., Comp" /></Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setNewSubjOpen(false)}>Cancel</Button>
            <Button type="submit">Add Subject</Button>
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
            <input type="range" min={1} max={5} value={tConf} onChange={(e) => setTConf(Number(e.target.value))} className="w-full accent-[var(--accent)]" />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditTopic(null)}>Cancel</Button>
            <Button onClick={() => saveMastery.mutate()}>Save Progress</Button>
          </div>
        </div>
      </ModalSheet>

      <ModalSheet open={noteOpen} onClose={() => setNoteOpen(false)} title={editNote ? "Edit Note" : "New Study Note"}>
        <form onSubmit={(e) => { e.preventDefault(); if (nTitle.trim()) saveNote.mutate(); }} className="space-y-4">
          <Field label="Title"><Input value={nTitle} onChange={(e) => setNTitle(e.target.value)} required /></Field>
          <Field label="Subject (optional)">
            <Select value={nSubj} onChange={(e) => setNSubj(e.target.value)}>
              <option value="">General</option>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
          <Field label="Content"><Textarea className="min-h-[160px]" value={nContent} onChange={(e) => setNContent(e.target.value)} required /></Field>
          <Field label="Tags (comma-separated)"><Input value={nTags} onChange={(e) => setNTags(e.target.value)} placeholder="formula, polity, revision" /></Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setNoteOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saveNote.isPending}>Save Note</Button>
          </div>
        </form>
      </ModalSheet>

      <ModalSheet
        open={Boolean(summaryPreview)}
        onClose={() => setSummaryPreview(null)}
        title="MAX AI Summary Preview"
        subtitle="Review before saving to your note."
      >
        {summaryPreview && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-canvas)] p-3.5 text-xs whitespace-pre-wrap leading-relaxed">
              {summaryPreview.text}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setSummaryPreview(null)}>Cancel</Button>
              <Button onClick={() => saveSummary.mutate(summaryPreview)}>Save Summary to Note</Button>
            </div>
          </div>
        )}
      </ModalSheet>
    </div>
  );
}
