"use client";

import { useState } from "react";
import { Category, Priority, Task } from "../lib/types";

const PRIORITY_LABEL: Record<Priority, string> = {
  high: "Високий",
  medium: "Середній",
  low: "Низький",
};

const PRIORITY_CLASS: Record<Priority, string> = {
  high: "bg-red-500/15 text-red-400 border-red-500/30",
  medium: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  low: "bg-slate-500/15 text-slate-300 border-slate-500/30",
};

const CATEGORY_CLASS: Record<Category, string> = {
  "робота": "bg-blue-500/15 text-blue-400 border-blue-500/30",
  "здоровʼя": "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  "особисте": "bg-purple-500/15 text-purple-400 border-purple-500/30",
};

function formatDeadline(deadline: string | null): string {
  if (!deadline) return "";
  const today = new Date().toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  if (deadline === today) return "Сьогодні";
  if (deadline === tomorrow) return "Завтра";
  if (deadline < today) return `Прострочено · ${deadline}`;
  return deadline;
}

function formatMinutes(min: number): string {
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
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(task.title);
  const isDone = task.status === "done";
  const deadlineLabel = formatDeadline(task.deadline);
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

  return (
    <div
      className={`rounded-2xl border border-white/5 bg-card p-4 transition ${
        isDone ? "opacity-50" : ""
      }`}
    >
      <div className="flex items-start gap-3">
        {showCheckbox && (
          <button
            aria-label="Позначити виконаним"
            onClick={onToggleDone}
            className={`mt-0.5 h-6 w-6 shrink-0 rounded-full border-2 flex items-center justify-center transition ${
              isDone ? "border-accent bg-accent" : "border-white/25"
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
              className="w-full rounded-lg bg-card2 px-2 py-1 text-[15px] text-white outline-none ring-1 ring-accent"
            />
          ) : (
            <p
              onClick={() => setEditing(true)}
              className={`cursor-text break-words text-[15px] font-medium leading-snug text-white ${
                isDone ? "line-through" : ""
              }`}
            >
              {task.title}
            </p>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <select
              value={task.priority}
              onChange={(e) => onUpdate(task.id, { priority: e.target.value as Priority })}
              className={`rounded-full border px-2 py-0.5 text-xs font-medium ${PRIORITY_CLASS[task.priority]} bg-transparent outline-none`}
            >
              <option className="bg-card2" value="high">
                {PRIORITY_LABEL.high}
              </option>
              <option className="bg-card2" value="medium">
                {PRIORITY_LABEL.medium}
              </option>
              <option className="bg-card2" value="low">
                {PRIORITY_LABEL.low}
              </option>
            </select>

            <span className={`rounded-full border px-2 py-0.5 text-xs ${CATEGORY_CLASS[task.category]}`}>
              {task.category}
            </span>

            <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-xs text-white/70">
              {formatMinutes(task.estimatedMinutes)}
            </span>

            {deadlineLabel && (
              <span
                className={`rounded-full border px-2 py-0.5 text-xs ${
                  isOverdue
                    ? "border-red-500/40 bg-red-500/10 text-red-400"
                    : "border-white/10 bg-white/5 text-white/70"
                }`}
              >
                {deadlineLabel}
              </span>
            )}
          </div>

          {task.stages.length > 0 && (
            <div className="mt-3 space-y-1">
              {task.stages.map((stage, i) => {
                const firstNotDoneIndex = task.stages.findIndex((s) => !s.done);
                const isCurrent = i === firstNotDoneIndex;
                return (
                  <button
                    key={i}
                    onClick={() => onToggleStage?.(i)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-xs transition ${
                      stage.done
                        ? "text-emerald-400/70"
                        : isCurrent
                        ? "border-l-2 border-red-500 bg-red-500/5 text-white"
                        : "text-white/30"
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                        stage.done
                          ? "border-emerald-500 bg-emerald-500"
                          : isCurrent
                          ? "border-red-500"
                          : "border-white/20"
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
        </div>

        <button
          aria-label="Видалити задачу"
          onClick={() => onDelete(task.id)}
          className="shrink-0 rounded-full p-1.5 text-white/30 transition hover:bg-white/5 hover:text-white/70"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
            <path
              d="M6 6l12 12M18 6L6 18"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
            />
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
              className="flex-1 rounded-xl bg-white/5 px-3 py-2 text-xs font-semibold text-white/70 transition hover:bg-white/10"
            >
              {secondaryAction.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
