import React, { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Lightbulb,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  Calendar03Icon,
  ChartLineData01Icon,
  File02Icon,
  Globe02Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { toast } from "sonner";
import ElectricBorder from "@/components/max/ElectricBorder";
import PromptBar, {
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

const QUICK_PROMPTS = [
  { text: "Plan my study schedule", icon: Calendar, bg: "bg-[#e8f1ff] dark:bg-[#2575fc]/20", color: "text-[#2575fc]" },
  { text: "Explain a topic simply", icon: Lightbulb, bg: "bg-[#fff4e5] dark:bg-[#e08209]/20", color: "text-[#e08209]" },
  { text: "Create a habit plan", icon: CheckCircle2, bg: "bg-[#e6f7f1] dark:bg-[#0ea371]/20", color: "text-[#0ea371]" },
  { text: "Analyze my performance", icon: BarChart3, bg: "bg-[#f0ecff] dark:bg-[#7c5dfa]/20", color: "text-[#7c5dfa]" },
  { text: "Answer SSC CGL questions", icon: BookOpen, bg: "bg-[#fff1e6] dark:bg-[#ea580c]/20", color: "text-[#ea580c]" },
];

const MAX_SOURCES: PromptBarSource[] = [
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
        <div className="flex items-start gap-2 min-w-0">
          {isDestructive && action.status === "pending" ? (
            <ShieldAlert className="h-4 w-4 text-[var(--danger)] shrink-0 mt-0.5" />
          ) : action.status === "confirmed" ? (
            <CheckCircle2 className="h-4 w-4 text-[var(--success)] shrink-0 mt-0.5" />
          ) : action.status === "failed" || action.status === "rejected" ? (
            <XCircle className="h-4 w-4 text-[var(--ink-muted)] shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-[var(--accent)] shrink-0 mt-0.5" />
          )}
          <div className="min-w-0">
            <div className="text-xs font-bold text-[var(--ink)]">{action.summary}</div>
            {action.status === "pending" && isDestructive && (
              <p className="text-[11px] text-[var(--danger)] font-medium mt-0.5">
                Destructive action — this permanently deletes data.
              </p>
            )}
            {action.status === "confirmed" && action.result_detail && (
              <p className="text-[11px] text-[var(--success)] mt-0.5">
                {action.result_detail.message}
                {action.result_detail.record_id ? ` (ID: ${action.result_detail.record_id.slice(0, 8)})` : ""}
              </p>
            )}
            {action.status === "failed" && action.result_detail?.error && (
              <p className="text-[11px] text-[var(--danger)] mt-0.5">{action.result_detail.error}</p>
            )}
            {action.status === "rejected" && (
              <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">Cancelled — no database changes made.</p>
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
  const [externalDraft, setExternalDraft] = useState<{ text: string; id: number } | null>(null);
  const draftCounter = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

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

  const createConv = useMutation({
    mutationFn: () => api.post<AIConversation>("/api/ai/conversations", { title: "New Conversation" }),
    onSuccess: (c) => {
      setActiveId(c.id);
      setDrawerOpen(false);
      setChatError("");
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
    }: {
      text: string;
      model?: string;
      effort?: string;
    }) => {
      setChatError("");
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      let convId = selectedId;
      if (!convId) {
        const created = await api.post<AIConversation>(
          "/api/ai/conversations",
          { title: text.slice(0, 52) },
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

  const applyQuickPrompt = (text: string) => {
    draftCounter.current += 1;
    setExternalDraft({ text, id: draftCounter.current });
  };

  const aiStatus = statusQ.data;
  const messages = detailQ.data?.messages || [];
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
    <div className="space-y-3">
      {/* Reference Header */}
      <div className="flex items-start justify-between gap-2 px-0.5">
        <div>
          <h2 className="text-[24px] sm:text-[26px] font-extrabold tracking-[-0.03em] leading-tight text-[var(--ink)]">
            MAX AI
          </h2>
          <p className="text-[13px] font-medium text-[var(--ink-muted)]">Your Personal AI Assistant</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Badge tone={aiStatus?.configured ? "success" : "warning"}>
            {aiStatus?.configured ? "Gemini Connected" : "Unconfigured"}
          </Badge>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="h-8 px-2.5 rounded-full surface-card inline-flex items-center gap-1 text-xs font-semibold text-[var(--ink)] cursor-pointer"
            aria-label="Open conversations"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>{conversations.length}</span>
          </button>
        </div>
      </div>

      {/* Compact single-row Gemini status bar (honest state + collapsible details) */}
      {!aiStatus?.configured && (
        <SurfaceCard className="px-3.5 py-2 border-[var(--warning)]/35 bg-[var(--warning-soft)]/35">
          <details className="group">
            <summary className="flex items-center justify-between gap-2 text-[11.5px] font-semibold text-[var(--ink)] cursor-pointer list-none select-none">
              <span className="flex items-center gap-2 min-w-0">
                <span className="h-2 w-2 rounded-full bg-[var(--warning)] shrink-0" />
                <span className="truncate">Gemini setup (no fake replies)</span>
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
                  className="text-[11px] font-semibold text-[var(--accent)] hover:underline inline-flex items-center gap-1"
                >
                  <RefreshCw className={cn("h-3 w-3", statusQ.isFetching && "animate-spin")} />
                  Check
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-[var(--ink-muted)] transition-transform group-open:rotate-180" />
              </span>
            </summary>
            <div className="mt-2 pt-2 border-t border-[var(--line)] space-y-1.5 text-[11px] text-[var(--ink-muted)] leading-relaxed">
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

      {/* Main Conversational Surface */}
      <div className="flex flex-col min-h-[450px] sm:min-h-[500px] max-h-[calc(100dvh-235px)] lg:max-h-[calc(100dvh-195px)]">
        {/* Messages / Mascot Welcome */}
        <div className="flex-1 overflow-y-auto space-y-3 pr-0.5 pb-2">
          {messages.length === 0 ? (
            <div className="space-y-3 py-1">
              {/* Mascot + Speech Bubble matching reference */}
              <div className="flex items-center gap-2.5 sm:gap-4 max-w-xl">
                <MaxRobotMascot className="w-[74px] h-[74px] sm:w-24 sm:h-24 shrink-0 drop-shadow-[0_10px_22px_rgba(59,130,246,0.22)]" />
                <div className="surface-card rounded-[24px] rounded-bl-lg px-4 py-3 sm:px-5 sm:py-4 flex-1 space-y-0.5">
                  <div className="text-[16px] sm:text-[18px] font-extrabold text-[var(--ink)]">
                    Hello {firstName}!
                  </div>
                  <p className="text-[12.5px] sm:text-[13.5px] text-[var(--ink-muted)] leading-snug">
                    I&apos;m MAX, your productivity assistant. How can I help you today?
                  </p>
                </div>
              </div>

              {/* Stacked Frosted Pill Prompt Chips */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {QUICK_PROMPTS.map(({ text, icon: Icon, bg, color }) => (
                  <button
                    key={text}
                    type="button"
                    onClick={() => applyQuickPrompt(text)}
                    className="surface-card rounded-full px-3.5 py-2.5 flex items-center gap-3 text-left text-[13px] font-semibold text-[var(--ink)] hover:bg-[var(--card-hover)] hover:-translate-y-[1px] transition cursor-pointer"
                  >
                    <span className={cn("h-7 w-7 rounded-full flex items-center justify-center shrink-0", bg)}>
                      <Icon className={cn("h-3.5 w-3.5", color)} />
                    </span>
                    <span className="truncate">{text}</span>
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-[var(--ink-subtle)] px-1">
                Try <code className="font-semibold">@</code> for context, <code className="font-semibold">/</code> for commands. Edits &amp; deletes always need confirmation.
              </p>
            </div>
          ) : (
            <div className="space-y-3 pb-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold text-[var(--ink-muted)] truncate">
                  {detailQ.data?.conversation.title || "Conversation"}
                </span>
                <Button size="sm" variant="soft" onClick={() => createConv.mutate()} className="h-7 px-2.5">
                  <Plus className="h-3 w-3" /> New Chat
                </Button>
              </div>
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={cn(
                    "flex flex-col gap-2 max-w-[90%] sm:max-w-[78%]",
                    m.role === "user" ? "ml-auto items-end" : "mr-auto items-start"
                  )}
                >
                  <div
                    className={cn(
                      "rounded-[22px] px-4 py-2.5 text-sm whitespace-pre-wrap leading-relaxed",
                      m.role === "user"
                        ? "btn-rise-gradient text-white rounded-br-md"
                        : "surface-card text-[var(--ink)] rounded-bl-md"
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
              ))}
              {sendMsg.isPending && (
                <div className="mr-auto surface-card rounded-[22px] rounded-bl-md px-4 py-2.5 text-xs font-medium text-[var(--ink-muted)] animate-pulse">
                  MAX is thinking…
                </div>
              )}
            </div>
          )}
        </div>

        {chatError && (
          <div
            role="alert"
            className="mb-2 rounded-2xl bg-[var(--danger-soft)] border border-[var(--danger)]/30 px-3.5 py-2 text-xs font-medium text-[var(--danger)]"
          >
            {chatError}
          </div>
        )}

        {/* React Bits ElectricBorder + PromptBar Chat Composer */}
        <div className="pt-2 pb-1">
          <ElectricBorder
            color={isDark ? "#60a5fa" : "#2575fc"}
            glowColor={isDark ? "#905bff" : "#7c5dfa"}
            speed={1.25}
            chaos={0.45}
            spread={0.45}
            strands={3}
            thickness={1.2}
            glow={isDark ? 0.65 : 0.5}
            intensity={isDark ? 0.85 : 0.72}
            arcs={0.85}
            flicker={0.4}
            borderRadius={24}
            offset={0}
            active={true}
            intro={true}
            interactive={true}
            cursorRadius={90}
            theme={isDark ? "dark" : "light"}
            className="w-full"
          >
            <PromptBar
              placeholder={
                aiStatus?.configured
                  ? "Ask MAX anything… (@ context, / commands)"
                  : "Ask anything… (reports unconfigured error)"
              }
              sources={MAX_SOURCES}
              commands={MAX_COMMANDS}
              models={MAX_MODELS}
              defaultModel={defaultModelKey}
              efforts={MAX_EFFORTS}
              defaultEffort="Balanced"
              busy={sendMsg.isPending}
              externalDraft={externalDraft}
              onSend={(text, { model, effort }) => {
                sendMsg.mutate({
                  text,
                  model: model?.key,
                  effort,
                });
              }}
              onStop={() => {
                abortRef.current?.abort();
                abortRef.current = null;
              }}
              background={isDark ? "rgba(18, 27, 50, 0.90)" : "rgba(255, 255, 255, 0.90)"}
              color={isDark ? "#f1f5ff" : "#0f1c38"}
              menuBackground={isDark ? "rgba(18, 27, 50, 0.96)" : "rgba(255, 255, 255, 0.97)"}
              sparkColor={isDark ? "#905bff" : "#7c5dfa"}
              sparkBoost={1}
              width="100%"
              radius={24}
              maxRows={4}
              morphDuration={240}
              squash={0.12}
              tilt={8}
              pressScale={0.96}
            />
          </ElectricBorder>
        </div>
      </div>

      {/* Conversations Drawer */}
      <ModalSheet open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Conversations">
        <div className="space-y-2">
          <Button className="w-full" onClick={() => createConv.mutate()}>
            <Plus className="h-4 w-4" /> New Conversation
          </Button>
          {conversations.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)] text-center py-6">No saved conversations yet.</p>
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
                  }}
                  className="text-left text-xs font-semibold truncate flex-1 cursor-pointer"
                >
                  {c.title}
                </button>
                <Button size="icon" variant="ghost" onClick={() => deleteConv.mutate(c.id)} aria-label="Delete conversation">
                  <Trash2 className="h-4 w-4 text-[var(--danger)]" />
                </Button>
              </div>
            ))
          )}
        </div>
      </ModalSheet>
    </div>
  );
}
