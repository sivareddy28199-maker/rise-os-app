import React, { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  Globe,
  History,
  LineChart,
  Paperclip,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import GradientGlowCard from "@/components/max/GradientGlowCard";
import PromptBar, {
  type PromptBarCommand,
  type PromptBarSource,
} from "@/components/max/PromptBar";
import { MaxRobotMascot } from "@/components/ui/BrandArt";
import { TextDecode } from "@/components/ui/motion";
import {
  Badge,
  Button,
  ModalSheet,
  SurfaceCard,
} from "@/components/ui/primitives";
import {
  ChatMessagesSkeleton,
  DisabledHint,
  ErrorState,
  InlineError,
} from "@/components/ui/states";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatShortDate } from "@/lib/format";
import { useMaxChat, type UploadedTextFile } from "@/lib/maxChat";
import { useOnlineStatus } from "@/lib/pwa";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import type { AIConversation, AIMessage, AIPendingAction, AIStatus } from "@/types/api";

const MAX_SOURCES: PromptBarSource[] = [
  {
    key: "upload",
    name: "Upload file",
    description: "Text, Markdown, CSV, JSON or code",
    icon: Paperclip,
    attach: true,
  },
  { key: "tasks", name: "Tasks", description: "Today's schedule", icon: Calendar },
  { key: "habits", name: "Habits", description: "Active streaks", icon: Check },
  { key: "notes", name: "Notes", description: "Study notes", icon: FileText },
  { key: "weaknesses", name: "Weaknesses", description: "Low-accuracy topics", icon: LineChart },
  { key: "ssc", name: "SSC CGL", description: "Tier-I syllabus", icon: Globe },
];

const MAX_COMMANDS: PromptBarCommand[] = [
  { key: "plan", name: "/plan", description: "Build a focused study schedule" },
  { key: "review", name: "/review", description: "Daily productivity review" },
  { key: "explain", name: "/explain", description: "Plain-English concept walkthrough" },
  { key: "habit", name: "/habit", description: "Propose a new daily habit" },
  { key: "quiz", name: "/quiz", description: "Practice SSC CGL questions" },
];

const QUICK_PROMPTS = [
  {
    label: "Plan my afternoon",
    prompt: "Plan my afternoon around deep work and today's priorities.",
  },
  {
    label: "Review my streak",
    prompt: "Review my current streak, habits, and suggest one improvement.",
  },
  {
    label: "Quiz me on SSC CGL",
    prompt: "Ask me 3 quick SSC CGL Tier-I practice questions one at a time.",
  },
];

const TEXT_EXTENSIONS = /\.(txt|md|csv|tsv|json|js|jsx|ts|tsx|py|html|css|sql|xml|yaml|yml|log|ini|cfg)$/i;
const MAX_FILE_BYTES = 120 * 1024;
const MAX_MESSAGE_CHARS = 7600;
const MAX_ATTACHMENT_CHARS = 5500;

