import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  ModalSheet,
  Select,
  SurfaceCard,
  Textarea,
} from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";
import type { QuizQuestion, Subject } from "@/types/api";

export function QuestionBankManager({ subjects }: { subjects: Subject[] }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [subjectId, setSubjectId] = useState(subjects[0]?.id || "");
  const [topicId, setTopicId] = useState(subjects[0]?.topics[0]?.id || "");
  const [prompt, setPrompt] = useState("");
  const [options, setOptions] = useState(["", "", "", ""]);
  const [correctIndex, setCorrectIndex] = useState(0);
  const [explanation, setExplanation] = useState("");
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("medium");

  // AI generation preview state
  const [aiCount, setAiCount] = useState(5);
  const [aiPreview, setAiPreview] = useState<
    { subject_id: string; topic_id: string; prompt: string; options: string[]; correct_index: number; explanation: string; difficulty: string }[]
  >([]);

  const { data } = useQuery({
    queryKey: ["questions", "custom"],
    queryFn: () => api.get<{ questions: QuizQuestion[] }>("/api/quizzes/questions?custom_only=true"),
  });

  const selectedSubj = subjects.find((s) => s.id === subjectId) || subjects[0];

  const createQ = useMutation({
    mutationFn: () =>
      api.post("/api/quizzes/questions", {
        subject_id: selectedSubj?.id,
        topic_id: topicId || selectedSubj?.topics[0]?.id,
        prompt: prompt.trim(),
        options: options.map((o) => o.trim()),
        correct_index: correctIndex,
        explanation: explanation.trim(),
        difficulty,
      }),
    onSuccess: () => {
      toast.success("Question added to your bank.");
      setOpen(false);
      setPrompt("");
      setOptions(["", "", "", ""]);
      setExplanation("");
      qc.invalidateQueries({ queryKey: ["questions"] });
    },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Could not save question."),
  });

  const deleteQ = useMutation({
    mutationFn: (id: string) => api.delete(`/api/quizzes/questions/${id}`),
    onSuccess: () => {
      toast.success("Question deleted.");
      qc.invalidateQueries({ queryKey: ["questions"] });
    },
  });

  const genAI = useMutation({
    mutationFn: () =>
      api.post<{ questions_preview: typeof aiPreview }>("/api/ai/generate-quiz", {
        subject_id: selectedSubj?.id,
        topic_id: topicId || selectedSubj?.topics[0]?.id,
        difficulty,
        count: aiCount,
      }),
    onSuccess: (res) => {
      setAiPreview(res.questions_preview);
      toast.success(`Generated ${res.questions_preview.length} preview questions — confirm to save.`);
    },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "AI generation unavailable."),
  });

  const saveBulk = useMutation({
    mutationFn: () => api.post("/api/quizzes/questions/bulk", { questions: aiPreview }),
    onSuccess: () => {
      toast.success("Saved AI-generated questions to your bank!");
      setAiPreview([]);
      setAiOpen(false);
      qc.invalidateQueries({ queryKey: ["questions"] });
    },
    onError: (e: Error) => toast.error(e instanceof ApiError ? e.detail : "Could not save questions."),
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-left">
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-[var(--ink)] truncate">Question Bank</h4>
          <p className="text-xs text-[var(--ink-muted)]">
            120 starter MCQs included.
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="soft" onClick={() => setAiOpen(true)}>
            <Sparkles className="h-3.5 w-3.5" strokeWidth={2} /> Generate
          </Button>
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" strokeWidth={2} /> Add MCQ
          </Button>
        </div>
      </div>

      {!data?.questions.length ? (
        <EmptyState
          icon={<Plus className="h-5 w-5" strokeWidth={2} />}
          title="No custom MCQs"
          description="Add MCQs or generate with MAX."
        />
      ) : (
        <div className="space-y-2">
          {data.questions.map((q) => (
            <SurfaceCard key={q.id} className="p-3.5 flex items-start justify-between gap-3 text-left">
              <div className="space-y-1 min-w-0">
                <div className="flex gap-1.5">
                  <Badge tone="accent">{q.subject_short_name}</Badge>
                  <Badge tone="neutral">{q.difficulty}</Badge>
                </div>
                <p className="text-sm font-medium text-[var(--ink)] break-words">{q.prompt}</p>
                <p className="text-xs text-[var(--success)] break-words">
                  Answer: {q.options[q.correct_index ?? 0]}
                </p>
              </div>
              <Button size="icon" variant="ghost" onClick={() => deleteQ.mutate(q.id)} aria-label="Delete question">
                <Trash2 className="h-4 w-4 text-[var(--danger)]" strokeWidth={2} />
              </Button>
            </SurfaceCard>
          ))}
        </div>
      )}

      {/* Manual MCQ Modal */}
      <ModalSheet open={open} onClose={() => setOpen(false)} title="Add Custom MCQ">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (options.some((o) => !o.trim())) {
              toast.error("All 4 options are required.");
              return;
            }
            createQ.mutate();
          }}
          className="space-y-3.5"
        >
          <div className="grid grid-cols-2 gap-3">
            <Field label="Subject">
              <Select
                value={selectedSubj?.id || ""}
                onChange={(e) => {
                  const s = subjects.find((x) => x.id === e.target.value);
                  setSubjectId(e.target.value);
                  setTopicId(s?.topics[0]?.id || "");
                }}
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Topic">
              <Select value={topicId || selectedSubj?.topics[0]?.id || ""} onChange={(e) => setTopicId(e.target.value)}>
                {(selectedSubj?.topics || []).map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Question Prompt">
            <Textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} required />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {options.map((opt, idx) => (
              <Field key={idx} label={`Option ${String.fromCharCode(65 + idx)}`}>
                <Input
                  value={opt}
                  onChange={(e) => setOptions((p) => p.map((x, i) => (i === idx ? e.target.value : x)))}
                  required
                />
              </Field>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Correct Option">
              <Select value={String(correctIndex)} onChange={(e) => setCorrectIndex(Number(e.target.value))}>
                <option value="0">Option A</option>
                <option value="1">Option B</option>
                <option value="2">Option C</option>
                <option value="3">Option D</option>
              </Select>
            </Field>
            <Field label="Difficulty">
              <Select value={difficulty} onChange={(e) => setDifficulty(e.target.value as "easy" | "medium" | "hard")}>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </Select>
            </Field>
          </div>
          <Field label="Explanation">
            <Textarea value={explanation} onChange={(e) => setExplanation(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={createQ.isPending}>Save MCQ</Button>
          </div>
        </form>
      </ModalSheet>

      {/* AI Quiz Generator Preview Modal */}
      <ModalSheet
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        title="Generate Quiz with MAX AI"
        subtitle="Uses Gemini. Review before saving."
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Subject">
              <Select
                value={selectedSubj?.id || ""}
                onChange={(e) => {
                  const s = subjects.find((x) => x.id === e.target.value);
                  setSubjectId(e.target.value);
                  setTopicId(s?.topics[0]?.id || "");
                }}
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Count (1–10)">
              <Input type="number" min={1} max={10} value={aiCount} onChange={(e) => setAiCount(Number(e.target.value))} />
            </Field>
          </div>
          <Button onClick={() => genAI.mutate()} loading={genAI.isPending} className="w-full">
            {!genAI.isPending && <Sparkles className="h-4 w-4" strokeWidth={2} />}
            {genAI.isPending ? "Generating…" : "Generate Preview Questions"}
          </Button>
          {aiPreview.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-[var(--line)]">
              <div className="text-xs font-bold text-[var(--ink)]">
                Preview ({aiPreview.length} valid MCQs)
              </div>
              {aiPreview.map((q, i) => (
                <div key={i} className="rounded-xl border border-[var(--line)] p-3 space-y-1 text-xs">
                  <div className="font-semibold">{i + 1}. {q.prompt}</div>
                  <div className="text-[var(--success)]">Answer: {q.options[q.correct_index]}</div>
                </div>
              ))}
              <Button onClick={() => saveBulk.mutate()} loading={saveBulk.isPending} className="w-full">
                {saveBulk.isPending ? "Saving…" : "Confirm & Save to Question Bank"}
              </Button>
            </div>
          )}
        </div>
      </ModalSheet>
    </div>
  );
}
