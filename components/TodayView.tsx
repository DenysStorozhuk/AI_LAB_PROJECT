"use client";

import { Task } from "../lib/types";
import { TaskCard } from "./TaskCard";
import { totalMinutes } from "../lib/planner";

const CAPACITY_MINUTES = 8 * 60;

export function TodayView({
  tasks,
  onUpdate,
  onDelete,
  onMoveToInbox,
  onToggleDone,
  onToggleStage,
}: {
  tasks: Task[];
  onUpdate: (id: string, patch: Partial<Task>) => void;
  onDelete: (id: string) => void;
  onMoveToInbox: (id: string) => void;
  onToggleDone: (id: string) => void;
  onToggleStage: (id: string, stageIndex: number) => void;
}) {
  const todayTasks = tasks.filter(
    (t) => t.status === "today" || (t.status === "done" && wasCompletedToday(t))
  );
  const active = todayTasks.filter((t) => t.status !== "done");
  const done = todayTasks.filter((t) => t.status === "done");
  const used = totalMinutes(active) + totalMinutes(done);
  const pct = Math.min(100, Math.round((used / CAPACITY_MINUTES) * 100));
  const overCapacity = used > CAPACITY_MINUTES;

  const dateLabel = new Date().toLocaleDateString("uk-UA", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <div className="flex h-full flex-col px-4 pt-6">
      <h1 className="text-2xl font-bold capitalize text-white">{dateLabel}</h1>

      {todayTasks.length > 0 && (
        <div className="mt-3">
          <div className="flex items-center justify-between text-xs text-white/50">
            <span>
              {Math.round(used / 60 * 10) / 10} з {CAPACITY_MINUTES / 60} год
            </span>
            <span>{active.length} лишилось</span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/5">
            <div
              className={`h-full rounded-full transition-all ${overCapacity ? "bg-red-500" : "bg-accent"}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          {overCapacity && (
            <p className="mt-1.5 text-xs text-red-400">
              День перевантажено — розглянь перенесення частини задач назад в Inbox.
            </p>
          )}
        </div>
      )}

      <div className="mt-5 flex-1 space-y-3 overflow-y-auto pb-6">
        {todayTasks.length === 0 ? (
          <EmptyState />
        ) : (
          <>
            {active.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                onUpdate={onUpdate}
                onDelete={onDelete}
                showCheckbox
                onToggleDone={() => onToggleDone(task.id)}
                onToggleStage={(stageIndex) => onToggleStage(task.id, stageIndex)}
                secondaryAction={{ label: "Назад в Inbox", onClick: () => onMoveToInbox(task.id) }}
              />
            ))}
            {done.length > 0 && (
              <div className="pt-2">
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-white/30">
                  Виконано ({done.length})
                </p>
                <div className="space-y-3">
                  {done.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      onUpdate={onUpdate}
                      onDelete={onDelete}
                      showCheckbox
                      onToggleDone={() => onToggleDone(task.id)}
                      onToggleStage={(stageIndex) => onToggleStage(task.id, stageIndex)}
                    />
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function wasCompletedToday(task: Task): boolean {
  if (!task.completedAt) return false;
  const today = new Date().toISOString().slice(0, 10);
  return task.completedAt.slice(0, 10) === today;
}

function EmptyState() {
  return (
    <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 py-16 text-center">
      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-white/5">
        <svg viewBox="0 0 24 24" className="h-6 w-6 text-white/30" fill="none">
          <rect x="3" y="5" width="18" height="16" rx="2" stroke="currentColor" strokeWidth={2} />
          <path d="M3 10h18M8 3v4M16 3v4" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
        </svg>
      </div>
      <p className="max-w-[220px] text-sm text-white/40">
        План на сьогодні порожній. Додай задачі в Inbox і натисни «Сформувати план на сьогодні».
      </p>
    </div>
  );
}
