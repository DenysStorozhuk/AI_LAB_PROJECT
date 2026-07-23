"use client";

import { useState } from "react";
import { Category, Priority, Task } from "../lib/types";
import { stagesPatch } from "../lib/planner";
import { Lang, useLang } from "../lib/i18n";

const PRIORITY_LABEL: Record<Lang, Record<Priority, string>> = {
  uk: { high: "Високий", medium: "Середній", low: "Низький" },
  en: { high: "High", medium: "Medium", low: "Low" },
};

const CATEGORY_LABEL: Record<Lang, Record<Category, string>> = {
  uk: { "робота": "Робота", "здоровʼя": "Здоровʼя", "особисте": "Особисте" },
  en: { "робота": "Work", "здоровʼя": "Health", "особисте": "Personal" },
};

// Calm Day OS (light) badge palette — darker text tones for legibility on
// the warm paper background.
const PRIORITY_CLASS: Record<Priority, string> = {
  high: "bg-red-50 text-red-600 border-red-200",
  medium: "bg-amber-50 text-amber-700 border-amber-200",
  low: "bg-slate-100 text-slate-600 border-slate-300",
};

const CATEGORY_CLASS: Record<Category, string> = {
  "робота": "bg-blue-50 text-blue-600 border-blue-200",
  "здоровʼя": "bg-emerald-50 text-emerald-600 border-emerald-200",
  "особисте": "bg-violet-50 text-violet-600 border-violet-200",
};

const ENERGY_LABEL: Record<Lang, Record<Task["energy"], string>> = {
  uk: { deep: "🧠 Глибока", light: "⚡ Легка" },
  en: { deep: "🧠 Deep", light: "⚡ Light" },
};

function formatDeadline(deadline: string | null, lang: Lang): string {
  if (!deadline) return "";
  const today = new Date().toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  if (deadline === today) return lang === "en" ? "Today" : "Сьогодні";
  if (deadline === tomorrow) return lang === "en" ? "Tomorrow" : "Завтра";
  if (deadline < today) return lang === "en" ? `Overdue · ${deadline}` : `Прострочено · ${deadline}`;
  return deadline;
}

