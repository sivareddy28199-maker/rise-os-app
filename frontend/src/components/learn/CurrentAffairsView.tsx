import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bookmark,
  CheckCircle2,
  ExternalLink,
  Info,
  Newspaper,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  ModalSheet,
  SegmentedTabs,
  Select,
  SurfaceCard,
  Textarea,
} from "@/components/ui/primitives";
import { CardGridSkeleton, ErrorState, InlineError } from "@/components/ui/states";
import { api, ApiError } from "@/lib/api";
import { formatShortDate } from "@/lib/format";
import { useOnlineStatus } from "@/lib/pwa";
import { cn } from "@/lib/utils";
import type { Article } from "@/types/api";

export function CurrentAffairsView() {
  const online = useOnlineStatus();
  const qc = useQueryClient();
  const [contentType, setContentType] = useState<"current_affairs" | "static_gk">("current_affairs");
  const [search, setSearch] = useState("");
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [category, setCategory] = useState("Polity");
  const [pubDate, setPubDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [sourceLabel, setSourceLabel] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["articles", contentType, search, bookmarkedOnly],
    queryFn: () =>
      api.get<{ articles: Article[] }>(
        `/api/learn/articles?content_type=${contentType}&q=${encodeURIComponent(search)}${
          bookmarkedOnly ? "&bookmarked=true" : ""
        }`
      ),
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["articles"] });

  const createEntry = useMutation({
    mutationFn: () =>
      api.post("/api/learn/articles", {
        content_type: contentType,
        title: title.trim(),
        summary: summary.trim(),
        category,
        published_date: pubDate,
        source_label:
          sourceLabel.trim() || (contentType === "static_gk" ? "Personal Static GK" : "Personal Log"),
        source_url: sourceUrl.trim() || null,
      }),
    onSuccess: () => {
      toast.success("Entry saved.");
      setModalOpen(false);
      setTitle("");
      setSummary("");
      setSourceLabel("");
      setSourceUrl("");
      refresh();
    },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Could not save entry."),
  });

  const updateState = useMutation({
    mutationFn: ({ id, body }: { id: string; body: { is_read?: boolean; is_bookmarked?: boolean } }) =>
      api.put(`/api/learn/articles/${id}/state`, body),
    onSuccess: refresh,
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Could not update entry."),
  });

  const deleteEntry = useMutation({
    mutationFn: (id: string) => api.delete(`/api/learn/articles/${id}`),
    onSuccess: () => {
      toast.success("Entry deleted.");
      refresh();
    },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Could not delete entry."),
  });

  return (
    <div className="space-y-4">
      <SegmentedTabs
        value={contentType}
        onChange={(v) => {
          setContentType(v);
          setBookmarkedOnly(false);
        }}
        items={[
          { value: "current_affairs", label: "Current Affairs" },
          { value: "static_gk", label: "Starter GK" },
        ]}
      />

      {/* Explicit separation banner so static reference is NEVER confused with live news */}
      {contentType === "current_affairs" ? (
        <div className="surface-card rounded-[20px] px-4 py-3 flex items-start gap-2.5 text-xs text-[var(--ink-muted)] text-left">
          <Info className="h-4 w-4 text-[var(--ink-muted)] shrink-0 mt-0.5" strokeWidth={2} />
          <p className="leading-snug">
            <strong className="text-[var(--ink)]">Manual log.</strong> No live feed attached — static facts live in Starter GK.
          </p>
        </div>
      ) : (
        <div className="rounded-[20px] border border-[var(--warning)]/30 bg-[var(--warning-soft)] px-4 py-3 flex items-start gap-2.5 text-xs text-[var(--ink)] text-left">
          <Info className="h-4 w-4 text-[var(--warning)] shrink-0 mt-0.5" strokeWidth={2} />
          <p className="leading-snug">
            <strong>Starter GK (static reference).</strong> Evergreen exam facts, not live news.
          </p>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-subtle)]" strokeWidth={2} />
          <Input
            className="pl-9"
            placeholder={contentType === "static_gk" ? "Search GK..." : "Search entries..."}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex gap-2">
          <Button
            variant={bookmarkedOnly ? "primary" : "secondary"}
            onClick={() => setBookmarkedOnly((p) => !p)}
          >
            <Bookmark className="h-4 w-4" strokeWidth={2} /> Saved
          </Button>
          <Button onClick={() => setModalOpen(true)} disabled={!online}>
            <Plus className="h-4 w-4" strokeWidth={2} /> Add
          </Button>
        </div>
      </div>

      {error && data && (
        <InlineError
          offline={!online}
          message={online ? "Couldn't refresh entries — showing saved items." : "Offline — showing saved entries."}
          onRetry={() => refetch()}
          retrying={isFetching}
        />
      )}

      {isLoading ? (
        <CardGridSkeleton cards={4} />
      ) : error && !data ? (
        <ErrorState
          offline={!online}
          title="Unable to load entries"
          description={error instanceof ApiError ? error.detail : "Check your connection and retry."}
          onRetry={() => refetch()}
          retrying={isFetching}
        />
      ) : !data?.articles.length ? (
        <EmptyState
          icon={<Newspaper className="h-5 w-5" strokeWidth={2} />}
          title={contentType === "current_affairs" ? "No entries" : "No matches"}
          description={
            contentType === "current_affairs"
              ? "Log dated summaries or view Starter GK."
              : "Clear search or saved filter."
          }
          action={
            contentType === "current_affairs" ? (
              <Button onClick={() => setModalOpen(true)} disabled={!online}>
                <Plus className="h-4 w-4" strokeWidth={2} /> Add Entry
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {data.articles.map((a) => (
            <SurfaceCard key={a.id} className="space-y-2.5 flex flex-col justify-between text-left">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={a.content_type === "static_gk" ? "warning" : "accent"}>
                    {a.content_type === "static_gk" ? "Static GK" : "Current Affairs"}
                  </Badge>
                  <Badge tone="neutral">{a.category}</Badge>
                  {a.content_type === "current_affairs" && (
                    <span className="text-[11px] text-[var(--ink-muted)]">
                      {formatShortDate(a.published_date)}
                    </span>
                  )}
                </div>
                <h3 className="text-sm font-semibold text-[var(--ink)] break-words">{a.title}</h3>
                <p className="text-xs text-[var(--ink-muted)] leading-relaxed break-words">{a.summary}</p>
              </div>
              <div className="pt-2.5 border-t border-[var(--line)] flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[10.5px] text-[var(--ink-subtle)] truncate">{a.source_label}</span>
                  {a.source_url && /^https?:\/\//i.test(a.source_url.trim()) && (
                    <a
                      href={a.source_url.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[var(--accent)]"
                      aria-label="Open source link"
                    >
                      <ExternalLink className="h-3.5 w-3.5" strokeWidth={2} />
                    </a>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Toggle read"
                    onClick={() => updateState.mutate({ id: a.id, body: { is_read: !a.is_read } })}
                  >
                    <CheckCircle2 strokeWidth={2} className={cn("h-4 w-4", a.is_read ? "text-[var(--success)]" : "text-[var(--ink-subtle)]")} />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Toggle bookmark"
                    onClick={() => updateState.mutate({ id: a.id, body: { is_bookmarked: !a.is_bookmarked } })}
                  >
                    <Bookmark strokeWidth={2} className={cn("h-4 w-4", a.is_bookmarked ? "fill-[var(--accent)] text-[var(--accent)]" : "text-[var(--ink-subtle)]")} />
                  </Button>
                  {!a.is_system && (
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Delete entry"
                      onClick={() => deleteEntry.mutate(a.id)}
                    >
                      <Trash2 strokeWidth={2} className="h-4 w-4 text-[var(--danger)]" />
                    </Button>
                  )}
                </div>
              </div>
            </SurfaceCard>
          ))}
        </div>
      )}

      <ModalSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={contentType === "static_gk" ? "Add Static GK Note" : "Add Current Affairs Entry"}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) {
              toast.error("Title is required.");
              return;
            }
            createEntry.mutate();
          }}
          className="space-y-4"
        >
          <Field label="Title">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Headline or topic title" required />
          </Field>
          <Field label="Summary">
            <Textarea value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Key facts, dates, exam takeaways..." required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Category">
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                {["Polity", "Economy", "History", "Geography", "Science", "Awards", "Sports", "International", "General"].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="Date">
              <Input type="date" value={pubDate} onChange={(e) => setPubDate(e.target.value)} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Source Label">
              <Input value={sourceLabel} onChange={(e) => setSourceLabel(e.target.value)} placeholder="e.g., PIB, The Hindu" />
            </Field>
            <Field label="Source URL (optional)">
              <Input value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://..." />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" disabled={createEntry.isPending} onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={createEntry.isPending} disabled={!online}>
              {createEntry.isPending ? "Saving…" : "Save Entry"}
            </Button>
          </div>
        </form>
      </ModalSheet>
    </div>
  );
}
