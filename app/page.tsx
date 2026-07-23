"use client";

import { useEffect, useState } from "react";
import { CaptureView } from "../components/CaptureView";
import { InboxView } from "../components/InboxView";
import { TodayView } from "../components/TodayView";
import { WeekView } from "../components/WeekView";
import { HistoryView } from "../components/HistoryView";
import { GroupsScreen } from "../components/GroupsScreen";
import { RealityCheckCard } from "../components/RealityCheckCard";
import { TabBar, TabKey } from "../components/TabBar";
import { Sidebar } from "../components/Sidebar";
import { loadReplanLog, loadTasks, saveReplanLog, saveTasks, uid } from "../lib/storage";
import { Category, ParsedTaskInput, PlanResult, ReplanLogEntry, Task } from "../lib/types";
import { planToday, assignSchedule, stagesPatch } from "../lib/planner";
import { useLang } from "../lib/i18n";

const DEFAULT_CAPACITY_MINUTES = 8 * 60;

interface RealityCheckState {
  capacityMinutes: number;
  backlog: Task[];
  result: PlanResult;
}

export default function Home() {
  const { lang } = useLang();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [replanLog, setReplanLog] = useState<ReplanLogEntry[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [tab, setTab] = useState<TabKey>("capture");
  const [realityCheck, setRealityCheck] = useState<RealityCheckState | null>(null);
  const [highlightReplanId, setHighlightReplanId] = useState<string | null>(null);

  useEffect(() => {
    setTasks(loadTasks());
    setReplanLog(loadReplanLog());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) saveTasks(tasks);
  }, [tasks, hydrated]);

  useEffect(() => {
    if (hydrated) saveReplanLog(replanLog);
  }, [replanLog, hydrated]);

  function openRealityCheck(allTasks: Task[], capacityMinutes = DEFAULT_CAPACITY_MINUTES) {
    const backlog = allTasks.filter((t) => t.status === "inbox" || t.status === "later");
    if (backlog.length === 0) return;
    const result = planToday(backlog, capacityMinutes, lang);
    setRealityCheck({ capacityMinutes, backlog, result });
  }

  function handleParsed(parsed: ParsedTaskInput[]) {
    const now = new Date().toISOString();
    const newTasks: Task[] = parsed.map((p) => ({
      id: uid(),
      title: p.title,
      priority: p.priority,
      category: p.category,
      energy: p.energy,
      estimatedMinutes: p.estimatedMinutes,
      deadline: p.deadline,
      status: "inbox",
      scheduledTime: null,
      reason: null,
      stages: p.stages.map((title) => ({ title, done: false })),
      createdAt: now,
      completedAt: null,
      replanTag: null,
      needsReview: false,
    }));
    const updated = [...tasks, ...newTasks];
    setTasks(updated);
    // Reality Check happens automatically right after Capture — that's the
    // core "does this actually fit my day" moment.
    openRealityCheck(updated);
  }

  function updateTask(id: string, patch: Partial<Task>) {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }

  function deleteTask(id: string) {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  }

  // Manual task creation from Groups — tasks normally only come from
  // Capture, but Groups lets you drop a task straight into a category tree.
  // Lands in "inbox" like everything else, so it still flows through
  // Reality Check / Week overview normally.
  function createManualTask(input: { title: string; category: Category }) {
    const now = new Date().toISOString();
    const newTask: Task = {
      id: uid(),
      title: input.title,
      priority: "medium",
      category: input.category,
      energy: "light",
      estimatedMinutes: 30,
      deadline: null,
      status: "inbox",
      scheduledTime: null,
      reason: null,
      stages: [],
      createdAt: now,
      completedAt: null,
      replanTag: null,
      needsReview: false,
    };
    setTasks((prev) => [...prev, newTask]);
  }

  function moveToToday(id: string) {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, status: "today", reason: null } : t))
    );
    setTab("today");
  }

  function moveToInbox(id: string) {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === id
          ? { ...t, status: "inbox", completedAt: null, scheduledTime: null, reason: null }
          : t
      )
    );
  }

  function toggleDone(id: string) {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const isDone = t.status === "done";
        const nextDone = !isDone;
        return {
          ...t,
          status: nextDone ? "done" : "today",
          completedAt: nextDone ? new Date().toISOString() : null,
          // Only flag as "needs review" if this checkbox is reopening a
          // task that really was done — not on a fresh completion.
          needsReview: nextDone ? false : isDone,
          // Bidirectional sync with stages: toggling the main checkbox
          // marks every stage the same way (and vice versa, see toggleStage).
          stages: t.stages.map((s) => ({ ...s, done: nextDone })),
        };
      })
    );
  }

  // Delegates to the shared stagesPatch() helper (lib/planner.ts) so every
  // screen that can edit a stage checklist — Today, Groups, TaskCard's AI
  // review — stays in sync: last stage checked completes the task,
  // unchecking any stage on a "done" task reopens it and flags it.
  function toggleStage(id: string, stageIndex: number) {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const stages = t.stages.map((s, i) => (i === stageIndex ? { ...s, done: !s.done } : s));
        return { ...t, ...stagesPatch(t, stages) };
      })
    );
  }

  function generatePlan() {
    openRealityCheck(tasks);
  }

  function acceptRealityCheck() {
    if (!realityCheck) return;
    const { backlog, result } = realityCheck;
    const scheduledTasks = result.scheduledIds
      .map((id) => backlog.find((t) => t.id === id))
      .filter((t): t is Task => !!t);
    const schedule = assignSchedule(scheduledTasks, new Date().getHours());

    setTasks((prev) =>
      prev.map((t) => {
        if (result.scheduledIds.includes(t.id)) {
          return { ...t, status: "today", scheduledTime: schedule[t.id] ?? null, reason: null };
        }
        if (result.deferredIds.includes(t.id)) {
          return {
            ...t,
            status: "later",
            scheduledTime: null,
            reason: result.deferredReasons[t.id] ?? null,
          };
        }
        return t;
      })
    );
    setRealityCheck(null);
    setTab("today");
  }

  function lightenRealityCheck() {
    if (!realityCheck) return;
    const capacityMinutes = Math.max(60, Math.round(realityCheck.capacityMinutes * 0.8));
    const result = planToday(realityCheck.backlog, capacityMinutes, lang);
    setRealityCheck({ ...realityCheck, capacityMinutes, result });
  }

  function fitMoreRealityCheck() {
    if (!realityCheck) return;
    const capacityMinutes = Math.round(realityCheck.capacityMinutes * 1.2);
    const result = planToday(realityCheck.backlog, capacityMinutes, lang);
    setRealityCheck({ ...realityCheck, capacityMinutes, result });
  }

  function dismissRealityCheck() {
    setRealityCheck(null);
    setTab("inbox");
  }

  // Clicking a "план змінено" tag in Groups jumps straight to that exact
  // Replan Out Loud round in Історія.
  function jumpToHistory(replanId: string) {
    setHighlightReplanId(replanId);
    setTab("history");
  }

  async function handleReplan(
    instruction: string
  ): Promise<{ ok: boolean; diff?: string[]; error?: string }> {
    const relevant = tasks.filter((t) => t.status === "today" || t.status === "later");
    try {
      const res = await fetch("/api/replan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          tasks: relevant,
          instruction,
          capacityMinutes: DEFAULT_CAPACITY_MINUTES,
          lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        return {
          ok: false,
          error: data.error || (lang === "en" ? "Couldn't replan the day" : "Не вдалося переплан увати день"),
        };
      }
      const updatedTasks: Task[] = Array.isArray(data.tasks) ? data.tasks : [];
      const updatedById = new Map(updatedTasks.map((t) => [t.id, t]));
      const diff: string[] = Array.isArray(data.diff) ? data.diff : [];
      const replanId = uid();

      setTasks((prev) =>
        prev.map((t) => {
          const updated = updatedById.get(t.id);
          if (!updated) return t;
          // Tag only tasks the model actually touched, so the "план
          // змінено" marker in Groups points at real decisions, not
          // everything that was merely in scope for the replan.
          const changed =
            updated.title !== t.title ||
            updated.scheduledTime !== t.scheduledTime ||
            updated.status !== t.status ||
            updated.deadline !== t.deadline ||
            updated.priority !== t.priority ||
            updated.estimatedMinutes !== t.estimatedMinutes ||
            JSON.stringify(updated.stages) !== JSON.stringify(t.stages);
          return { ...updated, replanTag: changed ? replanId : t.replanTag };
        })
      );
      // POLE's summary used to just flash and disappear — now every round
      // is kept in the History log so it's never lost.
      setReplanLog((prev) =>
        [{ id: replanId, timestamp: new Date().toISOString(), instruction, diff }, ...prev].slice(0, 200)
      );
      return { ok: true, diff };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  }

  const inboxCount = tasks.filter((t) => t.status === "inbox").length;
  const todayActiveCount = tasks.filter((t) => t.status === "today").length;

  const deferredTasksForDisplay: Task[] = realityCheck
    ? realityCheck.result.deferredIds
        .map((id) => realityCheck.backlog.find((t) => t.id === id))
        .filter((t): t is Task => !!t)
        .map((t) => ({ ...t, reason: realityCheck.result.deferredReasons[t.id] ?? t.reason }))
    : [];

  const badges = { inbox: inboxCount, today: todayActiveCount };

  return (
    <div className="flex h-dvh">
      <Sidebar active={tab} onChange={setTab} badges={badges} />
      <main
        className={`h-dvh min-w-0 flex-1 overflow-hidden pb-20 md:pb-0 ${
          tab === "capture" ? "bg-bg" : "bg-paper"
        }`}
      >
        {tab === "capture" && <CaptureView onParsed={handleParsed} />}
        {tab === "inbox" && (
          <InboxView
            tasks={tasks}
            onUpdate={updateTask}
            onDelete={deleteTask}
            onMoveToToday={moveToToday}
            onGeneratePlan={generatePlan}
            onToggleStage={toggleStage}
          />
        )}
        {tab === "week" && <WeekView tasks={tasks} onDelete={deleteTask} />}
        {tab === "groups" && (
          <GroupsScreen
            tasks={tasks}
            onUpdate={updateTask}
            onDelete={deleteTask}
            onCreateTask={createManualTask}
            onReplan={handleReplan}
            onJumpToHistory={jumpToHistory}
          />
        )}
        {tab === "history" && (
          <HistoryView log={replanLog} onClear={() => setReplanLog([])} highlightId={highlightReplanId} />
        )}
        {tab === "today" && (
          <TodayView
            tasks={tasks}
            onUpdate={updateTask}
            onDelete={deleteTask}
            onMoveToInbox={moveToInbox}
            onMoveToToday={moveToToday}
            onToggleDone={toggleDone}
            onToggleStage={toggleStage}
            onReplan={handleReplan}
          />
        )}
      </main>
      <TabBar active={tab} onChange={setTab} badges={badges} />

      {realityCheck && (
        <RealityCheckCard
          capacity={realityCheck.result.capacity}
          deferredTasks={deferredTasksForDisplay}
          scheduledCount={realityCheck.result.scheduledIds.length}
          onAccept={acceptRealityCheck}
          onLighten={lightenRealityCheck}
          onFitMore={fitMoreRealityCheck}
          onDismiss={dismissRealityCheck}
        />
      )}
    </div>
  );
}
