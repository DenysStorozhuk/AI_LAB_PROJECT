"use client";

import { useState } from "react";
import { DayStatus, Task, WeekStatus } from "../lib/types";
import { assignSchedule, planWeek, totalMinutes } from "../lib/planner";
import { Lang, useLang } from "../lib/i18n";

const CAPACITY_PER_DAY = 8 * 60;

const DAY_STATUS_LABEL: Record<Lang, Record<DayStatus, string>> = {
  uk: { free: "Вільно", usual: "Як завжди", busy: "Дуже зайнято" },
  en: { free: "Free", usual: "As usual", busy: "Very busy" },
};

const DAY_STATUS_CLASS: Record<DayStatus, string> = {
  free: "bg-emerald-50 text-emerald-600 border-emerald-200",
  usual: "bg-amber-50 text-amber-700 border-amber-200",
  busy: "bg-red-50 text-red-600 border-red-200",
};

const DAY_STATUS_TEXT_CLASS: Record<DayStatus, string> = {
  free: "text-emerald-600",
  usual: "text-amber-600",
  busy: "text-red-600",
};

// Solid variants for the small status dot + load bar in Огляд cards.
const DAY_STATUS_DOT_CLASS: Record<DayStatus, string> = {
  free: "bg-emerald-500",
  usual: "bg-amber-500",
  busy: "bg-red-500",
};

const WEEK_STATUS_COPY: Record<Lang, Record<WeekStatus, { emoji: string; label: string }>> = {
  uk: {
    light: { emoji: "🟢", label: "Легкий тиждень" },
    usual: { emoji: "🟡", label: "Тиждень як завжди" },
    busy: { emoji: "🔴", label: "Дуже завантажений тиждень" },
  },
  en: {
    light: { emoji: "🟢", label: "Light week" },
    usual: { emoji: "🟡", label: "Week as usual" },
    busy: { emoji: "🔴", label: "Very busy week" },
  },
};

const CATEGORY_COLOR: Record<Task["category"], string> = {
  "робота": "bg-accent",
  "здоровʼя": "bg-emerald-500",
  "особисте": "bg-amber-500",
};

const CATEGORY_LABEL: Record<Lang, Record<Task["category"], string>> = {
  uk: { "робота": "Робота", "здоровʼя": "Здоровʼя", "особисте": "Особисте" },
  en: { "робота": "Work", "здоровʼя": "Health", "особисте": "Personal" },
};

// Timeline window for the "Деталі" grid: 07:00-23:00 covers a realistic day
// span without stretching short early/late tasks into unreadable slivers.
const TIMELINE_START_MIN = 7 * 60;
const TIMELINE_END_MIN = 23 * 60;
const TIMELINE_SPAN = TIMELINE_END_MIN - TIMELINE_START_MIN;
const HOUR_MARKS = [7, 9, 11, 13, 15, 17, 19, 21, 23];
const PX_PER_HOUR = 38;
const TIMELINE_HEIGHT_PX = ((TIMELINE_END_MIN - TIMELINE_START_MIN) / 60) * PX_PER_HOUR;
// A day column stays at least this wide, but when overlapping tasks need
// more lanes than that comfortably fits, the column scrolls horizontally
// instead of squeezing every lane down to an unreadable sliver. Desktop has
// plenty of spare width next to the sidebar, so lean into it.
const DAY_COLUMN_WIDTH = 260;
const MIN_LANE_WIDTH = 100;

function hm(minutes: number, lang: Lang): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (lang === "en") {
    if (h === 0) return `${m}m`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}m`;
  }
  if (h === 0) return `${m} хв`;
  if (m === 0) return `${h} год`;
  return `${h} год ${m} хв`;
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/** Ukrainian count+adjective+noun agreement for "день" ("1 вільний день",
 * "3 вільні дні", "5 вільних днів") — small enough to just hand-roll.
 * English doesn't need this: "1 busy day" / "3 busy days" only ever has
 * two forms, handled inline at the call site. */
function dayCountPhraseUk(n: number, adjBase: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} ${adjBase} день`;
  if ([2, 3, 4].includes(mod10) && ![12, 13, 14].includes(mod100)) {
    return `${n} ${adjBase.replace(/ий$/, "і")} дні`;
  }
  return `${n} ${adjBase.replace(/ий$/, "их")} днів`;
}

