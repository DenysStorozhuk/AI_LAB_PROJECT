"use client";

import { useEffect, useRef, useState } from "react";
import { Category, Task } from "../lib/types";
import { compareTasks, stagesPatch, todayIso } from "../lib/planner";
import { ReplanControl } from "./ReplanControl";
import { CategoryInsights } from "./CategoryInsights";
import { Lang, useLang } from "../lib/i18n";

type ReplanFn = (instruction: string) => Promise<{ ok: boolean; diff?: string[]; error?: string }>;

const CATEGORY_ORDER: Category[] = ["робота", "здоровʼя", "особисте"];

// Same category semantics as Week overview (accent red / emerald / amber),
// plus a soft sticky-note tint and a fixed decorative tilt per category.
// Labels are kept separate (CATEGORY_LABEL below) since they're the only
// language-dependent part of this.
const CATEGORY_STYLE: Record<Category, { color: string; bg: string; tilt: number }> = {
  "робота": { color: "#ff3b30", bg: "#ffe1de", tilt: -3 },
  "здоровʼя": { color: "#10b981", bg: "#dcf3e8", tilt: -2 },
  "особисте": { color: "#f59e0b", bg: "#fbeecb", tilt: 3 },
};

const CATEGORY_LABEL: Record<Lang, Record<Category, string>> = {
  uk: { "робота": "Робота", "здоровʼя": "Здоровʼя", "особисте": "Особисте" },
  en: { "робота": "Work", "здоровʼя": "Health", "особисте": "Personal" },
};

const PRIORITY_LABELS: Record<Lang, string[]> = {
  uk: ["Найважливіше", "Наступне", "Може почекати"],
  en: ["Most important", "Next up", "Can wait"],
};

// Universal "done" signal — green regardless of category color, so
// completion always reads the same way across робота/здоровʼя/особисте.
const DONE_COLOR = "#10b981";
// Neutral gray for tasks that were done and got reopened — deliberately
// not a category color and not the done-green, so it reads as its own
// third state at a glance.
const REOPENED_COLOR = "#6b7280";
const ROOT_SIZE = 72;
const CARD_W = 220;
const CARD_GAP = 32;
const ROW_HEIGHT = 176;
const TASK_TOP = 150;

// Deterministic per-card jitter (same task always lands the same spot) so
// the grid feels hand-placed instead of a rigid chessboard, without cards
// jumping around on every re-render.
function jitterFor(id: string): { dx: number; dy: number; rotate: number } {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  const r1 = (h % 1000) / 1000;
  const r2 = ((h >> 8) % 1000) / 1000;
  const r3 = ((h >> 16) % 1000) / 1000;
  return { dx: (r1 - 0.5) * 22, dy: (r2 - 0.5) * 26, rotate: (r3 - 0.5) * 3.5 };
}

// `tasks` (active-only) drives the board's "what's on fire" metrics;
// `treeTasks` (active + done, done trailing) is what the tree/detail views
// render, so finished work stays visible instead of vanishing.
type Group = { category: Category; tasks: Task[]; treeTasks: Task[]; burn: number };

