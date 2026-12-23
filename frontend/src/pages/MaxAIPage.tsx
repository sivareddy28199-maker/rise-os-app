import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  Input,
  ModalSheet,
  SurfaceCard,
} from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { AIConversation, AIMessage, AIPendingAction, AIStatus } from "@/types/api";

const QUICK_PROMPTS = [
  "Plan my day around tasks and weak topics",
  "Analyze weaknesses from my quiz history",
  "Give me today's performance review",
  "Create a habit to revise 20 vocab words",
  "Build a 7-day SSC CGL revision plan",
  "Summarize my highest-priority goals",
];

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
  const qc = useQueryClient();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [chatError, setChatError] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);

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
    mutationFn: async (text: string) => {
      setChatError("");
      let convId = selectedId;
      if (!convId) {
        const created = await api.post<AIConversation>("/api/ai/conversations", { title: text.slice(0, 52) });
        convId = created.id;
        setActiveId(convId);
        qc.invalidateQueries({ queryKey: ["ai-conversations"] });
      }
      return api.post(`/api/ai/conversations/${convId}/chat`, { message: text });
    },
    onSuccess: () => {
      setInput("");
      qc.invalidateQueries({ queryKey: ["ai-conversations"] });
      qc.invalidateQueries({ queryKey: ["ai-conversation"] });
    },
    onError: (e: Error) => {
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

  const aiStatus = statusQ.data;
  const messages = detailQ.data?.messages || [];
  const recommendedModels = aiStatus?.recommended_models?.length
    ? aiStatus.recommended_models
    : ["gemini-4-hydrogen", "gemini-3.5-flash-lite"];

  return (
    <div className="space-y-3">
      {/* Compact single-row provider status bar (keeps prompts & composer above the fold on mobile) */}
      <SurfaceCard
        className={cn(
          "px-3.5 py-2.5 sm:px-4 sm:py-3",
          aiStatus?.configured
            ? "border-[var(--success)]/30 bg-[var(--success-soft)]/30"
            : "border-[var(--warning)]/35 bg-[var(--warning-soft)]/35"
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <span
              className={cn(
                "h-2 w-2 rounded-full shrink-0",
                aiStatus?.configured ? "bg-[var(--success)]" : "bg-[var(--warning)]"
              )}
              aria-hidden="true"
            />
            <span className="text-xs sm:text-sm font-bold text-[var(--ink)] whitespace-nowrap">
              <span className="sm:hidden">Gemini</span>
              <span className="hidden sm:inline">{aiStatus?.provider || "Google Gemini"}</span>
            </span>
            <Badge tone={aiStatus?.configured ? "success" : "warning"}>
              {aiStatus?.configured ? "Connected" : "Unconfigured"}
            </Badge>
            {aiStatus?.model && (
              <span className="hidden md:inline text-[11px] text-[var(--ink-muted)] truncate">
                {aiStatus.model}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => statusQ.refetch()}
              disabled={statusQ.isFetching}
              className="h-8 px-2.5"
              aria-label="Check provider status"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", statusQ.isFetching && "animate-spin")} />
              <span className="hidden sm:inline">Check</span>
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setDrawerOpen(true)}
              className="h-8 px-2.5"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>
                Chats{conversations.length > 0 ? ` (${conversations.length})` : ""}
              </span>
            </Button>
          </div>
        </div>

        {!aiStatus?.configured && (
          <details className="group mt-2 border-t border-[var(--line)] pt-2">
            <summary className="flex items-center justify-between gap-2 text-[11px] font-medium text-[var(--ink-muted)] cursor-pointer list-none select-none">
              <span>Setup details — no fake responses are ever shown</span>
              <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180 shrink-0" />
            </summary>
            <div className="mt-2 space-y-1.5 text-[11px] text-[var(--ink-muted)] leading-relaxed">
              <p>{aiStatus?.message || "Set your server-side Gemini API key to activate MAX AI."}</p>
              <p>
                Configure{" "}
                <code className="inline-block whitespace-nowrap px-1 py-0.5 rounded bg-[var(--card)] border border-[var(--line)] text-[var(--ink)]">
                  GEMINI_API_KEY
                </code>{" "}
                and{" "}
                <code className="inline-block whitespace-nowrap px-1 py-0.5 rounded bg-[var(--card)] border border-[var(--line)] text-[var(--ink)]">
                  GEMINI_MODEL
                </code>{" "}
                (default:{" "}
                <code className="inline-block whitespace-nowrap px-1 py-0.5 rounded bg-[var(--card)] border border-[var(--line)] text-[var(--ink)]">
                  gemini-4-hydrogen
                </code>
                ) on the backend and restart. Keys remain strictly server-side.
              </p>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span>Recommended free-tier models:</span>
                {recommendedModels.map((m) => (
                  <code
                    key={m}
                    className="inline-block whitespace-nowrap px-1.5 py-0.5 rounded bg-[var(--card)] border border-[var(--line)] text-[var(--ink)]"
                  >
                    {m}
                  </code>
                ))}
              </div>
            </div>
          </details>
        )}
      </SurfaceCard>

      {/* Main Chat Container */}
      <SurfaceCard className="p-3.5 sm:p-5 flex flex-col min-h-[380px] sm:min-h-[460px] max-h-[calc(100dvh-230px)] lg:max-h-[calc(100dvh-180px)]">
        <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[var(--line)]">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[var(--ink)] truncate">
              {detailQ.data?.conversation.title || "Ask MAX"}
            </h2>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Edits and deletions require your confirmation.
            </p>
          </div>
          <Button size="sm" variant="soft" onClick={() => createConv.mutate()} className="h-8 shrink-0">
            <Plus className="h-3.5 w-3.5" /> New
          </Button>
        </div>

        {/* Messages / Empty Welcome */}
        <div className="flex-1 overflow-y-auto space-y-3 pr-1">
          {messages.length === 0 ? (
            <div className="py-4 sm:py-8 space-y-4">
              <div className="text-center space-y-2">
                <div className="mx-auto h-11 w-11 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div className="space-y-0.5 max-w-md mx-auto">
                  <h3 className="text-sm sm:text-base font-bold text-[var(--ink)]">How can MAX help today?</h3>
                  <p className="text-xs text-[var(--ink-muted)]">
                    Ask for study plans, concept explanations, weakness analysis, or safe action proposals.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-w-3xl mx-auto">
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    onClick={() => setInput(qp)}
                    className="rounded-xl border border-[var(--line)] bg-[var(--card-inset)] px-3 py-2.5 text-left text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]/40 hover:bg-[var(--card-hover)] transition cursor-pointer"
                  >
                    {qp}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={cn(
                  "flex flex-col gap-2 max-w-[92%] sm:max-w-[80%]",
                  m.role === "user" ? "ml-auto items-end" : "mr-auto items-start"
                )}
              >
                <div
                  className={cn(
                    "rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap leading-relaxed",
                    m.role === "user"
                      ? "bg-[var(--accent)] text-white shadow-xs"
                      : "bg-[var(--card-inset)] border border-[var(--line)] text-[var(--ink)]"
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
            ))
          )}
        </div>

        {chatError && (
          <div
            role="alert"
            className="mt-2.5 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger)]/30 px-3.5 py-2 text-xs font-medium text-[var(--danger)]"
          >
            {chatError}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!input.trim() || sendMsg.isPending) return;
            sendMsg.mutate(input.trim());
          }}
          className="mt-2.5 pt-2.5 border-t border-[var(--line)] flex items-center gap-2"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              aiStatus?.configured
                ? "Ask MAX to explain, plan, or prepare an action..."
                : "Gemini not configured — sending reports an honest error..."
            }
          />
          <Button type="submit" disabled={sendMsg.isPending || !input.trim()} aria-label="Send message">
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </SurfaceCard>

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
                  "flex items-center justify-between gap-2 rounded-xl border p-3",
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