function formatMinutes(min: number, lang: Lang): string {
  if (lang === "en") {
    if (min < 60) return `${min}m`;
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m === 0 ? `${h}h` : `${h}h ${m}m`;
  }
  if (min < 60) return `${min} хв`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} год` : `${h} год ${m} хв`;
}

export function TaskCard({
  task,
  onUpdate,
  onDelete,
  primaryAction,
  secondaryAction,
  showCheckbox,
  onToggleDone,
  onToggleStage,
}: {
  task: Task;
  onUpdate: (id: string, patch: Partial<Task>) => void;
  onDelete: (id: string) => void;
  primaryAction?: { label: string; onClick: () => void };
  secondaryAction?: { label: string; onClick: () => void };
  showCheckbox?: boolean;
  onToggleDone?: () => void;
  onToggleStage?: (stageIndex: number) => void;
}) {
  const { lang } = useLang();
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(task.title);
  const [addingStage, setAddingStage] = useState(false);
  const [stageDraft, setStageDraft] = useState("");
  const [refining, setRefining] = useState(false);
  const [refineError, setRefineError] = useState<string | null>(null);
  const [review, setReview] = useState<{ stages: string[]; question: string } | null>(null);
  const [reviewExtra, setReviewExtra] = useState("");
  const isDone = task.status === "done";
  const deadlineLabel = formatDeadline(task.deadline, lang);
  const isOverdue = !!task.deadline && task.deadline < new Date().toISOString().slice(0, 10);

  function commitTitle() {
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== task.title) {
      onUpdate(task.id, { title: trimmed });
    } else {
      setDraftTitle(task.title);
    }
    setEditing(false);
  }

  function addStage() {
    const trimmed = stageDraft.trim();
    if (trimmed) {
      const stages = [...task.stages, { title: trimmed, done: false }];
      onUpdate(task.id, stagesPatch(task, stages));
    }
    setStageDraft("");
    setAddingStage(false);
  }

  // "Уточнити з POLE": send the current plan to the AI, let it fill in
  // missing steps, and ask the user to confirm (or add one more thing)
  // instead of silently overwriting their plan.
  async function refinePlan() {
    setRefining(true);
    setRefineError(null);
    try {
      const res = await fetch("/api/refine-stages", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: task.title, stages: task.stages.map((s) => s.title), lang }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || (lang === "en" ? "Couldn't extend the plan" : "Не вдалося доповнити план"));
      setReview({ stages: data.stages, question: data.question });
    } catch (err) {
      setRefineError((err as Error).message);
    } finally {
      setRefining(false);
    }
  }

  function applyReview() {
    if (!review) return;
    const existingByTitle = new Map(task.stages.map((s) => [s.title.trim().toLowerCase(), s]));
    const extra = reviewExtra.trim();
    const finalTitles = extra ? [...review.stages, extra] : review.stages;
    // Keep the done/undone state of any step that already existed under the
    // same title — refining the plan shouldn't reset progress you made.
    const nextStages = finalTitles.map((title) => existingByTitle.get(title.trim().toLowerCase()) ?? { title, done: false });
    onUpdate(task.id, stagesPatch(task, nextStages));
    setReview(null);
    setReviewExtra("");
  }

  function dismissReview() {
    setReview(null);
    setReviewExtra("");
  }

  return (
    <div
      className={`rounded-2xl border border-black/5 bg-paperCard p-4 shadow-sm transition ${
        isDone ? "opacity-50" : ""
      }`}
    >
      <div className="flex items-start gap-3">
        {showCheckbox && (
          <button
            aria-label={lang === "en" ? "Mark as done" : "Позначити виконаним"}
            onClick={onToggleDone}
            className={`mt-0.5 h-6 w-6 shrink-0 rounded-full border-2 flex items-center justify-center transition ${
              isDone ? "border-accent bg-accent" : "border-ink/20"
            }`}
          >
            {isDone && (
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-white" fill="none">
                <path
                  d="M4 12l5 5L20 6"
                  stroke="currentColor"
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </button>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {task.scheduledTime && (
              <span className="shrink-0 rounded-md bg-accent/10 px-1.5 py-0.5 text-xs font-semibold text-accentDark">
                {task.scheduledTime}
              </span>
            )}
            {editing ? (
              <input
                autoFocus
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                onBlur={commitTitle}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitTitle();
                  if (e.key === "Escape") {
                    setDraftTitle(task.title);
                    setEditing(false);
                  }
                }}
                className="w-full rounded-lg bg-paperCard2 px-2 py-1 text-[15px] text-ink outline-none ring-1 ring-accent"
              />
            ) : (
              <p
                onClick={() => setEditing(true)}
                className={`cursor-text break-words text-[15px] font-medium leading-snug text-ink ${
                  isDone ? "line-through" : ""
                }`}
              >
                {task.title}
              </p>
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <select
              value={task.priority}
              onChange={(e) => onUpdate(task.id, { priority: e.target.value as Priority })}
              className={`rounded-full border px-2 py-0.5 text-xs font-medium ${PRIORITY_CLASS[task.priority]} bg-transparent outline-none`}
            >
              <option value="high">{PRIORITY_LABEL[lang].high}</option>
              <option value="medium">{PRIORITY_LABEL[lang].medium}</option>
              <option value="low">{PRIORITY_LABEL[lang].low}</option>
            </select>

            <span className={`rounded-full border px-2 py-0.5 text-xs ${CATEGORY_CLASS[task.category]}`}>
              {CATEGORY_LABEL[lang][task.category]}
            </span>

            <span className="rounded-full border border-black/10 bg-black/[0.03] px-2 py-0.5 text-xs text-ink/60">
              {formatMinutes(task.estimatedMinutes, lang)}
            </span>

            <span className="rounded-full border border-black/10 bg-black/[0.03] px-2 py-0.5 text-xs text-ink/60">
              {ENERGY_LABEL[lang][task.energy]}
            </span>

            {deadlineLabel && (
              <span
                className={`rounded-full border px-2 py-0.5 text-xs ${
                  isOverdue
                    ? "border-red-300 bg-red-50 text-red-600"
                    : "border-black/10 bg-black/[0.03] text-ink/60"
                }`}
              >
                {deadlineLabel}
              </span>
            )}
          </div>

          {task.reason && (
            <p className="mt-2 text-xs italic text-ink/45">{task.reason}</p>
          )}

          <div className="mt-3">
            {task.stages.length > 0 && (
              <div className="space-y-1">
                {task.stages.map((stage, i) => {
                  const firstNotDoneIndex = task.stages.findIndex((s) => !s.done);
                  const isCurrent = i === firstNotDoneIndex;
                  return (
                    <button
                      key={i}
                      onClick={() => onToggleStage?.(i)}
                      className={`flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-xs transition ${
                        stage.done
                          ? "text-emerald-600/80"
                          : isCurrent
                          ? "border-l-2 border-accent bg-accent/5 text-ink"
                          : "text-ink/30"
                      }`}
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          stage.done
                            ? "border-emerald-500 bg-emerald-500"
                            : isCurrent
                            ? "border-accent"
                            : "border-ink/20"
                        }`}
                      >
                        {stage.done && (
                          <svg viewBox="0 0 24 24" className="h-2.5 w-2.5 text-white" fill="none">
                            <path
                              d="M4 12l5 5L20 6"
                              stroke="currentColor"
                              strokeWidth={3}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        )}
                      </span>
                      <span className={stage.done ? "line-through" : ""}>{stage.title}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {!review && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {addingStage ? (
                  <input
                    autoFocus
                    value={stageDraft}
                    onChange={(e) => setStageDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") addStage();
                      if (e.key === "Escape") {
                        setStageDraft("");
                        setAddingStage(false);
                      }
                    }}
                    onBlur={addStage}
                    placeholder={lang === "en" ? "New step…" : "Новий крок…"}
                    className="min-w-0 flex-1 rounded-lg border border-ink/10 bg-paperCard2 px-2 py-1 text-xs text-ink outline-none ring-1 ring-accent/40"
                  />
                ) : (
                  <button
                    onClick={() => setAddingStage(true)}
                    className="rounded-full border border-dashed border-ink/20 px-2.5 py-1 text-xs text-ink/50 transition hover:border-ink/40 hover:text-ink/70"
                  >
                    {lang === "en" ? "+ Step" : "+ Крок"}
                  </button>
                )}
                <button
                  onClick={refinePlan}
                  disabled={refining}
                  className="rounded-full border border-accent/30 bg-accent/5 px-2.5 py-1 text-xs font-medium text-accentDark transition hover:bg-accent/10 disabled:opacity-50"
                >
                  {refining
                    ? lang === "en"
                      ? "POLE is thinking…"
                      : "POLE думає…"
                    : lang === "en"
                      ? "✦ Refine with POLE"
                      : "✦ Уточнити з POLE"}
                </button>
              </div>
            )}

            {refineError && <p className="mt-1 text-xs text-red-500">{refineError}</p>}

            {review && (
              <div className="mt-2 rounded-xl border border-accent/20 bg-accent/5 p-3">
                <p className="text-xs font-semibold text-ink">
                  {lang === "en" ? "POLE suggests an updated plan:" : "POLE пропонує оновлений план:"}
                </p>
                <ul className="mt-2 space-y-1">
                  {review.stages.map((s, i) => (
                    <li key={i} className="text-xs text-ink/70">
                      · {s}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs italic text-ink/60">{review.question}</p>
                <input
                  value={reviewExtra}
                  onChange={(e) => setReviewExtra(e.target.value)}
                  placeholder={lang === "en" ? "Add one more step (optional)…" : "Додати ще один пункт (необовʼязково)…"}
                  className="mt-2 w-full rounded-lg border border-ink/10 bg-paperCard px-2 py-1 text-xs text-ink outline-none ring-1 ring-transparent focus:ring-accent/40"
                />
                <div className="mt-2 flex gap-2">
                  <button
                    onClick={applyReview}
                    className="flex-1 rounded-lg bg-accent px-2 py-1.5 text-xs font-semibold text-white transition hover:bg-accentDark"
                  >
                    {lang === "en" ? "Apply" : "Застосувати"}
                  </button>
                  <button
                    onClick={dismissReview}
                    className="flex-1 rounded-lg bg-black/5 px-2 py-1.5 text-xs font-semibold text-ink/60 transition hover:bg-black/10"
                  >
                    {lang === "en" ? "Cancel" : "Скасувати"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <button
          aria-label={lang === "en" ? "Delete task" : "Видалити задачу"}
          onClick={() => onDelete(task.id)}
          className="shrink-0 rounded-full p-1.5 text-ink/30 transition hover:bg-black/5 hover:text-ink/70"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
          </svg>
        </button>
      </div>

      {(primaryAction || secondaryAction) && (
        <div className="mt-3 flex gap-2">
          {primaryAction && (
            <button
              onClick={primaryAction.onClick}
              className="flex-1 rounded-xl bg-accent px-3 py-2 text-xs font-semibold text-white transition hover:bg-accentDark"
            >
              {primaryAction.label}
            </button>
          )}
          {secondaryAction && (
            <button
              onClick={secondaryAction.onClick}
              className="flex-1 rounded-xl bg-black/5 px-3 py-2 text-xs font-semibold text-ink/70 transition hover:bg-black/10"
            >
              {secondaryAction.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
