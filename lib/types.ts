export type Priority = "high" | "medium" | "low";
// "later" = deliberately deferred out of today's realistic plan by the
// Reality Check / planner (still visible in Today's "Не сьогодні" group),
// as opposed to "inbox" which is just unplanned backlog.
export type TaskStatus = "inbox" | "today" | "later" | "done";
export type Category = "робота" | "здоровʼя" | "особисте";
export type Energy = "deep" | "light";

export interface Stage {
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  priority: Priority;
  category: Category;
  energy: Energy;
  estimatedMinutes: number;
  deadline: string | null; // ISO date YYYY-MM-DD, or null
  status: TaskStatus;
  scheduledTime: string | null; // "HH:MM" label assigned by the planner, or null
  reason: string | null; // why it's scheduled/deferred where it is, human-readable
  stages: Stage[];
  createdAt: string; // ISO datetime
  completedAt: string | null;
  // Set to a ReplanLogEntry id whenever "Replan Out Loud" actually changes
  // this task, so the UI can flag it and link straight back to that
  // decision in Історія instead of leaving the change unexplained.
  replanTag: string | null;
  // True only when a task that was previously "done" got reopened (a stage
  // was unchecked, or a new stage was added to it). Deliberately separate
  // from `reason` (which is Reality Check's "why was this deferred" text)
  // so the two never collide in the UI.
  needsReview: boolean;
}

export interface ParsedTaskInput {
  title: string;
  priority: Priority;
  category: Category;
  energy: Energy;
  estimatedMinutes: number;
  deadline: string | null;
  stages: string[];
}

/** A clarifying question, tagged with how it should be answered in the UI. */
export type QuestionType = "yesno" | "date" | "text";

export interface ClarifyingQuestion {
  question: string;
  type: QuestionType;
}

/** Response shape from /api/parse when Claude needs more context first. */
export interface ClarifyingQuestionsResponse {
  questions: ClarifyingQuestion[];
}

/** Response shape from /api/parse when parsing succeeded. */
export interface ParsedTasksResponse {
  tasks: ParsedTaskInput[];
}

/** Reality Check: does today's plan actually fit? */
export interface CapacityInfo {
  plannedMinutes: number;
  availableMinutes: number;
  bufferMinutes: number;
  fits: boolean;
}

/** Result of planToday(): who's in today's plan, who got deferred, and why. */
export interface PlanResult {
  scheduledIds: string[];
  deferredIds: string[];
  deferredReasons: Record<string, string>;
  capacity: CapacityInfo;
}

/** Result of a "Replan Out Loud" call: updated tasks + a human-readable diff. */
export interface ReplanResult {
  tasks: Task[];
  diff: string[];
}

/** A permanent record of one "Replan Out Loud" round, so POLE's summary
 * doesn't just flash and vanish — it's kept in a history log the user can
 * scroll back through to track how their day's plan evolved. */
export interface ReplanLogEntry {
  id: string;
  timestamp: string; // ISO datetime
  instruction: string;
  diff: string[];
}

/** Week overview: per-day busy-ness after distributing the backlog. */
export type DayStatus = "free" | "usual" | "busy";

export interface DayPlan {
  date: string; // ISO YYYY-MM-DD
  label: string; // e.g. "пн, 22 лип"
  totalMinutes: number;
  capacityMinutes: number;
  status: DayStatus;
  taskIds: string[];
}

export type WeekStatus = "light" | "usual" | "busy";

export interface WeekPlanResult {
  days: DayPlan[];
  weekStatus: WeekStatus;
  totalMinutes: number;
  totalCapacity: number;
}
