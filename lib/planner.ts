import { Task, PlanResult, CapacityInfo, DayPlan, DayStatus, WeekPlanResult, WeekStatus, Stage } from "./types";

// Kept self-contained (not importing lib/i18n's Lang type) so this pure
// planning module has no dependency on the UI layer.
type PlannerLang = "uk" | "en";
const PLANNER_LOCALE: Record<PlannerLang, string> = { uk: "uk-UA", en: "en-US" };

const PRIORITY_WEIGHT: Record<Task["priority"], number> = {
  high: 0,
  medium: 1,
  low: 2,
};

// Reserve ~15% of the day as buffer — never schedule the day down to the
// minute. This is the "Reality Check" core rule: a plan that technically
// fits with zero slack isn't a realistic plan.
const BUFFER_FRACTION = 0.15;

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Score used to sort backlog tasks for Today selection.
 * Overdue / due-today tasks first, then priority, then oldest-created first.
 */
function score(task: Task): [number, number, number] {
  const today = todayIso();
  let deadlineBucket = 3; // no deadline
  if (task.deadline) {
    if (task.deadline <= today) deadlineBucket = 0; // overdue or due today
    else deadlineBucket = 1; // future deadline, still sooner than "none"
  }
  return [deadlineBucket, PRIORITY_WEIGHT[task.priority], new Date(task.createdAt).getTime()];
}

export function compareTasks(a: Task, b: Task): number {
  const sa = score(a);
  const sb = score(b);
  for (let i = 0; i < sa.length; i++) {
    if (sa[i] !== sb[i]) return sa[i] - sb[i];
  }
  return 0;
}

/**
 * Single source of truth for keeping `status`/`completedAt`/`needsReview`
 * in sync with a task's stage checklist, no matter which screen edited the
 * stages (Today, Groups, or the AI "Уточнити з POLE" review). Checking the
 * last remaining stage completes the task; unchecking any stage (or adding
 * a fresh one) on an already-"done" task reopens it and flags it via
 * `needsReview` so the UI can call it out without touching `reason`
 * (which is Reality Check's unrelated "why was this deferred" text).
 */
export function stagesPatch(task: Task, stages: Stage[]): Partial<Task> {
  const allDone = stages.length > 0 && stages.every((s) => s.done);
  const wasDone = task.status === "done";
  if (allDone && !wasDone) {
    return { stages, status: "done", completedAt: new Date().toISOString(), needsReview: false };
  }
  if (!allDone && wasDone) {
    return { stages, status: "today", completedAt: null, needsReview: true };
  }
  return { stages };
}

/**
 * Self-heal pass run once when tasks are loaded from storage: the stage
 * checklist is the ground truth for "done", so any task whose stored
 * `status` disagrees with its own stages (from data seeded before this
 * sync existed, or edited some other way) gets corrected immediately
 * instead of showing a contradictory card forever.
 */
export function reconcileTaskOnLoad(task: Task): Task {
  if (task.stages.length === 0) return task;
  const allDone = task.stages.every((s) => s.done);
  const wasDone = task.status === "done";
  if (allDone && !wasDone) {
    return { ...task, status: "done", completedAt: task.completedAt ?? new Date().toISOString(), needsReview: false };
  }
  if (!allDone && wasDone) {
    return { ...task, status: "today", completedAt: null, needsReview: true };
  }
  return task;
}

export function totalMinutes(tasks: Task[]): number {
  return tasks.reduce((sum, t) => sum + (t.estimatedMinutes || 0), 0);
}

