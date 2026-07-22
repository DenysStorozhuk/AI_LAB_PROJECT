export type Priority = "high" | "medium" | "low";
export type TaskStatus = "inbox" | "today" | "done";
export type Category = "робота" | "здоровʼя" | "особисте";

export interface Stage {
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  priority: Priority;
  category: Category;
  estimatedMinutes: number;
  deadline: string | null; // ISO date YYYY-MM-DD, or null
  status: TaskStatus;
  stages: Stage[];
  createdAt: string; // ISO datetime
  completedAt: string | null;
}

export interface ParsedTaskInput {
  title: string;
  priority: Priority;
  category: Category;
  estimatedMinutes: number;
  deadline: string | null;
  stages: string[];
}

/** Response shape from /api/parse when Claude needs more context first. */
export interface ClarifyingQuestionsResponse {
  questions: string[];
}

/** Response shape from /api/parse when parsing succeeded. */
export interface ParsedTasksResponse {
  tasks: ParsedTaskInput[];
}
