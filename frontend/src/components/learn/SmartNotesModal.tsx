import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import {
  Button,
  Field,
  Input,
  ModalSheet,
  Select,
} from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";
import { useOnlineStatus } from "@/lib/pwa";
import type { Note, Subject } from "@/types/api";

export function SmartNotesModal({
  open,
  onClose,
  subjects,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  subjects: Subject[];
  onCreated?: (note: Note) => void;
}) {
  const online = useOnlineStatus();
  const qc = useQueryClient();
  const [subjectId, setSubjectId] = useState(subjects[0]?.id || "");
  const [topicId, setTopicId] = useState("");
  const [customTopic, setCustomTopic] = useState("");
  const [force, setForce] = useState(false);

  const selectedSubject = subjects.find((s) => s.id === subjectId) || null;
  const topics = selectedSubject?.topics || [];

  const generate = useMutation({
    mutationFn: () =>
      api.post<{ note: Note; cached: boolean }>("/api/intelligence/smart-notes/generate", {
        subject_id: subjectId || null,
        topic_id: topicId || null,
        custom_topic: topicId ? null : customTopic.trim() || null,
        force,
      }),
    onSuccess: (res) => {
      toast.success(
        res.cached
          ? "Loaded your existing Smart Note for this topic."
          : "Smart Note generated and saved!"
      );
      qc.invalidateQueries({ queryKey: ["notes"] });
      setCustomTopic("");
      setForce(false);
      onCreated?.(res.note);
      onClose();
    },
    onError: (e: Error) =>
      toast.error(e instanceof ApiError ? e.detail : "Could not generate Smart Note."),
  });

  const canSubmit = Boolean(online && (topicId || customTopic.trim().length >= 2));

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Generate Smart Note"
      subtitle="Structured key concepts, examples, exam tips, and revision summary."
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!canSubmit) return;
          generate.mutate();
        }}
        className="space-y-4 text-left"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Subject">
            <Select
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value);
                setTopicId("");
              }}
            >
              <option value="">General</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Topic">
            <Select
              value={topicId}
              onChange={(e) => setTopicId(e.target.value)}
              disabled={topics.length === 0}
            >
              <option value="">Custom topic…</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {!topicId && (
          <Field label="Custom Topic">
            <Input
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              placeholder="e.g., Compound Interest, Indian Constitution Articles"
              maxLength={160}
              required
            />
          </Field>
        )}

        <label className="flex items-center gap-2.5 rounded-xl bg-[var(--card-inset)] p-3 cursor-pointer text-xs text-[var(--ink-muted)]">
          <input
            type="checkbox"
            checked={force}
            onChange={(e) => setForce(e.target.checked)}
            className="h-4 w-4 accent-[#ffb547] shrink-0"
          />
          <span>Generate a fresh version even if a Smart Note already exists</span>
        </label>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={generate.isPending} disabled={!canSubmit}>
            {!generate.isPending && <Sparkles className="h-4 w-4" strokeWidth={2} />}
            {generate.isPending ? "Generating…" : "Generate & Save"}
          </Button>
        </div>
      </form>
    </ModalSheet>
  );
}