/** Backlog-only days don't have real clock times yet — just a rough load
 * total. To render them on the same timeline grid as "Сьогодні", give them a
 * proposed sequential schedule starting at 09:00 (same packing logic as
 * Today). It's a suggestion, not a commitment. */
function withSyntheticSchedule(tasks: Task[]): Task[] {
  const schedule = assignSchedule(tasks, 9);
  return tasks.map((t) => ({ ...t, scheduledTime: schedule[t.id] ?? t.scheduledTime }));
}

/** Greedy lane assignment (same idea calendar apps use): sort by start time,
 * drop each block into the first lane that's already free by then, else open
 * a new lane. Two blocks sharing a lane never overlap; two blocks in
 * different lanes at the same time on screen ARE the overlap. */
function assignLanes(blocks: { id: string; startMin: number; endMin: number }[]) {
  const laneEnds: number[] = [];
  const laneById = new Map<string, number>();
  const sorted = [...blocks].sort((a, b) => a.startMin - b.startMin);
  for (const b of sorted) {
    let lane = laneEnds.findIndex((end) => end <= b.startMin);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(b.endMin);
    } else {
      laneEnds[lane] = b.endMin;
    }
    laneById.set(b.id, lane);
  }
  return { laneById, laneCount: Math.max(laneEnds.length, 1) };
}

/** High-level Overview shouldn't repeat Detailed's itemized list — just a
 * per-category glance (how much of each kind of thing, and how long). */
function categoryBreakdown(dayTasks: Task[]): { category: Task["category"]; count: number; minutes: number }[] {
  const totals = new Map<Task["category"], { count: number; minutes: number }>();
  for (const t of dayTasks) {
    const cur = totals.get(t.category) ?? { count: 0, minutes: 0 };
    cur.count += 1;
    cur.minutes += t.estimatedMinutes;
    totals.set(t.category, cur);
  }
  return (Object.keys(CATEGORY_COLOR) as Task["category"][])
    .filter((c) => totals.has(c))
    .map((c) => ({ category: c, ...totals.get(c)! }));
}

function computeTimedBlocks(tasks: Task[]) {
  const timed = tasks.filter((t) => !!t.scheduledTime);
  const blocks = timed.map((t) => {
    const rawStart = timeToMinutes(t.scheduledTime as string);
    const start = Math.min(Math.max(rawStart, TIMELINE_START_MIN), TIMELINE_END_MIN - 10);
    const end = Math.min(Math.max(start + t.estimatedMinutes, start + 10), TIMELINE_END_MIN);
    return { id: t.id, startMin: start, endMin: end, task: t };
  });
  const { laneById, laneCount } = assignLanes(blocks);
  return { blocks, laneById, laneCount };
}

/** One day's column in the "Деталі" grid: a vertical Outlook/Teams-style
 * strip. Time runs top-to-bottom and overlapping tasks sit side by side in
 * their own lane. The grid is read-only here — it always reflects whatever
 * was actually decided (Reality Check, Replan Out Loud, manual delete), not
 * a manual drag-to-reschedule. */
