"use client";

import { Task } from "./types";

// Bumped to v2 when `category` and `stages` were added to the Task shape —
// old v1 data (saved before that change) is intentionally not migrated,
// just ignored, so we never render a task missing fields the UI assumes
// exist (e.g. `task.stages.length`).
const STORAGE_KEY = "ai-day-planner.tasks.v2";

/** Defensive backfill in case older/partial data ever slips through. */
function normalizeTask(raw: any): Task {
  return {
    ...raw,
    category: raw?.category ?? "особисте",
    stages: Array.isArray(raw?.stages) ? raw.stages : [],
  };
}

export function loadTasks(): Task[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeTask);
  } catch {
    return [];
  }
}

export function saveTasks(tasks: Task[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch {
    // ignore quota errors
  }
}

export function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}