interface SpeechRecognitionResultLike {
  0: { transcript: string };
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function PendingActionCard({
  action,
  onResolved,
}: {
  action: AIPendingAction;
  onResolved: () => void;
}) {
  const isDestructive = action.risk_level === "destructive";

  const confirmMut = useMutation({
    mutationFn: () => api.post<AIPendingAction>(`/api/ai/actions/${action.id}/confirm`),
    onSuccess: (res) => {
      if (res.status === "confirmed") {
        toast.success(res.result_detail?.message || "Action confirmed and saved.");
      } else {
        toast.error(res.result_detail?.error || "Action could not be completed.");
      }
      onResolved();
    },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Could not confirm action."),
  });

  const rejectMut = useMutation({
    mutationFn: () => api.post<AIPendingAction>(`/api/ai/actions/${action.id}/reject`),
    onSuccess: () => {
      toast("Action cancelled — no changes saved.");
      onResolved();
    },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Could not cancel action."),
  });

  return (
    <div
      className={cn(
        "rounded-[18px] border p-3.5 space-y-2.5 rise-enter",
        action.status === "pending" && isDestructive
          ? "border-[var(--danger)]/45 bg-[var(--danger-soft)]/55"
          : action.status === "pending"
          ? "border-[var(--secondary)]/45 bg-[var(--secondary-container)]/35"
          : action.status === "confirmed"
          ? "border-[var(--success)]/35 bg-[var(--success-soft)]/45"
          : action.status === "failed"
          ? "border-[var(--danger)]/35 bg-[var(--danger-soft)]/35"
          : "border-[var(--line)] bg-[var(--card-inset)]"
      )}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          {isDestructive && action.status === "pending" ? (
            <ShieldAlert className="h-[18px] w-[18px] text-[var(--danger)] shrink-0 mt-0.5" />
          ) : action.status === "confirmed" ? (
            <CheckCircle2 className="h-[18px] w-[18px] text-[var(--success)] shrink-0 mt-0.5" />
          ) : action.status === "failed" || action.status === "rejected" ? (
            <XCircle className="h-[18px] w-[18px] text-[var(--ink-muted)] shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="h-[18px] w-[18px] text-[var(--accent-text)] shrink-0 mt-0.5" />
          )}
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-[var(--ink)] break-words">{action.summary}</div>
            {action.status === "pending" && isDestructive && (
              <p className="text-[11.5px] text-[var(--danger)] font-medium mt-0.5">
                Destructive action — this permanently deletes data.
              </p>
            )}
            {action.status === "confirmed" && action.result_detail && (
              <p className="text-[11.5px] text-[var(--success)] mt-0.5">
                {action.result_detail.message}
              </p>
            )}
            {action.status === "failed" && action.result_detail?.error && (
              <p className="text-[11.5px] text-[var(--danger)] mt-0.5">{action.result_detail.error}</p>
            )}
            {action.status === "rejected" && (
              <p className="text-[11.5px] text-[var(--ink-muted)] mt-0.5">Cancelled — no database changes made.</p>
            )}
          </div>
        </div>
        <Badge
          tone={
            action.status === "confirmed"
              ? "success"
              : action.status === "failed"
              ? "danger"
              : action.status === "rejected"
              ? "neutral"
              : isDestructive
              ? "danger"
              : "accent"
          }
        >
          {action.status === "pending" ? "Confirm" : action.status}
        </Badge>
      </div>

      {action.status === "pending" && (
        <div className="flex items-center justify-end gap-2">
          <Button
            size="sm"
            variant="secondary"
            loading={rejectMut.isPending}
            disabled={confirmMut.isPending}
            onClick={() => rejectMut.mutate()}
          >
            {rejectMut.isPending ? "Cancelling…" : "Cancel"}
          </Button>
          <Button
            size="sm"
            variant={isDestructive ? "danger" : "primary"}
            loading={confirmMut.isPending}
            disabled={rejectMut.isPending}
            onClick={() => confirmMut.mutate()}
          >
            {confirmMut.isPending ? "Saving…" : isDestructive ? "Confirm Delete" : "Confirm & Save"}
          </Button>
        </div>
      )}
    </div>
  );
}

export function MaxAIPage() {
  const online = useOnlineStatus();
  const { user } = useAuth();
  const { resolvedTheme } = useTheme();
  const qc = useQueryClient();
  const {
    activeId,
    setActiveId,
    attachedFiles,
    setAttachedFiles,
    chatError,
    setChatError,
    abortRef,
    startNewChat,
  } = useMaxChat();

  const [historyOpen, setHistoryOpen] = useState(false);
  const [appendDraft, setAppendDraft] = useState<{ text: string; id: number } | null>(null);
  const [listening, setListening] = useState(false);
  const appendCounter = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const hasSpeechSupport = Boolean(getSpeechRecognitionCtor());

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore cleanup error
      }
      recognitionRef.current = null;
    };
  }, []);

  const statusQ = useQuery({
    queryKey: ["ai-status"],
    queryFn: () => api.get<AIStatus>("/api/ai/status"),
  });

  const convsQ = useQuery({
    queryKey: ["ai-conversations"],
    queryFn: () => api.get<{ conversations: AIConversation[] }>("/api/ai/conversations"),
  });

  // Always show the in-memory active conversation (null = fresh chat on app open)
  const conversations = convsQ.data?.conversations || [];
  const selectedId = activeId;

  const detailQ = useQuery({
    queryKey: ["ai-conversation", selectedId],
    queryFn: () =>
      api.get<{ conversation: AIConversation; messages: AIMessage[] }>(`/api/ai/conversations/${selectedId}`),
    enabled: Boolean(selectedId),
  });

  const messages = selectedId ? detailQ.data?.messages || [] : [];

  const deleteConv = useMutation({
    mutationFn: (id: string) => api.delete(`/api/ai/conversations/${id}`),
    onSuccess: (_res, id) => {
      if (selectedId === id) setActiveId(null);
      qc.invalidateQueries({ queryKey: ["ai-conversations"] });
      toast.success("Conversation deleted.");
    },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Could not delete conversation."),
  });

  const sendMsg = useMutation({
    mutationFn: async ({
      text,
      titleHint,
    }: {
      text: string;
      titleHint?: string;
    }) => {
      setChatError("");
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      // Only create a persistent conversation when the first real message is sent
      let convId = selectedId;
      if (!convId) {
        const created = await api.post<AIConversation>(
          "/api/ai/conversations",
          { title: (titleHint || text).slice(0, 52) },
          { signal: controller.signal }
        );
        convId = created.id;
        setActiveId(convId);
      }

      return api.post(
        `/api/ai/conversations/${convId}/chat`,
        { message: text },
        { signal: controller.signal }
      );
    },
    onSuccess: () => {
      abortRef.current = null;
      qc.invalidateQueries({ queryKey: ["ai-conversations"] });
      qc.invalidateQueries({ queryKey: ["ai-conversation"] });
    },
    onError: (e: Error) => {
      abortRef.current = null;
      if (e instanceof ApiError && e.detail === "Request cancelled.") return;
      setChatError(e instanceof ApiError ? e.detail : "MAX AI could not respond.");
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["ai-conversations"] });
    },
  });

  useEffect(() => {
    if (messages.length === 0 && !sendMsg.isPending) return;
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, sendMsg.isPending]);

  const handleActionResolved = () => {
    qc.invalidateQueries({ queryKey: ["ai-conversation"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["tasks"] });
    qc.invalidateQueries({ queryKey: ["habits"] });
    qc.invalidateQueries({ queryKey: ["goals"] });
    qc.invalidateQueries({ queryKey: ["notes"] });
    qc.invalidateQueries({ queryKey: ["revisions"] });
    qc.invalidateQueries({ queryKey: ["analytics"] });
  };

  const openFilePicker = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (fileList.length === 0) return;

    const added: UploadedTextFile[] = [];
    for (const file of fileList) {
      const isText = file.type.startsWith("text/") || TEXT_EXTENSIONS.test(file.name);
      if (!isText) {
        toast.error(`"${file.name}" is not supported. Upload text, Markdown, CSV, JSON, or code files.`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        toast.error(`"${file.name}" exceeds the 120 KB limit.`);
        continue;
      }
      try {
        const rawText = await file.text();
        if (!rawText.trim()) {
          toast.error(`"${file.name}" is empty.`);
          continue;
        }
        const trimmed =
          rawText.length > MAX_ATTACHMENT_CHARS
            ? rawText.slice(0, MAX_ATTACHMENT_CHARS)
            : rawText;
        if (rawText.length > MAX_ATTACHMENT_CHARS) {
          toast.warning(`Only the first ${MAX_ATTACHMENT_CHARS.toLocaleString()} characters of "${file.name}" were attached.`);
        }
        added.push({
          id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          sizeLabel: formatBytes(file.size),
          content: trimmed,
        });
      } catch {
        toast.error(`Could not read "${file.name}".`);
      }
    }

    if (added.length > 0) {
      setAttachedFiles((prev) => [...prev, ...added].slice(0, 4));
      toast.success(added.length === 1 ? `Attached ${added[0].name}` : `Attached ${added.length} files`);
    }
  };

  const removeAttachment = (id: string) => {
    setAttachedFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const toggleDictation = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      toast.error("Voice input is not supported in this browser.");
      return;
    }

    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop error
      }
      setListening(false);
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = "en-IN";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = Array.from(event.results)
          .map((r) => r[0]?.transcript?.trim() ?? "")
          .filter(Boolean)
          .join(" ")
          .trim();
        if (transcript) {
          appendCounter.current += 1;
          setAppendDraft({ text: transcript, id: appendCounter.current });
        }
      };
      rec.onerror = (event) => {
        setListening(false);
        recognitionRef.current = null;
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          toast.error("Microphone permission denied. Allow mic access in your browser settings.");
        } else if (event.error === "no-speech") {
          toast("No speech detected. Try speaking closer to the mic.");
        } else if (event.error !== "aborted") {
          toast.error("Voice input failed. Please try again or type your message.");
        }
      };
      rec.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      recognitionRef.current = null;
      toast.error("Could not start voice input on this device.");
    }
  };

  const handleSend = (rawText: string) => {
    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setListening(false);
    }

    const baseText = rawText.trim();
    const filesSnapshot = attachedFiles;
    if (!baseText && filesSnapshot.length === 0) return;

    setAttachedFiles([]);

    let composed = baseText || "Please review the attached file(s).";
    if (filesSnapshot.length > 0) {
      const block = filesSnapshot
        .map((f) => `[Attached file: ${f.name}]\n${f.content}`)
        .join("\n\n");
      const combined = `${composed}\n\n${block}`;
      if (combined.length > MAX_MESSAGE_CHARS) {
        composed = combined.slice(0, MAX_MESSAGE_CHARS);
        toast.warning("Combined message was trimmed to fit the 8,000-character limit.");
      } else {
        composed = combined;
      }
    }

    const titleHint = baseText || (filesSnapshot[0] ? `File: ${filesSnapshot[0].name}` : "New Conversation");
    sendMsg.mutate({ text: composed, titleHint });
  };

  const aiStatus = statusQ.data;
  const firstName = user?.name?.trim().split(/\s+/)[0] || "there";
  const isDark = resolvedTheme === "dark";

  return (
    <div className="flex flex-col min-h-[calc(100dvh-136px)] lg:min-h-[calc(100dvh-96px)] max-w-3xl mx-auto">
      {/* Hidden real file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".txt,.md,.csv,.tsv,.json,.js,.jsx,.ts,.tsx,.py,.html,.css,.sql,.xml,.yaml,.yml,.log,text/*"
        onChange={handleFileChange}
        className="hidden"
        aria-hidden="true"
      />

      {/* Minimal Header Row */}
      <header className="flex items-center justify-between gap-3 pb-3 rise-enter">
        <div className="flex items-center gap-2.5 min-w-0 text-left">
          <div className="h-9 w-9 rounded-[12px] glass-pill flex items-center justify-center shrink-0">
            <Sparkles className="h-[18px] w-[18px] text-[var(--brand-pink)]" strokeWidth={2.2} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-[22px] sm:text-[24px] font-bold leading-none tracking-[-0.02em] text-[var(--ink)] truncate">
                <TextDecode text="MAX AI" durationMs={360} />
              </h1>
              <span
                className={cn(
                  "h-2 w-2 rounded-full shrink-0",
                  aiStatus?.configured ? "bg-[#1b7f56] dark:bg-[#5fd6a0]" : "bg-[var(--warning)]"
                )}
                title={aiStatus?.configured ? "Connected" : "Setup required"}
                aria-label={aiStatus?.configured ? "Connected" : "Setup required"}
              />
            </div>
            <p className="text-[12px] font-medium text-[var(--ink-muted)] truncate mt-0.5">
              Personal productivity assistant
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {(messages.length > 0 || selectedId) && (
            <button
              type="button"
              onClick={() => startNewChat()}
              className="pressable h-9 px-3 rounded-full glass-pill inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--ink)] hover:bg-[var(--card-hover)] cursor-pointer"
              aria-label="Start new chat"
            >
              <Plus className="h-[15px] w-[15px]" strokeWidth={2.4} />
              <span>New</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="pressable h-9 px-3 rounded-full glass-pill inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--ink)] hover:bg-[var(--card-hover)] cursor-pointer tabular-nums"
            aria-label={`Recent chats, ${conversations.length} conversations`}
          >
            <History className="h-[15px] w-[15px] text-[var(--ink-muted)]" strokeWidth={2.1} />
            <span>{conversations.length}</span>
          </button>
        </div>
      </header>

      {/* Honest Gemini Configuration Status Bar */}
      {!statusQ.isLoading && aiStatus && !aiStatus.configured && (
        <SurfaceCard className="mb-3 px-3.5 py-2.5 border-[var(--warning)]/35 bg-[var(--warning-soft)]/55 rise-enter rise-enter-1">
          <details className="group">
            <summary className="flex items-center justify-between gap-2 text-[12.5px] font-semibold text-[var(--ink)] cursor-pointer list-none select-none">
              <span className="flex items-center gap-2 min-w-0">
                <span className="h-2 w-2 rounded-full bg-[var(--warning)] shrink-0" />
                <span className="truncate">Gemini API key required</span>
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.preventDefault();
                    statusQ.refetch();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      statusQ.refetch();
                    }
                  }}
                  className="text-[12px] font-semibold text-[var(--accent-text)] hover:underline inline-flex items-center gap-1"
                >
                  <RefreshCw className={cn("h-3.5 w-3.5", statusQ.isFetching && "animate-spin")} strokeWidth={2} />
                  Check
                </span>
                <ChevronDown className="h-4 w-4 text-[var(--ink-muted)] transition-transform group-open:rotate-180" strokeWidth={2} />
              </span>
            </summary>
            <div className="mt-2 pt-2 border-t border-[var(--line)] space-y-1.5 text-[12px] text-[var(--ink-muted)] leading-relaxed text-left">
              <p>
                Set{" "}
                <code className="inline-block whitespace-nowrap px-1.5 py-0.5 rounded bg-[var(--card-inset)] border border-[var(--line)] text-[var(--ink)] font-mono">
                  GEMINI_API_KEY
                </code>{" "}
                on the backend and restart.
              </p>
            </div>
          </details>
        </SurfaceCard>
      )}

      {statusQ.isError && online && (
        <InlineError
          className="mb-3"
          message="Couldn't check MAX AI status."
          onRetry={() => statusQ.refetch()}
          retrying={statusQ.isFetching}
        />
      )}

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col justify-between min-h-0">
        <div className="flex-1 pb-4 flex flex-col min-h-0">
          {selectedId && detailQ.isLoading ? (
            <ChatMessagesSkeleton />
          ) : selectedId && detailQ.error && !detailQ.data ? (
            <div className="py-4">
              <ErrorState
                offline={!online}
                title="Unable to load conversation"
                description={detailQ.error instanceof ApiError ? detailQ.error.detail : "Check your connection and retry."}
                onRetry={() => detailQ.refetch()}
                retrying={detailQ.isFetching}
                secondaryAction={
                  <Button size="sm" variant="ghost" onClick={startNewChat}>
                    New chat
                  </Button>
                }
              />
            </div>
          ) : messages.length === 0 && !sendMsg.isPending ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-2 gap-5 rise-enter rise-enter-1">
              <MaxRobotMascot className="w-[72px] h-[72px]" />
              <div className="space-y-1.5 max-w-md">
                <h2 className="font-display text-[30px] sm:text-[34px] font-bold tracking-[-0.025em] leading-[1.14] text-[var(--ink)]">
                  Hello, {firstName}
                </h2>
                <p className="text-[15px] font-normal text-[var(--ink-muted)] leading-snug">
                  Ask anything, plan your day, or review your study progress.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 max-w-lg pt-1">
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp.label}
                    type="button"
                    disabled={!online}
                    onClick={() => handleSend(qp.prompt)}
                    className="pressable px-4 py-2 rounded-full glass-pill text-[12.5px] font-semibold text-[var(--ink)] hover:bg-[var(--card-hover)] cursor-pointer disabled:opacity-50"
                  >
                    {qp.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4 pt-1 pb-2 text-left">
              {messages.length > 0 && (
                <div className="flex items-center justify-center pb-1">
                  <span className="text-[11.5px] font-semibold text-[var(--ink-muted)] px-3.5 py-1 rounded-full glass-pill truncate max-w-[85%]">
                    {detailQ.data?.conversation.title || "Conversation"}
                  </span>
                </div>
              )}

              {messages.map((m) => {
                const isUser = m.role === "user";
                return (
                  <div
                    key={m.id}
                    className={cn(
                      "flex flex-col gap-2 text-left rise-enter",
                      isUser
                        ? "items-end ml-auto max-w-[85%] sm:max-w-[76%]"
                        : "items-start mr-auto max-w-[94%] sm:max-w-[84%]"
                    )}
                  >
                    <div className={cn("flex items-start gap-2.5", isUser && "flex-row-reverse")}>
                      {!isUser && (
                        <div className="w-8 h-8 rounded-[12px] glass-pill flex items-center justify-center shrink-0 mt-0.5">
                          <Sparkles className="h-[16px] w-[16px] text-[var(--brand-pink)]" strokeWidth={2.2} />
                        </div>
                      )}
                      <div
                        className={cn(
                          "px-4 py-3 text-[14px] font-normal whitespace-pre-wrap break-words text-left leading-[1.58]",
                          isUser
                            ? "bg-[var(--primary)] text-[var(--on-primary)] rounded-[22px] rounded-br-[8px] shadow-sm"
                            : "surface-card text-[var(--ink)] rounded-[22px] rounded-bl-[8px]"
                        )}
                      >
                        {m.content}
                      </div>
                    </div>

                    {m.pending_actions?.length > 0 && (
                      <div className={cn("w-full space-y-2", !isUser && "pl-10")}>
                        {m.pending_actions.map((act) => (
                          <PendingActionCard key={act.id} action={act} onResolved={handleActionResolved} />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {sendMsg.isPending && (
                <div className="flex items-start gap-2.5 mr-auto rise-enter">
                  <div className="w-8 h-8 rounded-[12px] glass-pill flex items-center justify-center shrink-0 mt-0.5">
                    <Sparkles className="h-[16px] w-[16px] text-[var(--brand-pink)] animate-pulse" strokeWidth={2.2} />
                  </div>
                  <div className="surface-card rounded-[22px] rounded-bl-[8px] px-4 py-3 inline-flex items-center gap-2.5 text-[13.5px] font-medium text-[var(--ink-muted)]">
                    <span className="inline-flex items-center gap-1" aria-hidden="true">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand-pink)] animate-bounce [animation-delay:-0.3s]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand-muted-blue)] animate-bounce [animation-delay:-0.15s]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--brand-navy)] dark:bg-[var(--primary)] animate-bounce" />
                    </span>
                    <span>Thinking…</span>
                  </div>
                </div>
              )}

              <div ref={endRef} />
            </div>
          )}
        </div>

        {/* Sticky Composer — positioned cleanly ABOVE the mobile floating bottom dock */}
        <div className="sticky bottom-[calc(max(env(safe-area-inset-bottom,0px),16px)+64px)] lg:bottom-4 z-20 pt-2 w-full space-y-2">
          {chatError && (
            <InlineError
              offline={!online}
              message={chatError}
              onDismiss={() => setChatError("")}
            />
          )}
          {!online && (
            <DisabledHint>Offline — reconnect to send messages to MAX.</DisabledHint>
          )}
          <GradientGlowCard
            theme={isDark ? "dark" : "light"}
            active={sendMsg.isPending || listening}
            borderRadius={28}
            className={cn("w-full shadow-lg", !online && "opacity-75")}
          >
            <PromptBar
              placeholder={
                !online
                  ? "Offline — reconnect to chat…"
                  : aiStatus?.configured
                  ? "Ask MAX anything..."
                  : "Ask anything... (API key required)"
              }
              sources={MAX_SOURCES}
              commands={MAX_COMMANDS}
              models={[]}
              efforts={[]}
              busy={sendMsg.isPending}
              attachedFiles={attachedFiles}
              onRemoveAttachment={removeAttachment}
              onAttach={openFilePicker}
              listening={listening}
              onToggleDictate={hasSpeechSupport ? toggleDictation : undefined}
              appendDraft={appendDraft}
              onSend={(text) => {
                if (!online) {
                  setChatError("You're offline. Reconnect to send your message.");
                  return;
                }
                handleSend(text);
              }}
              onStop={() => {
                abortRef.current?.abort();
                abortRef.current = null;
              }}
              background={isDark ? "rgba(36, 36, 36, 0.90)" : "rgba(255, 253, 248, 0.92)"}
              color={isDark ? "#f5f1e8" : "#242424"}
              menuBackground={isDark ? "#242424" : "#fffdf8"}
              sparkColor="#ffb547"
              sparkBoost={0}
              width="100%"
              radius={27}
              maxRows={5}
              morphDuration={200}
              squash={0.08}
              tilt={6}
              pressScale={0.96}
            />
          </GradientGlowCard>
        </div>
      </div>

      {/* Recent Chats Modal Sheet (portaled cleanly above dock & header) */}
      <ModalSheet
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="Recent Chats"
        subtitle={`${conversations.length} saved ${conversations.length === 1 ? "conversation" : "conversations"}`}
      >
        <div className="space-y-3">
          <Button
            className="w-full"
            onClick={() => {
              startNewChat();
              setHistoryOpen(false);
            }}
          >
            <Plus className="h-4 w-4" strokeWidth={2.4} />
            Start New Chat
          </Button>

          {convsQ.error && (
            <InlineError
              offline={!online}
              message="Couldn't load conversations."
              onRetry={() => convsQ.refetch()}
              retrying={convsQ.isFetching}
            />
          )}

          {conversations.length === 0 && !convsQ.isLoading ? (
            <p className="text-[13.5px] text-[var(--ink-muted)] py-6 text-center">
              No saved chats yet. Empty drafts are never stored.
            </p>
          ) : (
            <div className="divide-y divide-[var(--line)]">
              {conversations.map((c) => {
                const active = selectedId === c.id;
                return (
                  <div
                    key={c.id}
                    className={cn(
                      "flex items-center justify-between gap-2 py-2 px-2 rounded-[14px] transition-colors",
                      active && "bg-[var(--secondary-container)]/50"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveId(c.id);
                        setHistoryOpen(false);
                        setChatError("");
                        setAttachedFiles([]);
                      }}
                      className="pressable text-left flex-1 min-w-0 cursor-pointer space-y-0.5 py-1"
                    >
                      <div className="text-[14px] font-semibold text-[var(--ink)] truncate">
                        {c.title}
                      </div>
                      <div className="inline-flex items-center gap-1 text-[11.5px] text-[var(--ink-muted)] tabular-nums">
                        <Clock className="h-3 w-3" strokeWidth={2} />
                        {formatShortDate(c.updated_at.slice(0, 10))}
                      </div>
                    </button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-9 w-9 shrink-0"
                      loading={deleteConv.isPending && deleteConv.variables === c.id}
                      disabled={!online}
                      onClick={() => deleteConv.mutate(c.id)}
                      aria-label="Delete conversation"
                    >
                      <Trash2 className="h-4 w-4 text-[var(--danger)]" strokeWidth={2} />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </ModalSheet>
    </div>
  );
}