function taskWord(n: number, lang: Lang): string {
  if (lang === "en") return n === 1 ? "task" : "tasks";
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "задача";
  if ([2, 3, 4].includes(mod10) && ![12, 13, 14].includes(mod100)) return "задачі";
  return "задач";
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

function formatDeadlineLabel(deadline: string | null, lang: Lang): string {
  if (!deadline) return lang === "en" ? "No deadline" : "Без дедлайну";
  const today = todayIso();
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  if (deadline === today) return lang === "en" ? "Today" : "Сьогодні";
  if (deadline === tomorrow) return lang === "en" ? "Tomorrow" : "Завтра";
  if (deadline < today) return lang === "en" ? `Overdue · ${deadline}` : `Прострочено · ${deadline}`;
  return deadline;
}

function taskProgress(task: Task): number {
  if (task.status === "done") return 1;
  if (task.stages.length === 0) return 0;
  return task.stages.filter((s) => s.done).length / task.stages.length;
}

// Heuristic, computed instantly from the task's own data (deadline, stages,
// duration, energy) — not a live model call, so opening a task never waits
// on a network round trip. Framed as "AI" because it's the same signals the
// parser itself derived; flagged here for transparency.
function generateTips(task: Task, lang: Lang): string[] {
  const tips: string[] = [];
  const today = todayIso();
  if (lang === "en") {
    if (task.deadline && task.deadline <= today) {
      tips.push("Due today (or already overdue) — worth starting first.");
    }
    const nextStage = task.stages.find((s) => !s.done);
    if (nextStage) tips.push(`Next step: "${nextStage.title}".`);
    if (task.estimatedMinutes >= 60) {
      tips.push(`Long task (${formatMinutes(task.estimatedMinutes, lang)}) — split it into two sessions.`);
    }
    if (task.energy === "deep") {
      tips.push("Needs focus — better tackled during a quiet, uninterrupted stretch.");
    }
    if (tips.length === 0) {
      tips.push("Simple task — can slot in between others whenever there's a gap.");
    }
    return tips.slice(0, 3);
  }
  if (task.deadline && task.deadline <= today) {
    tips.push("Дедлайн сьогодні (чи вже минув) — варто почати першим.");
  }
  const nextStage = task.stages.find((s) => !s.done);
  if (nextStage) tips.push(`Наступний крок: «${nextStage.title}».`);
  if (task.estimatedMinutes >= 60) {
    tips.push(`Довга задача (${formatMinutes(task.estimatedMinutes, lang)}) — розбий на два підходи.`);
  }
  if (task.energy === "deep") {
    tips.push("Потребує концентрації — краще братися в спокійний час без переривань.");
  }
  if (tips.length === 0) {
    tips.push("Проста задача — можна вставити між іншими, коли зʼявиться вікно.");
  }
  return tips.slice(0, 3);
}

function generateProgressNote(task: Task, lang: Lang): string {
  const total = task.stages.length;
  const done = task.stages.filter((s) => s.done).length;
  if (lang === "en") {
    if (task.status === "done") return "Done.";
    if (total === 0) return "Not started yet.";
    if (done === 0) return "No step checked off yet.";
    if (done === total) return "Every step is checked — can close this task.";
    return `${done} of ${total} steps done.`;
  }
  if (task.status === "done") return "Готово.";
  if (total === 0) return "Ще не розпочато.";
  if (done === 0) return "Жоден крок ще не позначено.";
  if (done === total) return "Усі кроки позначені — можна закривати задачу.";
  return `Виконано ${done} з ${total} кроків.`;
}

// How much a category is "on fire" today: overdue/due-today + high-priority
// tasks weigh the most, everything else contributes a little.
function computeBurn(catTasks: Task[]): number {
  const today = todayIso();
  let score = 0;
  for (const t of catTasks) {
    const dueNow = !!t.deadline && t.deadline <= today;
    if (dueNow) score += t.priority === "high" ? 3 : t.priority === "medium" ? 2 : 1;
    else if (t.priority === "high") score += 1.5;
    else score += 0.5;
  }
  return score;
}

export function GroupsScreen({
  tasks,
  onUpdate,
  onDelete,
  onCreateTask,
  onReplan,
  onJumpToHistory,
}: {
  tasks: Task[];
  onUpdate: (id: string, patch: Partial<Task>) => void;
  onDelete: (id: string) => void;
  onCreateTask: (input: { title: string; category: Category }) => void;
  onReplan: ReplanFn;
  onJumpToHistory: (replanId: string) => void;
}) {
  const { lang } = useLang();
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  // "What's on fire" is about active work — done tasks don't burn, but they
  // still show up (trailing, in green) so progress stays visible.
  const groups: Group[] = CATEGORY_ORDER.map((category) => {
    const catActive = tasks.filter((t) => t.category === category && t.status !== "done").sort(compareTasks);
    const catDone = tasks
      .filter((t) => t.category === category && t.status === "done")
      .sort((a, b) => (b.completedAt || "").localeCompare(a.completedAt || ""));
    return { category, tasks: catActive, treeTasks: [...catActive, ...catDone], burn: computeBurn(catActive) };
  });

  const maxBurn = Math.max(...groups.map((g) => g.burn), 0);
  const hottest = groups.reduce((a, b) => (b.burn > a.burn ? b : a), groups[0]);
  const groupsSummary =
    maxBurn > 0
      ? lang === "en"
        ? `AI split your tasks into ${groups.length} topics — "${CATEGORY_LABEL.en[hottest.category]}" is burning the most.`
        : `AI розподілив задачі на ${groups.length} теми — найбільше горить «${CATEGORY_LABEL.uk[hottest.category]}».`
      : lang === "en"
        ? "Nothing's on fire — a calm moment."
        : "Нічого не горить — спокійний момент.";

  const selectedGroup = groups.find((g) => g.category === selectedCategory) ?? null;
  const selectedTask = selectedGroup?.treeTasks.find((t) => t.id === selectedTaskId) ?? null;

  function openCategory(cat: Category) {
    setSelectedCategory(cat);
    setSelectedTaskId(null);
  }
  function backToGroups() {
    setSelectedCategory(null);
    setSelectedTaskId(null);
  }
  function backToTree() {
    setSelectedTaskId(null);
  }

  return (
    <div className="mx-auto h-full w-full max-w-[1520px] overflow-y-auto px-5 pb-24 pt-6 text-ink md:px-10 md:pt-16">
      <div className="mb-2 flex items-center gap-2.5">
        <span className="h-2 w-2 rounded-full bg-accent" />
        <span className="text-xs font-bold uppercase tracking-wide text-ink/45">
          {lang === "en" ? "AI sorted the dump" : "AI розібрав дамп"}
        </span>
      </div>
      <h1 className="mb-2.5 text-3xl font-extrabold leading-tight text-ink md:text-4xl">
        {lang === "en" ? "Here's what's on fire right now" : "Ось що зараз горить"}
      </h1>
      <p className="mb-8 text-sm text-ink/55">{groupsSummary}</p>

      {!selectedGroup && (
        <GroupsBoard groups={groups} maxBurn={maxBurn} onOpen={openCategory} onReplan={onReplan} lang={lang} />
      )}

      {selectedGroup && !selectedTask && (
        <TaskTree
          group={selectedGroup}
          onBack={backToGroups}
          onOpenTask={setSelectedTaskId}
          onCreateTask={(title) => onCreateTask({ title, category: selectedGroup.category })}
          onReplan={onReplan}
          onJumpToHistory={onJumpToHistory}
          lang={lang}
        />
      )}

      {selectedGroup && selectedTask && (
        <TaskDetail
          group={selectedGroup}
          task={selectedTask}
          onBack={backToTree}
          onUpdate={onUpdate}
          onDelete={onDelete}
          onReplan={onReplan}
          onJumpToHistory={onJumpToHistory}
          lang={lang}
        />
      )}
    </div>
  );
}

function GroupsBoard({
  groups,
  maxBurn,
  onOpen,
  onReplan,
  lang,
}: {
  groups: Group[];
  maxBurn: number;
  onOpen: (cat: Category) => void;
  onReplan: ReplanFn;
  lang: Lang;
}) {
  return (
    <>
      <div className="mb-5 flex gap-2">
        <ReplanControl
          onReplan={onReplan}
          trigger={(open) => (
            <button
              onClick={open}
              className="h-10 rounded-xl border border-ink/15 px-4 text-sm font-semibold text-ink transition hover:bg-black/5"
            >
              {lang === "en" ? "🎙 Say what changed" : "🎙 Скажи, що змінилося"}
            </button>
          )}
        />
      </div>

      <div className="flex flex-wrap gap-7 py-2.5 pb-5">
        {groups.map((g) => {
          const style = CATEGORY_STYLE[g.category];
          const label = CATEGORY_LABEL[lang][g.category];
          const isHottest = g.burn === maxBurn && g.burn > 0;
          const preview =
            g.tasks.length > 0
              ? g.tasks
                  .slice(0, 2)
                  .map((t) => t.title)
                  .join(" + ")
              : lang === "en"
                ? "Nothing planned"
                : "Нічого не заплановано";
          return (
            <div
              key={g.category}
              onClick={() => onOpen(g.category)}
              className="relative min-h-[190px] w-[220px] cursor-pointer p-5 pb-4 pt-5"
              style={{
                background: style.bg,
                borderRadius: 2,
                transform: `rotate(${style.tilt}deg)`,
                boxShadow: "0 10px 20px rgba(26,23,20,0.12)",
              }}
            >
              <div className="absolute -top-2.5 left-1/2 h-4 w-[38px] -translate-x-1/2 -rotate-[4deg] rounded-sm bg-white/55 shadow-sm" />
              {isHottest && (
                <div
                  className="absolute right-3 top-2.5 -rotate-[6deg]"
                  style={{ fontFamily: "Caveat, cursive", fontSize: 15, fontWeight: 700, color: style.color }}
                >
                  {lang === "en" ? "hottest!" : "найгарячіше!"}
                </div>
              )}
              <div
                className="mb-2.5"
                style={{ fontFamily: "Caveat, cursive", fontSize: 26, fontWeight: 700, color: style.color }}
              >
                {label}
              </div>
              <div
                className="mb-3.5 h-[5px] rounded"
                style={{
                  background: style.color,
                  opacity: 0.75,
                  width: `${maxBurn > 0 ? Math.round((g.burn / maxBurn) * 100) : 0}%`,
                }}
              />
              <div
                style={{ fontFamily: "Caveat, cursive", fontSize: 17, color: style.color, opacity: 0.85, lineHeight: 1.35 }}
              >
                {preview}
              </div>
              <div className="mt-3" style={{ fontFamily: "Caveat, cursive", fontSize: 15, color: style.color, opacity: 0.6 }}>
                {g.tasks.length} {taskWord(g.tasks.length, lang)}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

function TaskTree({
  group,
  onBack,
  onOpenTask,
  onCreateTask,
  onReplan,
  onJumpToHistory,
  lang,
}: {
  group: Group;
  onBack: () => void;
  onOpenTask: (id: string) => void;
  onCreateTask: (title: string) => void;
  onReplan: ReplanFn;
  onJumpToHistory: (replanId: string) => void;
  lang: Lang;
}) {
  const style = CATEGORY_STYLE[group.category];
  const label = CATEGORY_LABEL[lang][group.category];
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const [showInsights, setShowInsights] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState(0);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => setBoxWidth(entries[0].contentRect.width));
    ro.observe(el);
    setBoxWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  function commitAdd() {
    const trimmed = draft.trim();
    if (trimmed) onCreateTask(trimmed);
    setDraft("");
    setAdding(false);
  }

  const n = group.treeTasks.length;
  const cols = boxWidth > 0 ? Math.max(1, Math.floor((boxWidth + CARD_GAP) / (CARD_W + CARD_GAP))) : 4;
  const gridWidth = cols * CARD_W + (cols - 1) * CARD_GAP;
  const rootLeft = gridWidth / 2 - ROOT_SIZE / 2;
  const rows = n > 0 ? Math.ceil(n / cols) : 0;
  const treeHeight = TASK_TOP + rows * ROW_HEIGHT + 30;
  const priorityLabels = PRIORITY_LABELS[lang];

  return (
    <div>
      <button onClick={onBack} className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-ink/50">
        {lang === "en" ? "← All categories" : "← Всі категорії"}
      </button>
      <div className="mb-7 flex items-center gap-2.5">
        <div className="h-3.5 w-3.5 rounded" style={{ background: style.color }} />
        <div className="text-2xl font-extrabold text-ink">{label}</div>
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {adding ? (
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitAdd();
              if (e.key === "Escape") {
                setDraft("");
                setAdding(false);
              }
            }}
            onBlur={commitAdd}
            placeholder={lang === "en" ? "New task…" : "Нова задача…"}
            className="min-w-[160px] rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm text-ink outline-none ring-1 ring-accent/40"
          />
        ) : (
          <button
            onClick={() => setAdding(true)}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-xl font-bold text-white"
            style={{ background: style.color }}
          >
            +
          </button>
        )}
        <ReplanControl
          onReplan={onReplan}
          trigger={(open) => (
            <button
              onClick={open}
              className="h-10 rounded-xl border border-ink/15 px-4 text-sm font-semibold text-ink transition hover:bg-black/5"
            >
              {lang === "en" ? "🎙 Say what changed" : "🎙 Скажи, що змінилося"}
            </button>
          )}
        />
      </div>

      {n === 0 ? (
        <div className="rounded-[20px] border border-ink/10 bg-white/50 p-10 text-center text-sm text-ink/45">
          {lang === "en"
            ? "Nothing here yet — add the first task with the \"+\"."
            : "Тут поки що порожньо — додай першу задачу через «+»."}
        </div>
      ) : (
        // Root anchors the topic, branches fan out to every task — wraps
        // into as many rows as needed (never scrolls sideways), and each
        // card gets a small deterministic nudge so it reads as hand-placed
        // rather than a rigid grid.
        <div ref={boxRef} className="rounded-[20px] border border-ink/10 bg-white/35 px-6 py-10 md:px-10 md:py-14">
          <div className="relative mx-auto" style={{ width: gridWidth, height: treeHeight }}>
            <svg className="absolute left-0 top-0" width={gridWidth} height={treeHeight} style={{ overflow: "visible" }}>
              {group.treeTasks.map((task, i) => {
                const row = Math.floor(i / cols);
                const col = i % cols;
                const { dx, dy } = jitterFor(task.id);
                const cardLeft = col * (CARD_W + CARD_GAP) + dx;
                const cardTop = TASK_TOP + row * ROW_HEIGHT + dy;
                const rootCenterX = rootLeft + ROOT_SIZE / 2;
                const cardCenterX = cardLeft + CARD_W / 2;
                const midY = ROOT_SIZE + (cardTop - ROOT_SIZE) * 0.5;
                const d = `M ${rootCenterX} ${ROOT_SIZE} C ${rootCenterX} ${midY}, ${cardCenterX} ${midY}, ${cardCenterX} ${cardTop}`;
                const lineColor = task.status === "done" ? DONE_COLOR : style.color;
                return (
                  <path key={task.id} d={d} stroke={lineColor} strokeWidth={1.75} fill="none" opacity={0.22} strokeLinecap="round" />
                );
              })}
            </svg>

            <button
              onClick={() => setShowInsights(true)}
              title={lang === "en" ? "Category statistics" : "Статистика по категорії"}
              className="absolute top-0 flex cursor-pointer items-center justify-center rounded-full transition hover:scale-105"
              style={{ left: rootLeft, width: ROOT_SIZE, height: ROOT_SIZE, background: style.color, boxShadow: "0 6px 16px rgba(0,0,0,0.15)" }}
            >
              <svg viewBox="0 0 24 24" className="h-6 w-6 text-white/85" fill="none">
                <path d="M5 19V11M12 19V5M19 19v-7" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>

            {group.treeTasks.map((task, i) => {
              const isDone = task.status === "done";
              // "Reopened" = was done, a stage got unchecked (or a new one
              // added) since — active again, but visually distinct from a
              // task that was never finished in the first place.
              const isReopened = !isDone && task.needsReview;
              const tier = Math.min(i, 2);
              const accentColor = isDone ? DONE_COLOR : isReopened ? REOPENED_COLOR : style.color;
              const row = Math.floor(i / cols);
              const col = i % cols;
              const { dx, dy, rotate } = jitterFor(task.id);
              const cardLeft = col * (CARD_W + CARD_GAP) + dx;
              const cardTop = TASK_TOP + row * ROW_HEIGHT + dy;
              const progress = taskProgress(task);
              const boxClasses =
                tier === 0
                  ? "cursor-pointer rounded-2xl bg-white px-5 py-4 shadow-[0_10px_22px_rgba(26,23,20,0.1)]"
                  : tier === 1
                    ? "cursor-pointer rounded-2xl bg-white px-4 py-4 opacity-90 shadow-[0_6px_14px_rgba(26,23,20,0.06)]"
                    : "cursor-pointer rounded-2xl bg-white px-4 py-3.5 opacity-70 shadow-[0_4px_10px_rgba(26,23,20,0.04)]";
              const finalBoxClasses = isDone ? `${boxClasses} opacity-80` : boxClasses;
              const borderStyle =
                tier === 0
                  ? { borderLeft: `4px solid ${accentColor}` }
                  : tier === 1
                    ? { borderLeft: `2px solid ${accentColor}` }
                    : { borderLeft: `1px dashed ${accentColor}` };
              const titleClass =
                tier === 0
                  ? "mb-1 text-base font-extrabold text-ink"
                  : tier === 1
                    ? "mb-1 text-[15px] font-semibold text-ink"
                    : "mb-1 text-sm font-medium text-ink/75";
              const finalTitleClass = isDone ? `${titleClass} line-through opacity-50` : titleClass;
              return (
                <div
                  key={task.id}
                  onClick={() => onOpenTask(task.id)}
                  className="absolute"
                  style={{ left: cardLeft, top: cardTop, width: CARD_W, transform: `rotate(${rotate}deg)` }}
                >
                  <div className={finalBoxClasses} style={borderStyle}>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <div className="text-[10px] font-bold uppercase tracking-wide" style={{ color: accentColor }}>
                        {isDone
                          ? lang === "en"
                            ? "✓ Done"
                            : "✓ Виконано"
                          : isReopened
                            ? lang === "en"
                              ? "↺ Active again"
                              : "↺ Активна знову"
                            : priorityLabels[tier]}
                      </div>
                      {task.replanTag && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onJumpToHistory(task.replanTag as string);
                          }}
                          className="shrink-0 rounded-full border border-ink/15 px-1.5 py-0.5 text-[9px] font-semibold text-ink/45 underline decoration-ink/30 transition hover:bg-black/5 hover:text-ink/70"
                          title={lang === "en" ? "Jump to the decision in History" : "Перейти до рішення в Історії"}
                        >
                          {lang === "en" ? "plan changed" : "план змінено"}
                        </button>
                      )}
                    </div>
                    <div className={finalTitleClass}>{task.title}</div>
                    <div className="mb-2.5 text-[13px] text-ink/50">{formatDeadlineLabel(task.deadline, lang)}</div>
                    <div className="h-[5px] w-full overflow-hidden rounded bg-ink/[0.08]">
                      <div className="h-full" style={{ width: `${Math.round(progress * 100)}%`, background: accentColor }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {showInsights && (
        <CategoryInsights
          category={group.category}
          style={{ label, color: style.color }}
          tasks={group.treeTasks}
          onClose={() => setShowInsights(false)}
        />
      )}
    </div>
  );
}

function TaskDetail({
  group,
  task,
  onBack,
  onUpdate,
  onDelete,
  onReplan,
  onJumpToHistory,
  lang,
}: {
  group: Group;
  task: Task;
  onBack: () => void;
  onUpdate: (id: string, patch: Partial<Task>) => void;
  onDelete: (id: string) => void;
  onReplan: ReplanFn;
  onJumpToHistory: (replanId: string) => void;
  lang: Lang;
}) {
  const style = CATEGORY_STYLE[group.category];
  const label = CATEGORY_LABEL[lang][group.category];
  const [addingStage, setAddingStage] = useState(false);
  const [stageDraft, setStageDraft] = useState("");

  const progress = taskProgress(task);
  const allDone = task.stages.length > 0 && task.stages.every((s) => s.done);
  const tips = generateTips(task, lang);
  const progressNote = generateProgressNote(task, lang);
  const priorityLabel =
    lang === "en"
      ? task.priority === "high"
        ? "High priority"
        : task.priority === "medium"
          ? "Medium priority"
          : "Low priority"
      : task.priority === "high"
        ? "Високий пріоритет"
        : task.priority === "medium"
          ? "Середній пріоритет"
          : "Низький пріоритет";

  // Both go through the shared stagesPatch() helper so completing the last
  // step marks the task done, and unchecking a step (or adding a new one)
  // on an already-done task reopens it and flags it as needing attention.
  function toggleStage(index: number) {
    const stages = task.stages.map((s, i) => (i === index ? { ...s, done: !s.done } : s));
    onUpdate(task.id, stagesPatch(task, stages));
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

  function removeStage(index: number) {
    const stages = task.stages.filter((_, i) => i !== index);
    onUpdate(task.id, stagesPatch(task, stages));
  }

  return (
    <div>
      <button onClick={onBack} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink/50">
        ← {label}
      </button>

      <div className="mb-1.5 flex flex-wrap items-center gap-2.5">
        <h2 className={`text-2xl font-extrabold ${task.status === "done" ? "text-emerald-600 line-through opacity-70" : "text-ink"}`}>
          {task.title}
        </h2>
        {task.replanTag && (
          <button
            onClick={() => onJumpToHistory(task.replanTag as string)}
            className="rounded-full border border-ink/15 px-2.5 py-1 text-[11px] font-semibold text-ink/50 underline decoration-ink/30 transition hover:bg-black/5 hover:text-ink/70"
            title={lang === "en" ? "Jump to the decision in History" : "Перейти до рішення в Історії"}
          >
            {lang === "en" ? "plan changed →" : "план змінено →"}
          </button>
        )}
      </div>
      <p className="mb-6 text-sm text-ink/50">
        {task.status === "done"
          ? lang === "en"
            ? "✓ Done"
            : "✓ Виконано"
          : `${formatMinutes(task.estimatedMinutes, lang)} · ${priorityLabel}`}
      </p>

      <div className="mb-6 flex flex-wrap gap-3.5">
        <InfoCard label={lang === "en" ? "Deadline" : "Дедлайн"} value={formatDeadlineLabel(task.deadline, lang)} />
        <InfoCard label={lang === "en" ? "Time estimate" : "Оцінка часу"} value={formatMinutes(task.estimatedMinutes, lang)} />
        <InfoCard label={lang === "en" ? "Progress" : "Прогрес"} value={`${Math.round(progress * 100)}%`} color={style.color} />
      </div>

      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="text-[13px] font-bold uppercase tracking-wide text-ink/40">
          {lang === "en" ? "Steps" : "Пункти"}
        </div>
        <div className="flex gap-2">
          {!addingStage && (
            <button
              onClick={() => setAddingStage(true)}
              className="flex h-9 w-9 items-center justify-center rounded-[10px] text-lg font-bold text-white"
              style={{ background: style.color }}
            >
              +
            </button>
          )}
          <ReplanControl
            onReplan={onReplan}
            trigger={(open) => (
              <button
                onClick={open}
                className="h-9 rounded-[10px] border border-ink/15 px-3.5 text-[13px] font-semibold text-ink transition hover:bg-black/5"
              >
                {lang === "en" ? "🎙 Say what changed" : "🎙 Скажи, що змінилося"}
              </button>
            )}
          />
        </div>
      </div>

      {addingStage && (
        <div className="mb-3">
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
            placeholder={lang === "en" ? "New step…" : "Новий пункт…"}
            className="w-full rounded-lg border border-ink/10 bg-white px-3 py-2 text-sm text-ink outline-none ring-1 ring-accent/40"
          />
        </div>
      )}

      {allDone && (
        <div className="mb-7 flex items-center justify-between rounded-[14px] border border-emerald-200 bg-emerald-50 px-4 py-4">
          <span className="text-sm font-semibold text-emerald-600">
            {lang === "en" ? "✓ All steps done" : "✓ Усі пункти виконано"}
          </span>
        </div>
      )}

      {task.status !== "done" && task.needsReview && (
        <div className="mb-7 flex items-center justify-between rounded-[14px] border border-slate-200 bg-slate-100 px-4 py-4">
          <span className="text-sm font-semibold text-slate-600">
            {lang === "en"
              ? "↺ Task reopened — check what's still left."
              : "↺ Задачу повторно відкрито — перевір, що ще залишилось."}
          </span>
        </div>
      )}

      {task.stages.length > 0 && (
        <div className="mb-7 flex flex-col gap-2.5">
          {task.stages.map((s, i) => (
            <div
              key={i}
              onClick={() => toggleStage(i)}
              className="group flex cursor-pointer items-center gap-3 rounded-xl border border-ink/[0.07] bg-white px-4 py-4"
            >
              <div
                className="h-[18px] w-[18px] shrink-0 rounded-[5px] transition-colors"
                style={{
                  border: `2px solid ${s.done ? DONE_COLOR : style.color}`,
                  background: s.done ? DONE_COLOR : "transparent",
                }}
              />
              <span className={`flex-1 text-sm ${s.done ? "text-emerald-600 line-through opacity-60" : "text-ink"}`}>
                {s.title}
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  removeStage(i);
                }}
                aria-label={lang === "en" ? "Delete step" : "Видалити пункт"}
                className="shrink-0 rounded-full p-1 text-ink/25 opacity-40 transition hover:bg-red-50 hover:text-red-500 group-hover:opacity-100"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-[18px] bg-ink p-5 text-white">
        <div className="mb-3 text-xs font-bold uppercase tracking-wide text-white/50">
          {lang === "en" ? "AI suggestions for this task" : "AI пропозиції по задачі"}
        </div>
        <div className="mb-4 flex flex-col gap-2 text-sm text-white/85">
          {tips.map((tip, i) => (
            <div key={i}>• {tip}</div>
          ))}
        </div>
        <div className="mb-2 text-xs font-bold uppercase tracking-wide text-white/50">
          {lang === "en" ? "Progress note" : "Погляд на прогрес"}
        </div>
        <div className="text-sm text-white/85">{progressNote}</div>
      </div>

      <button
        onClick={() => {
          onDelete(task.id);
          onBack();
        }}
        className="mt-4 w-full rounded-xl border border-red-200 py-2.5 text-center text-xs font-semibold text-red-500 transition hover:bg-red-50"
      >
        {lang === "en" ? "Delete task" : "Видалити задачу"}
      </button>
    </div>
  );
}

function InfoCard({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="rounded-xl border border-ink/[0.08] bg-white px-4 py-3">
      <div className="mb-0.5 text-[11px] text-ink/40">{label}</div>
      <div className="text-sm font-semibold" style={{ color: color || "#1c1b1f" }}>
        {value}
      </div>
    </div>
  );
}
