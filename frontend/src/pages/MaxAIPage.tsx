import React, { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  Attachment01Icon,
  Calendar03Icon,
  ChartLineData01Icon,
  File02Icon,
  Globe02Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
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
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import type { AIConversation, AIMessage, AIPendingAction, AIStatus } from "@/types/api";

const MAX_SOURCES: PromptBarSource[] = [
  {
    key: "upload",
    name: "Upload file",
    description: "Text, Markdown, CSV, JSON or code",
    icon: Attachment01Icon,
    attach: true,
  },
  { key: "tasks", name: "Tasks", description: "Today's schedule & priorities", icon: Calendar03Icon },
  { key: "habits", name: "Habits", description: "Active streaks & consistency", icon: Tick02Icon },
  { key: "notes", name: "Notes", description: "Your saved study notes", icon: File02Icon },
  { key: "weaknesses", name: "Weaknesses", description: "Quiz history & low-accuracy topics", icon: ChartLineData01Icon },
  { key: "ssc", name: "SSC CGL", description: "Tier-I syllabus & strategy", icon: Globe02Icon },
];

const MAX_COMMANDS: PromptBarCommand[] = [
  { key: "plan", name: "/plan", description: "Build a focused study schedule" },
  { key: "review", name: "/review", description: "Daily productivity review" },
  { key: "explain", name: "/explain", description: "Plain-English concept walkthrough" },
  { key: "habit", name: "/habit", description: "Propose a new daily habit" },
  { key: "quiz", name: "/quiz", description: "Practice SSC CGL questions" },
];

const MAX_MODELS: PromptBarModel[] = [
  { key: "gemini-3.5-flash-lite", name: "Gemini 3.5 Lite", tag: "Default" },
  { key: "gemini-4-hydrogen", name: "Gemini 4 Hydrogen", tag: "20/day" },
];

const MAX_EFFORTS = ["Quick", "Balanced", "Deep"];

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

function formatModelLabel(model?: string): string | null {
  if (!model) return null;
  const found = MAX_MODELS.find((m) => m.key === model);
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
            <AlertTriangle className="h-[18px] w-[18px] text-[var(--accent)] shrink-0 mt-0.5" />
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
            disabled={confirmMut.isPending || rejectMut.isPending}
            onClick={() => rejectMut.mutate()}
          >
            Cancel
          </Button>
          <Button
            size="sm"
            variant={isDestructive ? "danger" : "primary"}
            disabled={confirmMut.isPending || rejectMut.isPending}
            onClick={() => confirmMut.mutate()}
          >
            {confirmMut.isPending ? "Saving..." : isDestructive ? "Confirm Delete" : "Confirm & Save"}
          </Button>
        </div>
      )}
    </div>
  );
}