function formatClock(minutesFromStart: number, startHour: number): string {
  const totalMin = startHour * 60 + minutesFromStart;
  const h = Math.floor(totalMin / 60) % 24;
  const m = totalMin % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * Reality Check: builds today's plan from the backlog, respecting a daily
 * time capacity and always keeping a buffer. Nothing is ever silently
 * dropped — anything that doesn't fit is deferred with a reason attached,
 * so the UI can show it under "Не сьогодні" instead of making it vanish.
 */
export function planToday(backlog: Task[], capacityMinutes = 8 * 60, lang: PlannerLang = "uk"): PlanResult {
  const sorted = [...backlog].sort(compareTasks);
  const bufferMinutes = Math.round(capacityMinutes * BUFFER_FRACTION);
  const usableMinutes = capacityMinutes - bufferMinutes;
  const today = todayIso();

  const scheduledIds: string[] = [];
  const deferredIds: string[] = [];
  const deferredReasons: Record<string, string> = {};
  let used = 0;

  for (const task of sorted) {
    const cost = task.estimatedMinutes > 0 ? task.estimatedMinutes : 30;
    const isUrgent = task.deadline !== null && task.deadline <= today;

    // Urgent (overdue/due-today) tasks are always let in, even over the
    // usable budget — we surface that trade-off via `fits` instead of
    // hiding it.
    if (used + cost <= usableMinutes || isUrgent) {
      scheduledIds.push(task.id);
      used += cost;
    } else {
      deferredIds.push(task.id);
      const isDueToday = !!(task.deadline && task.deadline <= today);
      deferredReasons[task.id] =
        lang === "en"
          ? isDueToday
            ? "Due today, but there's no time left in the plan."
            : "Deferred — doesn't fit into today's time with the buffer."
          : isDueToday
            ? "Дедлайн сьогодні, але часу вже не лишилось у плані."
            : "Перенесено — не вміщається у сьогоднішній час із буфером.";
    }
  }

  const plannedMinutes = totalMinutes(backlog);
  const capacity: CapacityInfo = {
    plannedMinutes,
    availableMinutes: capacityMinutes,
    bufferMinutes,
    fits: plannedMinutes <= usableMinutes,
  };

  return { scheduledIds, deferredIds, deferredReasons, capacity };
}

/**
 * Assigns sequential "HH:MM" labels to a set of already-ordered tasks,
 * starting from `startHour` (default 09:00).
 */
export function assignSchedule(tasks: Task[], startHour = 9): Record<string, string> {
  const schedule: Record<string, string> = {};
  let cursor = 0;
  for (const task of tasks) {
    schedule[task.id] = formatClock(cursor, startHour);
    cursor += task.estimatedMinutes > 0 ? task.estimatedMinutes : 30;
  }
  return schedule;
}

function dayStatusFor(used: number, usableMinutes: number): DayStatus {
  if (used < usableMinutes * 0.5) return "free";
  if (used <= usableMinutes) return "usual";
  return "busy";
}

/**
 * Week overview: actually distributes the backlog (not just deadlines)
 * across the next `horizonDays`, leveling the load — each task goes to the
 * least-loaded day that's still on-or-before its deadline (if any), so some
 * days end up genuinely lighter than others instead of everything piling
 * onto "no deadline = whenever". Nothing is ever silently dropped: if every
 * eligible day is already full, the task still lands on the least-loaded
 * eligible day (allowed to overflow it), same "never drop, just be honest
 * about it" rule as planToday.
 */
export function planWeek(
  backlog: Task[],
  options?: {
    startDate?: Date;
    horizonDays?: number;
    capacityPerDay?: number;
    todayCommittedMinutes?: number;
    lang?: PlannerLang;
  }
): WeekPlanResult {
  const startDate = options?.startDate ?? new Date();
  const horizonDays = options?.horizonDays ?? 7;
  const capacityPerDay = options?.capacityPerDay ?? 8 * 60;
  const locale = PLANNER_LOCALE[options?.lang ?? "uk"];
  const usablePerDay = capacityPerDay - Math.round(capacityPerDay * BUFFER_FRACTION);

  const buckets: { date: string; label: string; used: number; taskIds: string[] }[] = [];
  for (let i = 0; i < horizonDays; i++) {
    const d = new Date(startDate);
    d.setDate(d.getDate() + i);
    const iso = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
    buckets.push({ date: iso, label, used: 0, taskIds: [] });
  }
  // Whatever's already committed to "today" (via Reality Check) counts
  // against today's bucket before we distribute the rest of the backlog.
  buckets[0].used += options?.todayCommittedMinutes ?? 0;

  const sorted = [...backlog].sort(compareTasks);

  for (const task of sorted) {
    const cost = task.estimatedMinutes > 0 ? task.estimatedMinutes : 30;

    let deadlineIndex = horizonDays - 1;
    if (task.deadline) {
      const diffDays = Math.round(
        (new Date(task.deadline + "T00:00:00").getTime() - new Date(buckets[0].date + "T00:00:00").getTime()) /
          86400000
      );
      deadlineIndex = diffDays <= 0 ? 0 : Math.min(diffDays, horizonDays - 1);
    }

    let chosen = -1;
    let bestUsed = Infinity;
    for (let i = 0; i <= deadlineIndex; i++) {
      if (buckets[i].used + cost <= usablePerDay && buckets[i].used < bestUsed) {
        bestUsed = buckets[i].used;
        chosen = i;
      }
    }
    if (chosen === -1) {
      // No day in range has room — never drop the task, just pile it onto
      // whichever eligible day is least bad.
      for (let i = 0; i <= deadlineIndex; i++) {
        if (buckets[i].used < bestUsed) {
          bestUsed = buckets[i].used;
          chosen = i;
        }
      }
    }
    buckets[chosen].used += cost;
    buckets[chosen].taskIds.push(task.id);
  }

  const days: DayPlan[] = buckets.map((b) => ({
    date: b.date,
    label: b.label,
    totalMinutes: b.used,
    capacityMinutes: capacityPerDay,
    status: dayStatusFor(b.used, usablePerDay),
    taskIds: b.taskIds,
  }));

  const totalMinutesUsed = days.reduce((s, d) => s + d.totalMinutes, 0);
  const totalCapacity = capacityPerDay * horizonDays;
  const ratio = totalMinutesUsed / Math.max(totalCapacity, 1);
  const weekStatus: WeekStatus = ratio < 0.5 ? "light" : ratio <= 0.9 ? "usual" : "busy";

  return { days, weekStatus, totalMinutes: totalMinutesUsed, totalCapacity };
}
