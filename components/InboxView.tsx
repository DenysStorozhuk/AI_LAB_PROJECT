"use client";

import { Task } from "../lib/types";
import { TaskCard } from "./TaskCard";
import { totalMinutes } from "../lib/planner";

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
  const backlog = tasks.filter((t) => t.status === "inbox");

  return (
    <div className="flex h-full flex-col px-4 pt-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Inbox</h1>
          <p className="mt-1 text-sm text-white/50">
            {backlog.length > 0
              ? `${backlog.length} задач · ${Math.round(totalMinutes(backlog) / 60)} год у беклозі`
              : "Тут зʼявляться задачі після Capture"}
          </p>
        </div>
      </div>

      <div className="mt-5 flex-1 space-y-3 overflow-y-auto pb-4">
        {backlog.length === 0 ? (
          <EmptyState />
        ) : (
          backlog.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              onUpdate={onUpdate}
              onDelete={onDelete}
              primaryAction={{ label: "У сьогодні", onClick: () => onMoveToToday(task.id) }}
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
          Сформувати план на сьогодні
        </button>
      )}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 py-16 text-center">
      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-white/5">
        <svg viewBox="0 0 24 24" className="h-6 w-6 text-white/30" fill="none">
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
      <p className="max-w-[220px] text-sm text-white/40">
        Порожньо. Перейди на Capture і вивали все, що в голові — задачі зʼявляться тут.
      </p>
    </div>
  );
}