export function MaxAIPage() {
  const { user } = useAuth();
  const { resolvedTheme } = useTheme();
  const qc = useQueryClient();
  const [activeId, setActiveId] = useState<string | null>(null);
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

  const convsQ = useQuery({
    queryKey: ["ai-conversations"],
    queryFn: () => api.get<{ conversations: AIConversation[] }>("/api/ai/conversations"),
  });

  const conversations = convsQ.data?.conversations || [];
  const selectedId = activeId || conversations[0]?.id || null;

  const detailQ = useQuery({
    queryKey: ["ai-conversation", selectedId],
    queryFn: () =>
      api.get<{ conversation: AIConversation; messages: AIMessage[] }>(`/api/ai/conversations/${selectedId}`),
    enabled: Boolean(selectedId),
  });

  const messages = detailQ.data?.messages || [];

  const createConv = useMutation({
    mutationFn: () => api.post<AIConversation>("/api/ai/conversations", { title: "New Conversation" }),
    onSuccess: (c) => {
      setActiveId(c.id);
      setDrawerOpen(false);
      setChatError("");
      setAttachedFiles([]);
      qc.invalidateQueries({ queryKey: ["ai-conversations"] });
    },
  });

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
        setActiveId(convId);
        qc.invalidateQueries({ queryKey: ["ai-conversations"] });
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
  const recommendedModels = aiStatus?.recommended_models?.length
    ? aiStatus.recommended_models
    : ["gemini-3.5-flash-lite", "gemini-4-hydrogen"];

  const defaultModelKey =
    aiStatus?.model && MAX_MODELS.some((m) => m.key === aiStatus.model)
      ? aiStatus.model
      : MAX_MODELS[0].key;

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
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div>
          <h2 className="text-[24px] sm:text-[26px] font-bold tracking-[-0.025em] leading-tight text-[var(--ink)]">
            MAX AI
          </h2>
          <p className="text-[13px] font-medium text-[var(--ink-muted)]">Your Personal AI Assistant</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => createConv.mutate()}
              className="h-9 px-3 rounded-full surface-card inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--ink)] hover:bg-[var(--card-hover)] transition cursor-pointer"
              aria-label="Start new chat"
            >
              <Plus className="h-[17px] w-[17px]" />
              <span className="hidden sm:inline">New chat</span>
            </button>
          )}
          <Badge tone={aiStatus?.configured ? "success" : "warning"}>
            {aiStatus?.configured ? "Gemini Connected" : "Unconfigured"}
          </Badge>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="h-9 px-3 rounded-full surface-card inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--ink)] hover:bg-[var(--card-hover)] transition cursor-pointer tabular-nums"
            aria-label="Open conversations"
          >
            <MessageSquare className="h-[17px] w-[17px]" />
            <span>{conversations.length}</span>
          </button>
        </div>
      </div>

      {/* Compact single-row Gemini status bar (honest state + collapsible details) */}
      {!aiStatus?.configured && (
        <SurfaceCard className="px-3.5 py-2.5 border-[var(--warning)]/35 bg-[var(--warning-soft)]/35">
          <details className="group">
            <summary className="flex items-center justify-between gap-2 text-[12px] font-semibold text-[var(--ink)] cursor-pointer list-none select-none">
              <span className="flex items-center gap-2 min-w-0">
                <span className="h-2 w-2 rounded-full bg-[var(--warning)] shrink-0" />
                <span className="truncate">Gemini setup required (no fake replies)</span>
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
                  className="text-[11.5px] font-medium text-[var(--accent)] hover:underline inline-flex items-center gap-1"
                >
                  <RefreshCw className={cn("h-3.5 w-3.5", statusQ.isFetching && "animate-spin")} />
                  Check
                </span>
                <ChevronDown className="h-4 w-4 text-[var(--ink-muted)] transition-transform group-open:rotate-180" />
              </span>
            </summary>
            <div className="mt-2 pt-2 border-t border-[var(--line)] space-y-1.5 text-[11.5px] text-[var(--ink-muted)] leading-relaxed">
              <p>{aiStatus?.message || "Set your server-side Gemini API key to activate MAX AI."}</p>
              <p>
                Configure{" "}
                <code className="inline-block whitespace-nowrap px-1 py-0.5 rounded bg-[var(--card-solid)] border border-[var(--line)] text-[var(--ink)]">
                  GEMINI_API_KEY
                </code>{" "}
                and{" "}
                <code className="inline-block whitespace-nowrap px-1 py-0.5 rounded bg-[var(--card-solid)] border border-[var(--line)] text-[var(--ink)]">
                  GEMINI_MODEL
                </code>{" "}
                (default:{" "}
                <code className="inline-block whitespace-nowrap px-1 py-0.5 rounded bg-[var(--card-solid)] border border-[var(--line)] text-[var(--ink)]">
                  gemini-3.5-flash-lite
                </code>
                ) on the backend and restart.
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <span>Recommended free-tier models:</span>
                {recommendedModels.map((m) => (
                  <code
                    key={m}
                    className="inline-block whitespace-nowrap px-1.5 py-0.5 rounded bg-[var(--card-solid)] border border-[var(--line)] text-[var(--ink)]"
                  >
                    {m}
                  </code>
                ))}
              </div>
            </div>
          </details>
        </SurfaceCard>
      )}

      {/* Main Conversation-First Container (Gemini / ChatGPT inspired) */}
      <div className="flex flex-col min-h-[calc(100dvh-215px)] sm:min-h-[calc(100dvh-185px)] max-h-[calc(100dvh-185px)] lg:max-h-[calc(100dvh-135px)]">
        {/* Scrollable Chat History / Spacious Welcome State */}
        <div className="flex-1 overflow-y-auto pr-0.5 pb-4 flex flex-col">
          {messages.length === 0 && !sendMsg.isPending ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-8 sm:py-12 gap-4">
              <div className="relative flex items-center justify-center">
                <div
                  className="absolute inset-0 rounded-full blur-2xl opacity-45 dark:opacity-55 pointer-events-none"
                  style={{
                    background:
                      "radial-gradient(circle, rgba(66,133,244,0.45) 0%, rgba(124,93,250,0.28) 52%, transparent 75%)",
                    transform: "scale(1.45)",
                  }}
                />
                <MaxRobotMascot className="relative w-[86px] h-[86px] sm:w-[104px] sm:h-[104px] drop-shadow-[0_12px_26px_rgba(66,133,244,0.24)]" />
              </div>

              <div className="space-y-2 max-w-md">
                <h3 className="text-[28px] sm:text-[34px] font-bold tracking-[-0.03em] leading-tight text-[var(--ink)]">
                  Hello,{" "}
                  <span className="bg-gradient-to-r from-[#2575fc] via-[#7c5dfa] to-[#ec4899] bg-clip-text text-transparent">
                    {firstName}
                  </span>
                </h3>
                <p className="text-[15.5px] sm:text-[17px] font-normal text-[var(--ink-muted)] leading-relaxed">
                  How can I help you today?
                </p>
              </div>

              <p className="text-[12px] text-[var(--ink-subtle)] max-w-sm leading-relaxed pt-1">
                Use <code className="font-medium text-[var(--ink-muted)]">+</code> to attach text files or context,{" "}
                <code className="font-medium text-[var(--ink-muted)]">/</code> for commands. Important edits and deletes always ask for your confirmation.
              </p>
            </div>
          ) : (
            <div className="space-y-4 pt-1 pb-2">
              {messages.length > 0 && (
                <div className="flex items-center justify-center px-1 pb-1">
                  <span className="text-[11.5px] font-medium text-[var(--ink-subtle)] truncate max-w-[85%] px-3 py-1 rounded-full bg-[var(--card-solid)]/55 border border-[var(--line)]">
                    {detailQ.data?.conversation.title || "Conversation"}
                  </span>
                </div>
              )}

              {messages.map((m) => {
                const isUser = m.role === "user";
                const modelLabel = !isUser ? formatModelLabel(m.provider_meta?.model) : null;
                return (
                  <div
                    key={m.id}
                    className={cn(
                      "flex flex-col gap-2",
                      isUser ? "items-end ml-auto max-w-[88%] sm:max-w-[78%]" : "items-start mr-auto max-w-[94%] sm:max-w-[84%]"
                    )}
                  >
                    {!isUser && (
                      <div className="flex items-center gap-2 px-1">
                        <span className="h-6 w-6 rounded-full btn-rise-gradient text-white flex items-center justify-center shadow-sm">
                          <Sparkles className="h-3.5 w-3.5" />
                        </span>
                        <span className="text-[12.5px] font-semibold text-[var(--ink)]">MAX</span>
                        {modelLabel && (
                          <span className="text-[11px] font-normal text-[var(--ink-subtle)]">{modelLabel}</span>
                        )}
                      </div>
                    )}

                    <div
                      className={cn(
                        "rounded-[22px] px-4 py-3 text-[14.5px] font-normal whitespace-pre-wrap break-words",
                        isUser
                          ? "btn-rise-gradient text-white rounded-br-md leading-[1.58] shadow-[0_6px_18px_rgba(37,117,252,0.22)]"
                          : "surface-card text-[var(--ink)] rounded-tl-md leading-[1.65]"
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
                  <div className="flex items-center gap-2 px-1">
                    <span className="h-6 w-6 rounded-full btn-rise-gradient text-white flex items-center justify-center shadow-sm">
                      <Sparkles className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-[12.5px] font-semibold text-[var(--ink)]">MAX</span>
                  </div>
                  <div className="surface-card rounded-[22px] rounded-tl-md px-4 py-3 inline-flex items-center gap-2.5 text-[13px] font-medium text-[var(--ink-muted)]">
                    <span className="inline-flex items-center gap-1" aria-hidden="true">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#4285f4] animate-bounce [animation-delay:-0.3s]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-[#7c5dfa] animate-bounce [animation-delay:-0.15s]" />
                      <span className="h-1.5 w-1.5 rounded-full bg-[#ec4899] animate-bounce" />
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
          <div
            role="alert"
            className="mb-2.5 rounded-2xl bg-[var(--danger-soft)] border border-[var(--danger)]/30 px-4 py-2.5 text-[12.5px] font-medium text-[var(--danger)]"
          >
            {chatError}
          </div>
        )}

        {/* Hover.dev-style Rotating Multicolour Gradient Border + Upgraded PromptBar Composer */}
        <div className="pt-2 pb-1 w-full">
          <GradientGlowCard
            theme={isDark ? "dark" : "light"}
            active={sendMsg.isPending || listening}
            borderRadius={26}
            className="w-full"
          >
            <PromptBar
              placeholder={
                aiStatus?.configured
                  ? "Ask MAX anything…"
                  : "Ask anything… (reports unconfigured error)"
              }
              sources={MAX_SOURCES}
              commands={MAX_COMMANDS}
              models={MAX_MODELS}
              defaultModel={defaultModelKey}
              efforts={MAX_EFFORTS}
              defaultEffort="Balanced"
              busy={sendMsg.isPending}
              attachedFiles={attachedFiles}
              onRemoveAttachment={removeAttachment}
              onAttach={openFilePicker}
              listening={listening}
              onToggleDictate={hasSpeechSupport ? toggleDictation : undefined}
              appendDraft={appendDraft}
              onSend={(text, { model, effort }) => {
                handleSend(text, { model, effort });
              }}
              onStop={() => {
                abortRef.current?.abort();
                abortRef.current = null;
              }}
              background={isDark ? "rgba(17, 25, 46, 0.94)" : "rgba(255, 255, 255, 0.94)"}
              color={isDark ? "#f1f5ff" : "#0f1c38"}
              menuBackground={isDark ? "rgba(18, 27, 50, 0.97)" : "rgba(255, 255, 255, 0.98)"}
              sparkColor={isDark ? "#905bff" : "#7c5dfa"}
              sparkBoost={0.75}
              width="100%"
              radius={24}
              maxRows={6}
              morphDuration={240}
              squash={0.12}
              tilt={8}
              pressScale={0.96}
            />
          </GradientGlowCard>
        </div>
      </div>

      {/* Conversations Drawer */}
      <ModalSheet open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Conversations">
        <div className="space-y-2.5">
          <Button className="w-full" onClick={() => createConv.mutate()}>
            <Plus className="h-[18px] w-[18px]" /> New Conversation
          </Button>
          {conversations.length === 0 ? (
            <p className="text-[12.5px] text-[var(--ink-muted)] text-center py-6">No saved conversations yet.</p>
          ) : (
            conversations.map((c) => (
              <div
                key={c.id}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-2xl border p-3",
                  selectedId === c.id ? "border-[var(--accent)]/50 bg-[var(--accent-soft)]/45" : "border-[var(--line)]"
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveId(c.id);
                    setDrawerOpen(false);
                    setChatError("");
                    setAttachedFiles([]);
                  }}
                  className="text-left text-[13px] font-medium truncate flex-1 cursor-pointer"
                >
                  {c.title}
                </button>
                <Button size="icon" variant="ghost" onClick={() => deleteConv.mutate(c.id)} aria-label="Delete conversation">
                  <Trash2 className="h-[18px] w-[18px] text-[var(--danger)]" />
                </Button>
              </div>
            ))
          )}
        </div>
      </ModalSheet>
    </div>
  );
}
