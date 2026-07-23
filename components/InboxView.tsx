"use client";

import { Task } from "../lib/types";
import { TaskCard } from "./TaskCard";
import { totalMinutes } from "../lib/planner";
import { useLang } from "../lib/i18n";

export function InboxView({
  tasks,
  onUpdate,
  onDelete,
  onMoveToToday,
  onGeneratePlan,
  onToggleStage,
}: {
  tasks: Task[];
  onUpdate: (id: string, patch: Partial<Task>) => void;
  onDelete: (id: string) => void;
  onMoveToToday: (id: string) => void;
  onGeneratePlan: () => void;
  onToggleStage: (id: string, stageIndex: number) => void;
}) {
  const { lang } = useLang();
  const backlog = tasks.filter((t) => t.status === "inbox");

  return (
    <div className="mx-auto flex h-full w-full max-w-2xl flex-col bg-paper px-4 pt-6 text-ink md:px-10 md:pt-16">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold leading-tight text-ink">{lang === "en" ? "Inbox" : "Вхідні"}</h1>
          <p className="mt-1 text-sm text-ink/50">
            {backlog.length > 0
              ? lang === "en"
                ? `${backlog.length} tasks · ${Math.round(totalMinutes(backlog) / 60)}h in the backlog`
                : `${backlog.length} задач · ${Math.round(totalMinutes(backlog) / 60)} год у беклозі`
              : lang === "en"
                ? "Tasks will show up here after Capture"
                : "Тут зʼявляться задачі після Capture"}
          </p>
        </div>
      </div>

      <div className="mt-5 flex-1 space-y-3 overflow-y-auto pb-4">
        {backlog.length === 0 ? (
          <EmptyState lang={lang} />
        ) : (
          backlog.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              onUpdate={onUpdate}
              onDelete={onDelete}
              primaryAction={{
                label: lang === "en" ? "To today" : "У сьогодні",
                onClick: () => onMoveToToday(task.id),
              }}
              onToggleStage={(stageIndex) => onToggleStage(task.id, stageIndex)}
            />
          ))
        )}
      </div>

      {backlog.length > 0 && (
        <button
          onClick={onGeneratePlan}
          className="my-4 rounded-2xl bg-accent py-3.5 text-center text-sm font-semibold text-white transition hover:bg-accentDark"
        >
          {lang === "en" ? "Reality Check: build today's plan" : "Reality Check: скласти план на сьогодні"}
        </button>
      )}
    </div>
  );
}

function EmptyState({ lang }: { lang: "uk" | "en" }) {
  return (
    <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-black/10 py-16 text-center">
      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-black/5">
        <svg viewBox="0 0 24 24" className="h-6 w-6 text-ink/30" fill="none">
          <path
            d="M4 12h4l2 3h4l2-3h4"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="3" y="6" width="18" height="14" rx="2" stroke="currentColor" strokeWidth={2} />
        </svg>
      </div>
      <p className="max-w-[220px] text-sm text-ink/40">
        {lang === "en"
          ? "Empty. Go to Capture and dump everything on your mind — tasks will show up here."
          : "Порожньо. Перейди на Capture і вивали все, що в голові — задачі зʼявляться тут."}
      </p>
    </div>
  );
}
