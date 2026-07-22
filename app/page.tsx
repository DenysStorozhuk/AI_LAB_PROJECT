"use client";

import { useEffect, useState } from "react";
import { CaptureView } from "../components/CaptureView";
import { InboxView } from "../components/InboxView";
import { TodayView } from "../components/TodayView";
import { TabBar, TabKey } from "../components/TabBar";
import { loadTasks, saveTasks, uid } from "../lib/storage";
import { ParsedTaskInput, Task } from "../lib/types";
import { planToday } from "../lib/planner";

export default function Home() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [tab, setTab] = useState<TabKey>("capture");

  useEffect(() => {
    setTasks(loadTasks());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) saveTasks(tasks);
  }, [tasks, hydrated]);

  function handleParsed(parsed: ParsedTaskInput[]) {
    const now = new Date().toISOString();
    const newTasks: Task[] = parsed.map((p) => ({
      id: uid(),
      title: p.title,
      priority: p.priority,
      category: p.category,
      estimatedMinutes: p.estimatedMinutes,
      deadline: p.deadline,
      status: "inbox",
      stages: p.stages.map((title) => ({ title, done: false })),
      createdAt: now,
      completedAt: null,
    }));
    setTasks((prev) => [...prev, ...newTasks]);
  }

  function updateTask(id: string, patch: Partial<Task>) {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }

  function deleteTask(id: string) {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  }

  function moveToToday(id: string) {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status: "today" } : t)));
    setTab("today");
  }

  function moveToInbox(id: string) {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, status: "inbox", completedAt: null } : t))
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
          // Bidirectional sync with stages: toggling the main checkbox
          // marks every stage the same way (and vice versa, see toggleStage).
          stages: t.stages.map((s) => ({ ...s, done: nextDone })),
        };
      })
    );
  }

  function toggleStage(id: string, stageIndex: number) {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const stages = t.stages.map((s, i) => (i === stageIndex ? { ...s, done: !s.done } : s));
        const allDone = stages.length > 0 && stages.every((s) => s.done);
        const wasDone = t.status === "done";
        if (allDone && !wasDone) {
          return { ...t, stages, status: "done", completedAt: new Date().toISOString() };
        }
        if (!allDone && wasDone) {
          return { ...t, stages, status: "today", completedAt: null };
        }
        return { ...t, stages };
      })
    );
  }

  function generatePlan() {
    setTasks((prev) => {
      const backlog = prev.filter((t) => t.status === "inbox");
      const pickedIds = new Set(planToday(backlog));
      return prev.map((t) => (pickedIds.has(t.id) ? { ...t, status: "today" } : t));
    });
    setTab("today");
  }

  const inboxCount = tasks.filter((t) => t.status === "inbox").length;
  const todayActiveCount = tasks.filter((t) => t.status === "today").length;

  return (
    <main className="mx-auto flex h-dvh max-w-sm flex-col bg-bg">
      <div className="flex-1 overflow-hidden pb-20">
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
        {tab === "today" && (
          <TodayView
            tasks={tasks}
            onUpdate={updateTask}
            onDelete={deleteTask}
            onMoveToInbox={moveToInbox}
            onToggleDone={toggleDone}
            onToggleStage={toggleStage}
          />
        )}
      </div>
      <TabBar
        active={tab}
        onChange={setTab}
        badges={{ inbox: inboxCount, today: todayActiveCount }}
        extraClassName={tab === "capture" ? "chrome-blur overflow-hidden" : ""}
      />
    </main>
  );
}
