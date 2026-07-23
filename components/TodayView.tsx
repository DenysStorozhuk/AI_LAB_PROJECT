"use client";

import { Task } from "../lib/types";
import { TaskCard } from "./TaskCard";
import { ReplanControl } from "./ReplanControl";
import { totalMinutes } from "../lib/planner";
import { localeFor, useLang } from "../lib/i18n";

const CAPACITY_MINUTES = 8 * 60;

export function TodayView({
  tasks,
  onUpdate,
  onDelete,
  onMoveToInbox,
  onMoveToToday,
  onToggleDone,
  onToggleStage,
  onReplan,
}: {
  tasks: Task[];
  onUpdate: (id: string, patch: Partial<Task>) => void;
  onDelete: (id: string) => void;
  onMoveToInbox: (id: string) => void;
  onMoveToToday: (id: string) => void;
  onToggleDone: (id: string) => void;
  onToggleStage: (id: string, stageIndex: number) => void;
  onReplan: (instruction: string) => Promise<{ ok: boolean; diff?: string[]; error?: string }>;
}) {
  const { lang } = useLang();
  const todayTasks = tasks.filter(
    (t) => t.status === "today" || (t.status === "done" && wasCompletedToday(t))
  );
  const laterTasks = tasks.filter((t) => t.status === "later");
  const active = todayTasks.filter((t) => t.status !== "done");
  const done = todayTasks.filter((t) => t.status === "done");
  const now = active[0];
  const next = active.slice(1);

  const used = totalMinutes(active) + totalMinutes(done);
  const pct = Math.min(100, Math.round((used / CAPACITY_MINUTES) * 100));
  const overCapacity = used > CAPACITY_MINUTES;

  const dateLabel = new Date().toLocaleDateString(localeFor(lang), {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <div className="mx-auto flex h-full w-full max-w-2xl flex-col bg-paper px-4 pt-6 text-ink md:px-10 md:pt-16">
      <h1 className="text-3xl font-bold capitalize leading-tight text-ink">{dateLabel}</h1>

      {todayTasks.length > 0 && (
        <div className="mt-3">
          <div className="flex items-center justify-between text-xs text-ink/50">
            <span>
              {lang === "en"
                ? `${Math.round((used / 60) * 10) / 10} of ${CAPACITY_MINUTES / 60}h`
                : `${Math.round((used / 60) * 10) / 10} з ${CAPACITY_MINUTES / 60} год`}
            </span>
            <span>{lang === "en" ? `${active.length} left` : `${active.length} лишилось`}</span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-black/5">
            <div
              className={`h-full rounded-full transition-all ${overCapacity ? "bg-red-400" : "bg-accent"}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          {overCapacity && (
            <p className="mt-1.5 text-xs text-red-500">
              {lang === "en"
                ? "The day is overloaded — tell POLE what should move."
                : "День перевантажено — скажи POLE, що варто перенести."}
            </p>
          )}
        </div>
      )}

      <div className="mt-5 flex-1 space-y-5 overflow-y-auto pb-28">
        {todayTasks.length === 0 && laterTasks.length === 0 ? (
          <EmptyState lang={lang} />
        ) : (
          <>
            {now && (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-accent">
                  {lang === "en" ? "Now" : "Зараз"}
                </p>
                <TaskCard
                  task={now}
                  onUpdate={onUpdate}
                  onDelete={onDelete}
                  showCheckbox
                  onToggleDone={() => onToggleDone(now.id)}
                  onToggleStage={(stageIndex) => onToggleStage(now.id, stageIndex)}
                  secondaryAction={{
                    label: lang === "en" ? "Back to Inbox" : "Назад в Inbox",
                    onClick: () => onMoveToInbox(now.id),
                  }}
                />
              </div>
            )}

            {next.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink/40">
                  {lang === "en" ? "Next" : "Далі"}
                </p>
                <div className="space-y-3">
                  {next.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      onUpdate={onUpdate}
                      onDelete={onDelete}
                      showCheckbox
                      onToggleDone={() => onToggleDone(task.id)}
                      onToggleStage={(stageIndex) => onToggleStage(task.id, stageIndex)}
                      secondaryAction={{
                        label: lang === "en" ? "Back to Inbox" : "Назад в Inbox",
                        onClick: () => onMoveToInbox(task.id),
                      }}
                    />
                  ))}
                </div>
              </div>
            )}

            {laterTasks.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink/40">
                  {lang === "en" ? "Not today" : "Не сьогодні"}
                </p>
                <div className="space-y-3">
                  {laterTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      onUpdate={onUpdate}
                      onDelete={onDelete}
                      primaryAction={{
                        label: lang === "en" ? "Do it today anyway" : "Все ж сьогодні",
                        onClick: () => onMoveToToday(task.id),
                      }}
                      onToggleStage={(stageIndex) => onToggleStage(task.id, stageIndex)}
                    />
                  ))}
                </div>
              </div>
            )}

            {done.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink/30">
                  {lang === "en" ? `Done (${done.length})` : `Виконано (${done.length})`}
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

      {todayTasks.length > 0 && <ReplanControl onReplan={onReplan} />}
    </div>
  );
}

function wasCompletedToday(task: Task): boolean {
  if (!task.completedAt) return false;
  const today = new Date().toISOString().slice(0, 10);
  return task.completedAt.slice(0, 10) === today;
}

function EmptyState({ lang }: { lang: "uk" | "en" }) {
  return (
    <div className="flex h-full flex-col items-center justify-center rounded-2xl border border-dashed border-black/10 py-16 text-center">
      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-black/5">
        <svg viewBox="0 0 24 24" className="h-6 w-6 text-ink/30" fill="none">
          <rect x="3" y="5" width="18" height="16" rx="2" stroke="currentColor" strokeWidth={2} />
          <path d="M3 10h18M8 3v4M16 3v4" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
        </svg>
      </div>
      <p className="max-w-[220px] text-sm text-ink/40">
        {lang === "en"
          ? "Today's plan is empty. Dictate everything on Capture — POLE will check if it fits."
          : "План на сьогодні порожній. Продиктуй все на Capture — POLE сам перевірить, чи це вміщається."}
      </p>
    </div>
  );
}
