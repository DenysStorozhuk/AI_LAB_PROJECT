import { Task } from "./types";

const PRIORITY_WEIGHT: Record<Task["priority"], number> = {
  high: 0,
  medium: 1,
  low: 2,
};

function todayIso(): string {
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

function compareTasks(a: Task, b: Task): number {
  const sa = score(a);
  const sb = score(b);
  for (let i = 0; i < sa.length; i++) {
    if (sa[i] !== sb[i]) return sa[i] - sb[i];
  }
  return 0;
}

/**
 * Builds today's plan from the inbox backlog, respecting a daily time
 * capacity (in minutes). Returns the ids of tasks that should move to
 * status "today".
 */
export function planToday(backlog: Task[], capacityMinutes = 8 * 60): string[] {
  const sorted = [...backlog].sort(compareTasks);
  const picked: string[] = [];
  let used = 0;

  for (const task of sorted) {
    const cost = task.estimatedMinutes > 0 ? task.estimatedMinutes : 30;
    // Always let in overdue/due-today tasks even if slightly over capacity,
    // otherwise respect capacity.
    const isUrgent = task.deadline !== null && task.deadline <= todayIso();
    if (used + cost <= capacityMinutes || isUrgent) {
      picked.push(task.id);
      used += cost;
    }
  }
  return picked;
}

export function totalMinutes(tasks: Task[]): number {
  return tasks.reduce((sum, t) => sum + (t.estimatedMinutes || 0), 0);
}
