import React, { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  FileText,
  Globe,
  LineChart,
  MessageSquare,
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
  type PromptBarAttachment,
  type PromptBarCommand,
  type PromptBarModel,
  type PromptBarSource,
} from "@/components/max/PromptBar";
import { MaxRobotMascot } from "@/components/ui/BrandArt";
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
import { useOnlineStatus } from "@/lib/pwa";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import type { AIConversation, AIMessage, AIModelsResponse, AIPendingAction, AIStatus } from "@/types/api";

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

const TEXT_EXTENSIONS = /\.(txt|md|csv|tsv|json|js|jsx|ts|tsx|py|html|css|sql|xml|yaml|yml|log|ini|cfg)$/i;
const MAX_FILE_BYTES = 120 * 1024; // 120 KB client-side cap
const MAX_MESSAGE_CHARS = 7600; // stays strictly below backend 8,000-char ChatRequest limit
const MAX_ATTACHMENT_CHARS = 5500;

interface UploadedTextFile extends PromptBarAttachment {
  content: string;
}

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

function formatModelLabel(model: string | undefined, models: PromptBarModel[]): string | null {
  if (!model) return null;
  const found = models.find((m) => m.key === model);
  return found ? found.name : model;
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
        "rounded-2xl border p-3.5 space-y-2.5",
        action.status === "pending" && isDestructive
          ? "border-[var(--danger)]/45 bg-[var(--danger-soft)]/55"
          : action.status === "pending"
          ? "border-[var(--accent)]/35 bg-[var(--accent-soft)]/45"
          : action.status === "confirmed"
          ? "border-[var(--success)]/35 bg-[var(--success-soft)]/45"
          : action.status === "failed"
          ? "border-[var(--danger)]/35 bg-[var(--danger-soft)]/35"
          : "border-[var(--line)] bg-[var(--card-inset)]"
      )}
    >
      <div className="flex items-start justify-between gap-2">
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
            <div className="text-[12.5px] font-semibold text-[var(--ink)]">{action.summary}</div>
            {action.status === "pending" && isDestructive && (
              <p className="text-[11.5px] text-[var(--danger)] font-medium mt-0.5">
                Destructive action — this permanently deletes data.
              </p>
            )}
            {action.status === "confirmed" && action.result_detail && (
              <p className="text-[11.5px] text-[var(--success)] mt-0.5">
                {action.result_detail.message}
                {action.result_detail.record_id ? ` (ID: ${action.result_detail.record_id.slice(0, 8)})` : ""}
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
          {action.status === "pending" ? "Needs Confirmation" : action.status}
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
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draftMode, setDraftMode] = useState(false);
  const [chatError, setChatError] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [attachedFiles, setAttachedFiles] = useState<UploadedTextFile[]>([]);
  const [appendDraft, setAppendDraft] = useState<{ text: string; id: number } | null>(null);
  const [listening, setListening] = useState(false);
  const appendCounter = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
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

  const modelsQ = useQuery({
    queryKey: ["ai-models"],
    queryFn: () => api.get<AIModelsResponse>("/api/ai/models"),
    staleTime: 60_000,
  });

  const convsQ = useQuery({
    queryKey: ["ai-conversations"],
    queryFn: () => api.get<{ conversations: AIConversation[] }>("/api/ai/conversations"),
  });

  const conversations = convsQ.data?.conversations || [];
  const selectedId = draftMode ? null : activeId || conversations[0]?.id || null;

  const detailQ = useQuery({
    queryKey: ["ai-conversation", selectedId],
    queryFn: () =>
      api.get<{ conversation: AIConversation; messages: AIMessage[] }>(`/api/ai/conversations/${selectedId}`),
    enabled: Boolean(selectedId),
  });

  const messages = detailQ.data?.messages || [];

  const startNewDraft = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setDraftMode(true);
    setActiveId(null);
    setDrawerOpen(false);
    setChatError("");
    setAttachedFiles([]);
  };

  const deleteConv = useMutation({
    mutationFn: (id: string) => api.delete(`/api/ai/conversations/${id}`),
    onSuccess: (_res, id) => {
      if (selectedId === id) setActiveId(null);
      qc.invalidateQueries({ queryKey: ["ai-conversations"] });
    },
  });

  const sendMsg = useMutation({
    mutationFn: async ({
      text,
      model,
      effort,
      titleHint,
    }: {
      text: string;
      model?: string;
      effort?: string;
      titleHint?: string;
    }) => {
      setChatError("");
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      let convId = selectedId;
      if (!convId) {
        const created = await api.post<AIConversation>(
          "/api/ai/conversations",
          { title: (titleHint || text).slice(0, 52) },
          { signal: controller.signal }
        );
        convId = created.id;
        setDraftMode(false);
        setActiveId(convId);
      }
      return api.post(
        `/api/ai/conversations/${convId}/chat`,
        {
          message: text,
          model: model || undefined,
          effort: effort || undefined,
        },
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
      qc.invalidateQueries({ queryKey: ["ai-models"] });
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

  const handleSend = (
    rawText: string,
    meta: { model?: PromptBarModel; effort: string }
  ) => {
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

    sendMsg.mutate({
      text: composed,
      model: meta.model?.key,
      effort: meta.effort,
      titleHint,
    });
  };

  const aiStatus = statusQ.data;
  const firstName = user?.name?.split(" ")[0] || "there";
  const isDark = resolvedTheme === "dark";
  const liveModels = modelsQ.data?.models ?? [];
  const modelOptions: PromptBarModel[] =
    liveModels.length > 0
      ? liveModels.map((m) => ({
          key: m.id,
          name: m.name,
          tag: m.status_label,
          warn: !m.available,
        }))
      : aiStatus?.model
      ? [{ key: aiStatus.model, name: aiStatus.model, tag: "Default" }]
      : [];

  const defaultModelKey =
    modelsQ.data?.default_model && modelOptions.some((m) => m.key === modelsQ.data?.default_model)
      ? modelsQ.data.default_model
      : aiStatus?.model && modelOptions.some((m) => m.key === aiStatus.model)
      ? aiStatus.model
      : modelOptions[0]?.key || "";

  return (
    <div className="space-y-3 max-w-3xl mx-auto">
      {/* Hidden real file input for text-based uploads */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".txt,.md,.csv,.tsv,.json,.js,.jsx,.ts,.tsx,.py,.html,.css,.sql,.xml,.yaml,.yml,.log,text/*"
        onChange={handleFileChange}
        className="hidden"
        aria-hidden="true"
      />

      {/* Minimal Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 text-left">
          <h2 className="text-[24px] sm:text-[26px] font-bold tracking-[-0.025em] leading-tight text-[var(--ink)] truncate">
            MAX AI
          </h2>
          <p className="text-[13px] font-medium text-[var(--ink-muted)] truncate">AI Assistant</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={startNewDraft}
              className="pressable h-9 px-3 rounded-full surface-card inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--ink)] hover:bg-[var(--card-hover)] cursor-pointer"
              aria-label="Start new chat"
            >
              <Plus className="h-[17px] w-[17px]" strokeWidth={2} />
              <span className="hidden sm:inline">New chat</span>
            </button>
          )}
          <Badge tone={aiStatus?.configured ? "success" : "warning"}>
            {aiStatus?.configured ? "Connected" : "Setup"}
          </Badge>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="pressable h-9 px-3 rounded-full surface-card inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--ink)] hover:bg-[var(--card-hover)] cursor-pointer tabular-nums"
            aria-label="Open conversations"
          >
            <MessageSquare className="h-[17px] w-[17px]" strokeWidth={2} />
            <span>{conversations.length}</span>
          </button>
        </div>
      </div>

      {/* Status / Models error notice */}
      {(statusQ.isError || modelsQ.isError) && online && (
        <InlineError
          message="Couldn't check MAX AI status or models."
          onRetry={() => {
            statusQ.refetch();
            modelsQ.refetch();
          }}
          retrying={statusQ.isFetching || modelsQ.isFetching}
        />
      )}

      {/* Compact single-row Gemini status bar (honest state + collapsible details) */}
      {!statusQ.isLoading && aiStatus && !aiStatus.configured && (
        <SurfaceCard className="px-3.5 py-2.5 border-[var(--warning)]/35 bg-[var(--warning-soft)]/35">
          <details className="group">
            <summary className="flex items-center justify-between gap-2 text-[12px] font-semibold text-[var(--ink)] cursor-pointer list-none select-none">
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
                    modelsQ.refetch();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      statusQ.refetch();
                      modelsQ.refetch();
                    }
                  }}
                  className="text-[11.5px] font-medium text-[var(--accent-text)] hover:underline inline-flex items-center gap-1"
                >
                  <RefreshCw className={cn("h-3.5 w-3.5", (statusQ.isFetching || modelsQ.isFetching) && "animate-spin")} strokeWidth={2} />
                  Check
                </span>
                <ChevronDown className="h-4 w-4 text-[var(--ink-muted)] transition-transform group-open:rotate-180" strokeWidth={2} />
              </span>
            </summary>
            <div className="mt-2 pt-2 border-t border-[var(--line)] space-y-1.5 text-[11.5px] text-[var(--ink-muted)] leading-relaxed text-left">
              <p>
                Set{" "}
                <code className="inline-block whitespace-nowrap px-1 py-0.5 rounded bg-[var(--card-inset)] border border-[var(--line)] text-[var(--ink)]">
                  GEMINI_API_KEY
                </code>{" "}
                on the backend and restart.
              </p>
            </div>
          </details>
        </SurfaceCard>
      )}

      {/* Keyboard-Safe Conversation Container */}
      <div className="flex flex-col flex-1 min-h-[calc(100dvh-230px)] sm:min-h-[calc(100dvh-190px)] lg:min-h-[calc(100dvh-135px)]">
        {/* Scrollable Chat History / Left-Aligned Welcome State */}
        <div className="flex-1 overflow-y-auto overscroll-contain pb-4 flex flex-col min-h-0">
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
                  <Button size="sm" variant="ghost" onClick={startNewDraft}>
                    New chat
                  </Button>
                }
              />
            </div>
          ) : messages.length === 0 && !sendMsg.isPending ? (
            <div className="flex-1 flex flex-col items-start justify-center text-left px-1 py-8 gap-4">
              <MaxRobotMascot className="w-16 h-16 sm:w-20 sm:h-20" />
              <div className="space-y-1.5 max-w-md">
                <h3 className="text-[26px] sm:text-[32px] font-bold tracking-[-0.03em] leading-tight text-[var(--ink)]">
                  Hello, <span className="text-[var(--accent-text)]">{firstName}</span>
                </h3>
                <p className="text-[15.5px] font-normal text-[var(--ink-muted)] leading-snug">
                  How can I help today?
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4 pt-1 pb-2 text-left">
              {messages.length > 0 && (
                <div className="flex items-center justify-start pb-1">
                  <span className="text-[12px] font-medium text-[var(--ink-subtle)] break-words px-3 py-1 rounded-full bg-[var(--card-solid)] border border-[var(--line)]">
                    {detailQ.data?.conversation.title || "Conversation"}
                  </span>
                </div>
              )}

              {messages.map((m) => {
                const isUser = m.role === "user";
                const modelLabel = !isUser ? formatModelLabel(m.provider_meta?.model, modelOptions) : null;
                return (
                  <div
                    key={m.id}
                    className={cn(
                      "flex flex-col gap-2 text-left",
                      isUser ? "items-end ml-auto max-w-[88%] sm:max-w-[78%]" : "items-start mr-auto max-w-[94%] sm:max-w-[84%]"
                    )}
                  >
                    {!isUser && (
                      <div className="flex items-center gap-2">
                        <span className="h-6 w-6 rounded-full bg-[var(--accent)] text-white flex items-center justify-center">
                          <Sparkles className="h-3.5 w-3.5" strokeWidth={2} />
                        </span>
                        <span className="text-[12.5px] font-semibold text-[var(--ink)]">MAX</span>
                        {modelLabel && (
                          <span className="text-[11px] font-normal text-[var(--ink-subtle)] truncate">{modelLabel}</span>
                        )}
                      </div>
                    )}

                    <div
                      className={cn(
                        "rounded-[20px] px-4 py-3 text-[14.5px] font-normal whitespace-pre-wrap break-words text-left",
                        isUser
                          ? "bg-[var(--accent)] text-white rounded-br-md leading-[1.55]"
                          : "surface-card text-[var(--ink)] rounded-tl-md leading-[1.6]"
                      )}
                    >
                      {m.content}
                    </div>

                    {m.pending_actions?.length > 0 && (
                      <div className="w-full space-y-2">
                        {m.pending_actions.map((act) => (
                          <PendingActionCard key={act.id} action={act} onResolved={handleActionResolved} />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {sendMsg.isPending && (
                <div className="flex flex-col gap-2 items-start mr-auto">
                  <div className="flex items-center gap-2">
                    <span className="h-6 w-6 rounded-full bg-[var(--accent)] text-white flex items-center justify-center">
                      <Sparkles className="h-3.5 w-3.5" strokeWidth={2} />
                    </span>
                    <span className="text-[12.5px] font-semibold text-[var(--ink)]">MAX</span>
                  </div>
                  <div className="surface-card rounded-[20px] rounded-tl-md px-4 py-3 inline-flex items-center gap-2.5 text-[13px] font-medium text-[var(--ink-muted)]">
                    <span className="inline-flex items-center gap-1" aria-hidden="true">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:-0.3s]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:-0.15s]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)] animate-bounce" />
                    </span>
                    <span>Thinking…</span>
                  </div>
                </div>
              )}

              <div ref={endRef} />
            </div>
          )}
        </div>

        {chatError && (
          <InlineError
            className="mb-2.5"
            offline={!online}
            message={chatError}
            onDismiss={() => setChatError("")}
          />
        )}

        {/* Solid Hairline PromptBar Composer */}
        <div className="pt-2 pb-1 w-full sticky bottom-0 bg-[var(--bg-canvas)] space-y-1.5">
          {!online && (
            <DisabledHint>Offline — reconnect to send messages to MAX.</DisabledHint>
          )}
          <GradientGlowCard
            theme={isDark ? "dark" : "light"}
            active={sendMsg.isPending || listening}
            borderRadius={20}
            className={cn("w-full", !online && "opacity-75")}
          >
            <PromptBar
              placeholder={
                !online
                  ? "Offline — reconnect to chat…"
                  : aiStatus?.configured
                  ? "Ask MAX anything…"
                  : "Ask anything… (API key required)"
              }
              sources={MAX_SOURCES}
              commands={MAX_COMMANDS}
              models={modelOptions}
              modelNote={modelsQ.data?.quota_note || undefined}
              defaultModel={defaultModelKey}
              efforts={[]}
              busy={sendMsg.isPending}
              attachedFiles={attachedFiles}
              onRemoveAttachment={removeAttachment}
              onAttach={openFilePicker}
              listening={listening}
              onToggleDictate={hasSpeechSupport ? toggleDictation : undefined}
              appendDraft={appendDraft}
              onSend={(text, { model }) => {
                if (!online) {
                  setChatError("You're offline. Reconnect to send your message.");
                  return;
                }
                handleSend(text, { model, effort: "" });
              }}
              onStop={() => {
                abortRef.current?.abort();
                abortRef.current = null;
              }}
              background={isDark ? "#1a394b" : "#ffffff"}
              color={isDark ? "#f3f6f8" : "#163344"}
              menuBackground={isDark ? "#1a394b" : "#ffffff"}
              sparkColor={isDark ? "#9dbbcb" : "#204b63"}
              sparkBoost={0}
              width="100%"
              radius={19}
              maxRows={5}
              morphDuration={200}
              squash={0.08}
              tilt={6}
              pressScale={0.96}
            />
          </GradientGlowCard>
        </div>
      </div>

      {/* Conversations Drawer */}
      <ModalSheet open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Conversations">
        <div className="space-y-2.5 text-left">
          <Button className="w-full" onClick={startNewDraft}>
            <Plus className="h-[18px] w-[18px]" strokeWidth={2} /> New Chat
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
            <p className="text-[13px] text-[var(--ink-muted)] text-left py-4">No conversations yet.</p>
          ) : (
            conversations.map((c) => (
              <div
                key={c.id}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-xl border p-3",
                  selectedId === c.id ? "border-[var(--accent)]/40 bg-[var(--accent-soft)]" : "border-[var(--line)] bg-[var(--card-inset)]"
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    setDraftMode(false);
                    setActiveId(c.id);
                    setDrawerOpen(false);
                    setChatError("");
                    setAttachedFiles([]);
                  }}
                  className="pressable text-left text-[13.5px] font-medium break-words flex-1 cursor-pointer text-[var(--ink)]"
                >
                  {c.title}
                </button>
                <Button
                  size="icon"
                  variant="ghost"
                  loading={deleteConv.isPending && deleteConv.variables === c.id}
                  disabled={!online}
                  onClick={() => deleteConv.mutate(c.id)}
                  aria-label="Delete conversation"
                >
                  <Trash2 className="h-[18px] w-[18px] text-[var(--danger)]" strokeWidth={2} />
                </Button>
              </div>
            ))
          )}
        </div>
      </ModalSheet>
    </div>
  );
}
