"use client";

import { ReplanLogEntry, Task } from "./types";
import { reconcileTaskOnLoad } from "./planner";

// Bumped to v3 for the POL rebrand: added `energy`, `scheduledTime`, `reason`,
// and the "later" status. Old data is intentionally not migrated, just
// ignored, so we never render a task missing fields the UI assumes exist.
const STORAGE_KEY = "ai-day-planner.tasks.v3";

const REPLAN_LOG_KEY = "ai-day-planner.replanLog.v1";
const REPLAN_LOG_MAX = 200;

/** Defensive backfill in case older/partial data ever slips through. */
function normalizeTask(raw: any): Task {
  return {
    ...raw,
    category: raw?.category ?? "особисте",
    energy: raw?.energy === "deep" || raw?.energy === "light" ? raw.energy : "light",
    scheduledTime: typeof raw?.scheduledTime === "string" ? raw.scheduledTime : null,
    reason: typeof raw?.reason === "string" ? raw.reason : null,
    stages: Array.isArray(raw?.stages) ? raw.stages : [],
    replanTag: typeof raw?.replanTag === "string" ? raw.replanTag : null,
    needsReview: typeof raw?.needsReview === "boolean" ? raw.needsReview : false,
  };
}

export function loadTasks(): Task[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Self-heal any task whose stored status disagrees with its own stage
    // checklist (old data from before the sync fix, or seeded test data).
    return parsed.map(normalizeTask).map(reconcileTaskOnLoad);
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

export function loadReplanLog(): ReplanLogEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(REPLAN_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveReplanLog(log: ReplanLogEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(REPLAN_LOG_KEY, JSON.stringify(log.slice(0, REPLAN_LOG_MAX)));
  } catch {
    // ignore quota errors
  }
}
