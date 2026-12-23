import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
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
  "Plan my day around my tasks and weak topics",
  "Analyze my weaknesses from quiz history",
  "Give me a daily performance review",
  "Create a daily habit to review 20 vocab words",
  "Build a 7-day SSC CGL revision plan",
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
          ? "border-[var(--danger)]/50 bg-[var(--danger-soft)]/50"
          : action.status === "pending"
          ? "border-[var(--accent)]/40 bg-[var(--accent-soft)]/40"
          : action.status === "confirmed"
          ? "border-[var(--success)]/40 bg-[var(--success-soft)]/40"
          : action.status === "failed"
          ? "border-[var(--danger)]/40 bg-[var(--danger-soft)]/30"
          : "border-[var(--line)] bg-[var(--bg-canvas)]"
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

  return (
    <div className="space-y-4">
      {/* Honest Provider Status Banner */}
      <SurfaceCard
        className={cn(
          "p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3",
          aiStatus?.configured
            ? "border-[var(--success)]/30 bg-[var(--success-soft)]/40"
            : "border-[var(--warning)]/40 bg-[var(--warning-soft)]/50"
        )}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <Sparkles
            className={cn(
              "h-5 w-5 shrink-0 mt-0.5",
              aiStatus?.configured ? "text-[var(--success)]" : "text-[var(--warning)]"
            )}
          />
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-[var(--ink)]">
                MAX AI • {aiStatus?.provider || "FreeLLMAPI"}
              </span>
              <Badge tone={aiStatus?.configured ? "success" : "warning"}>
                {aiStatus?.configured ? "Connected" : "Not Configured"}
              </Badge>
            </div>
            <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
              {aiStatus?.message || "Checking backend AI provider status..."}
            </p>
            {!aiStatus?.configured && (
              <p className="text-[11px] text-[var(--ink-muted)]">
                No fake AI responses are ever shown. Configure{" "}
                <code className="px-1 py-0.5 rounded bg-[var(--card)] border border-[var(--line)]">FREELLMAPI_BASE_URL</code>,{" "}
                <code className="px-1 py-0.5 rounded bg-[var(--card)] border border-[var(--line)]">FREELLMAPI_API_KEY</code>, and{" "}
                <code className="px-1 py-0.5 rounded bg-[var(--card)] border border-[var(--line)]">FREELLMAPI_MODEL</code>{" "}
                on the backend and restart.
              </p>
            )}
          </div>
        </div>
        <div className="flex gap-2 shrink-0">
          <Button size="sm" variant="secondary" onClick={() => statusQ.refetch()}>
            <RefreshCw className="h-3.5 w-3.5" /> Check
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setDrawerOpen(true)}>
            <MessageSquare className="h-3.5 w-3.5" /> Chats ({conversations.length})
          </Button>
        </div>
      </SurfaceCard>

      {/* Main Chat Container */}
      <SurfaceCard className="p-4 sm:p-5 flex flex-col min-h-[460px] max-h-[68dvh]">
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-[var(--line)]">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[var(--ink)] truncate">
              {detailQ.data?.conversation.title || "Ask MAX"}
            </h2>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Mutating & delete actions always require your explicit confirmation.
            </p>
          </div>
          <Button size="sm" variant="soft" onClick={() => createConv.mutate()}>
            <Plus className="h-3.5 w-3.5" /> New
          </Button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto space-y-3 pr-1">
          {messages.length === 0 ? (
            <div className="py-6 text-center space-y-4">
              <div className="mx-auto h-12 w-12 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
                <Sparkles className="h-6 w-6" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="text-sm font-bold text-[var(--ink)]">How can MAX help today?</h3>
                <p className="text-xs text-[var(--ink-muted)]">
                  Ask for study plans, concept explanations, weakness analysis, or task/habit proposals.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 max-w-lg mx-auto">
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    onClick={() => setInput(qp)}
                    className="rounded-xl border border-[var(--line-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] transition cursor-pointer"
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
                  "flex flex-col gap-2 max-w-[92%] sm:max-w-[82%]",
                  m.role === "user" ? "ml-auto items-end" : "mr-auto items-start"
                )}
              >
                <div
                  className={cn(
                    "rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap leading-relaxed",
                    m.role === "user"
                      ? "bg-[var(--accent)] text-white"
                      : "bg-[var(--bg-canvas)] border border-[var(--line)] text-[var(--ink)]"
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
            className="mt-3 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger)]/30 px-3.5 py-2.5 text-xs font-semibold text-[var(--danger)]"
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
          className="mt-3 pt-3 border-t border-[var(--line)] flex gap-2"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              aiStatus?.configured
                ? "Ask MAX to explain, plan, or prepare an action..."
                : "FreeLLMAPI not configured — sending will report an honest error..."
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
                  selectedId === c.id ? "border-[var(--accent)] bg-[var(--accent-soft)]/50" : "border-[var(--line)]"
                )}
              >
                <button
                  type="button"
                  onClick={() => { setActiveId(c.id); setDrawerOpen(false); setChatError(""); }}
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