function TimelineGrid({
  tasks,
  onDeleteBlock,
  lang,
}: {
  tasks: Task[];
  onDeleteBlock?: (taskId: string) => void;
  lang: Lang;
}) {
  const { blocks, laneById, laneCount } = computeTimedBlocks(tasks);
  const laneWidthPct = 100 / laneCount;
  // Lanes never get narrower than MIN_LANE_WIDTH — if that means the grid
  // is wider than the visible column, the wrapper below scrolls instead.
  const contentWidth = Math.max(DAY_COLUMN_WIDTH, laneCount * MIN_LANE_WIDTH);

  return (
    <div className="overflow-x-auto">
      <div
        className="relative rounded-lg border border-ink/5 bg-paper"
        style={{ height: TIMELINE_HEIGHT_PX, width: contentWidth }}
      >
        {HOUR_MARKS.map((h) => (
          <div
            key={h}
            className="absolute left-0 right-0 border-t border-ink/5"
            style={{ top: `${((h * 60 - TIMELINE_START_MIN) / TIMELINE_SPAN) * 100}%` }}
          />
        ))}
        {blocks.map((b) => {
          const lane = laneById.get(b.id) ?? 0;
          const topPct = ((b.startMin - TIMELINE_START_MIN) / TIMELINE_SPAN) * 100;
          const heightPct = ((b.endMin - b.startMin) / TIMELINE_SPAN) * 100;
          const heightPx = (heightPct / 100) * TIMELINE_HEIGHT_PX;
          return (
            <div
              key={b.id}
              title={`${b.task.scheduledTime} · ${b.task.title}`}
              className={`group absolute overflow-hidden rounded-md border border-white/40 px-2 py-1 text-[11px] font-medium leading-tight text-white shadow-sm ${
                CATEGORY_COLOR[b.task.category]
              }`}
              style={{
                top: `${topPct}%`,
                height: `${heightPct}%`,
                left: `${lane * laneWidthPct}%`,
                width: `calc(${laneWidthPct}% - 3px)`,
              }}
            >
              {heightPx >= 12 && <span className="block truncate pr-3">{b.task.title}</span>}
              {onDeleteBlock && (
                <button
                  aria-label={lang === "en" ? "Delete task" : "Видалити задачу"}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteBlock(b.task.id);
                  }}
                  className="absolute right-0.5 top-0.5 rounded bg-black/25 px-1 leading-none text-white opacity-0 transition group-hover:opacity-100"
                >
                  ×
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function WeekView({
  tasks,
  onDelete,
}: {
  tasks: Task[];
  onDelete: (id: string) => void;
}) {
  const { lang } = useLang();
  const [view, setView] = useState<"overview" | "detailed">("overview");

  const backlog = tasks.filter((t) => t.status === "inbox" || t.status === "later");
  const todayIso = new Date().toISOString().slice(0, 10);
  const todayCommitted = tasks.filter(
    (t) =>
      t.status === "today" ||
      (t.status === "done" && t.completedAt && t.completedAt.slice(0, 10) === todayIso)
  );

  const week = planWeek(backlog, {
    capacityPerDay: CAPACITY_PER_DAY,
    todayCommittedMinutes: totalMinutes(todayCommitted),
    lang,
  });

  const statusCopy = WEEK_STATUS_COPY[lang][week.weekStatus];
  const taskById = new Map(tasks.map((t) => [t.id, t]));

  const busyCount = week.days.filter((d) => d.status === "busy").length;
  const freeCount = week.days.filter((d) => d.status === "free").length;
  const weekSummary =
    lang === "en"
      ? busyCount > freeCount
        ? `This week is heavier than usual — ${busyCount} very busy day${busyCount === 1 ? "" : "s"} with no free time.`
        : freeCount > 0
          ? `This week is lighter than usual — ${freeCount} free day${freeCount === 1 ? "" : "s"}.`
          : "This week is even — no sharp swings in load."
      : busyCount > freeCount
        ? `Цей тиждень важчий, ніж зазвичай — ${dayCountPhraseUk(busyCount, "зайнятий")} без вільного часу.`
        : freeCount > 0
          ? `Цей тиждень легший, ніж зазвичай — ${dayCountPhraseUk(freeCount, "вільний")}.`
          : "Цей тиждень рівний — без різких перепадів завантаженості.";

  return (
    <div className="flex h-full w-full flex-col bg-paper px-4 pt-6 text-ink md:px-10 md:pt-16">
      <h1 className="text-3xl font-extrabold leading-tight text-ink md:text-4xl">
        {lang === "en" ? "Week" : "Тиждень"}
      </h1>
      <p className="mt-1 text-sm text-ink/50">{weekSummary}</p>

      <div className="mt-4 rounded-2xl bg-paperCard p-4 shadow-sm">
        <p className="text-lg font-bold text-ink">
          {statusCopy.emoji} {statusCopy.label}
        </p>
        <p className="mt-1 text-xs text-ink/50">
          {lang === "en"
            ? `${hm(week.totalMinutes, lang)} of ${hm(week.totalCapacity, lang)} for the week total`
            : `${hm(week.totalMinutes, lang)} із ${hm(week.totalCapacity, lang)} на тиждень загалом`}
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          {(Object.keys(CATEGORY_COLOR) as Task["category"][]).map((c) => (
            <span key={c} className="flex items-center gap-1.5 text-[11px] text-ink/50">
              <span className={`h-2 w-2 rounded-full ${CATEGORY_COLOR[c]}`} />
              {CATEGORY_LABEL[lang][c]}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-4 inline-flex w-fit gap-0.5 rounded-[11px] bg-ink/[0.06] p-[3px]">
        <button
          onClick={() => setView("overview")}
          className={`rounded-lg px-4 py-2 text-[13px] font-semibold transition ${
            view === "overview" ? "bg-paperCard text-ink shadow-sm" : "bg-transparent text-ink/50"
          }`}
        >
          {lang === "en" ? "Overview" : "Огляд"}
        </button>
        <button
          onClick={() => setView("detailed")}
          className={`rounded-lg px-4 py-2 text-[13px] font-semibold transition ${
            view === "detailed" ? "bg-paperCard text-ink shadow-sm" : "bg-transparent text-ink/50"
          }`}
        >
          {lang === "en" ? "Detailed" : "Деталі"}
        </button>
      </div>

      {view === "overview" && (
        <div className="mt-4 flex-1 space-y-3 overflow-y-auto pb-24 md:grid md:grid-cols-4 md:gap-3 md:space-y-0 lg:grid-cols-7">
          {week.days.map((day, i) => {
            const distributed = day.taskIds.map((id) => taskById.get(id)).filter((t): t is Task => !!t);
            const dayTasks =
              i === 0
                ? [...todayCommitted]
                    .sort((a, b) => (a.scheduledTime || "").localeCompare(b.scheduledTime || ""))
                    .concat(distributed)
                : distributed;
            const loadPct = Math.min(100, Math.round((day.totalMinutes / Math.max(day.capacityMinutes, 1)) * 100));
            return (
              <div key={day.date} className="min-w-0 rounded-2xl bg-paperCard p-4 shadow-sm">
                <p className="truncate text-sm font-semibold capitalize text-ink">
                  {i === 0 ? (lang === "en" ? "Today" : "Сьогодні") : day.label}
                </p>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${DAY_STATUS_DOT_CLASS[day.status]}`} />
                  <span className={`text-xs font-semibold ${DAY_STATUS_TEXT_CLASS[day.status]}`}>
                    {DAY_STATUS_LABEL[lang][day.status]}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-ink/[0.08]">
                  <div
                    className={`h-full rounded-full ${DAY_STATUS_DOT_CLASS[day.status]}`}
                    style={{ width: `${loadPct}%` }}
                  />
                </div>
                <p className="mt-1.5 text-xs text-ink/40">
                  {lang === "en" ? `${hm(day.totalMinutes, lang)} of tasks` : `${hm(day.totalMinutes, lang)} задач`}
                </p>

                {dayTasks.length > 0 ? (
                  <div className="mt-3 space-y-1.5">
                    {categoryBreakdown(dayTasks).map((b) => (
                      <div key={b.category} className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex items-center gap-1.5 text-ink/60">
                          <span className={`h-1.5 w-1.5 rounded-full ${CATEGORY_COLOR[b.category]}`} />
                          {CATEGORY_LABEL[lang][b.category]}
                        </span>
                        <span className="text-ink/40">
                          {b.count} · {hm(b.minutes, lang)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-ink/30">{lang === "en" ? "Nothing planned" : "Нічого не заплановано"}</p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {view === "detailed" && (
        <div className="mt-4 flex-1 overflow-y-auto pb-24">
          <div className="flex gap-3 overflow-x-auto pb-2">
            <div className="sticky left-0 z-10 shrink-0 bg-paper" style={{ width: 28 }}>
              <div className="h-11" />
              <div className="relative" style={{ height: TIMELINE_HEIGHT_PX }}>
                {HOUR_MARKS.map((h) => (
                  <span
                    key={h}
                    className="absolute -translate-y-1/2 text-[9px] leading-none text-ink/30"
                    style={{ top: `${((h * 60 - TIMELINE_START_MIN) / TIMELINE_SPAN) * 100}%` }}
                  >
                    {h}:00
                  </span>
                ))}
              </div>
            </div>

            {week.days.map((day, i) => {
              const distributed = day.taskIds.map((id) => taskById.get(id)).filter((t): t is Task => !!t);
              const blockTasks = i === 0 ? todayCommitted : withSyntheticSchedule(distributed);
              return (
                <div key={day.date} className="shrink-0" style={{ width: DAY_COLUMN_WIDTH }}>
                  <div className="mb-1.5 px-0.5">
                    <p className="truncate text-xs font-bold text-ink">
                      {i === 0 ? (lang === "en" ? "Today" : "Сьогодні") : day.label}
                    </p>
                    <p className={`text-[10px] font-semibold ${DAY_STATUS_TEXT_CLASS[day.status]}`}>
                      {DAY_STATUS_LABEL[lang][day.status]}
                    </p>
                  </div>
                  <TimelineGrid tasks={blockTasks} onDeleteBlock={onDelete} lang={lang} />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
