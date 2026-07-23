"use client";

import { useState } from "react";
import { Category, Task, TaskStatus } from "../lib/types";
import { todayIso } from "../lib/planner";
import { Lang, useLang } from "../lib/i18n";

const STATUS_ORDER: TaskStatus[] = ["inbox", "today", "later", "done"];
const STATUS_COLORS: Record<TaskStatus, string> = {
  inbox: "#94a3b8",
  today: "#3b82f6",
  later: "#f59e0b",
  done: "#10b981",
};
const STATUS_LABELS: Record<Lang, Record<TaskStatus, string>> = {
  uk: { inbox: "Inbox", today: "Сьогодні", later: "Пізніше", done: "Виконано" },
  en: { inbox: "Inbox", today: "Today", later: "Later", done: "Done" },
};
const PRIORITY_COLORS = { high: "#ef4444", medium: "#f59e0b", low: "#94a3b8" } as const;
const PRIORITY_LABELS: Record<Lang, Record<"high" | "medium" | "low", string>> = {
  uk: { high: "Високий", medium: "Середній", low: "Низький" },
  en: { high: "High", medium: "Medium", low: "Low" },
};

// Rough keyword → agent-specialization mapping so the "automation ideas"
// section can suggest something more useful than a generic "AI could do
// this" — the point is to make the day feel lighter, not just flag noise.
// The match patterns stay bilingual (task titles can be typed in either
// language regardless of UI mode); only the displayed label follows `lang`.
const AUTOMATION_KEYWORDS: { match: RegExp; agent: Record<Lang, string> }[] = [
  {
    match: /пошт|лист|email|inbox|mail/i,
    agent: { uk: "email-агент (розбір і сортування пошти)", en: "email agent (triaging and sorting mail)" },
  },
  {
    match: /звіт|report|презентаці|presentation/i,
    agent: { uk: "агент звітності (збір і форматування)", en: "reporting agent (compiling and formatting)" },
  },
  {
    match: /бекап|backup|резервн/i,
    agent: { uk: "IT-агент (резервне копіювання)", en: "IT agent (backups)" },
  },
  {
    match: /дзвін|зустріч|calendar|календар|запис|meeting|call/i,
    agent: { uk: "агент планування зустрічей", en: "meeting-scheduling agent" },
  },
  {
    match: /crm|налаштування|адмін|admin|setup/i,
    agent: { uk: "агент адміністрування CRM", en: "CRM admin agent" },
  },
  {
    match: /клієнт|client|customer/i,
    agent: { uk: "агент клієнтської підтримки", en: "client-support agent" },
  },
];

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

function DonutChart({
  segments,
  size = 132,
  thickness = 16,
}: {
  segments: { label: string; value: number; color: string }[];
  size?: number;
  thickness?: number;
}) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0">
      {total === 0 ? (
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#e5e7eb" strokeWidth={thickness} />
      ) : (
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          {segments
            .filter((s) => s.value > 0)
            .map((seg, i) => {
              const dash = (seg.value / total) * circumference;
              const el = (
                <circle
                  key={i}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={thickness}
                  strokeDasharray={`${dash} ${circumference - dash}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += dash;
              return el;
            })}
        </g>
      )}
      <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central" className="fill-ink text-xl font-extrabold">
        {total}
      </text>
    </svg>
  );
}

function BarRow({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="flex items-center gap-3">
      <div className="w-20 shrink-0 text-xs text-ink/60">{label}</div>
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-ink/[0.06]">
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
      </div>
      <div className="w-6 shrink-0 text-right text-xs font-semibold text-ink">{value}</div>
    </div>
  );
}

// Heuristic, not a live AI call — same style as TaskDetail's "AI tips":
// fast, free, and grounded only in data that's actually on screen.
function generateInsights(tasks: Task[], lang: Lang): string[] {
  const insights: string[] = [];
  const today = todayIso();
  const active = tasks.filter((t) => t.status !== "done");
  const overdue = active.filter((t) => t.deadline && t.deadline < today);
  const noDeadline = active.filter((t) => !t.deadline).length;
  const reopened = tasks.filter((t) => t.needsReview).length;
  const highActive = active.filter((t) => t.priority === "high").length;

  if (lang === "en") {
    if (active.length > 0 && overdue.length > 0) {
      insights.push(`${overdue.length} of ${active.length} active tasks are overdue — worth clearing this category first.`);
    }
    if (active.length > 0 && noDeadline / active.length > 0.4) {
      insights.push(`${noDeadline} tasks have no deadline — set dates so POLE can plan the week more precisely.`);
    }
    if (reopened > 0) {
      insights.push(`${reopened} tasks had to be reopened — maybe the "done" step comes too early.`);
    }
    if (highActive > 3) {
      insights.push(`${highActive} tasks are flagged "most important" at once — if everything's on fire, nothing really is.`);
    }
    if (tasks.length > 0 && tasks.every((t) => t.status !== "done")) {
      insights.push("No task finished yet in this category — start with the shortest one to get moving.");
    }
    if (insights.length === 0) {
      insights.push("Category looks stable — no obvious issues.");
    }
    return insights;
  }

  if (active.length > 0 && overdue.length > 0) {
    insights.push(`${overdue.length} із ${active.length} активних задач прострочено — варто розчистити цю категорію першою.`);
  }
  if (active.length > 0 && noDeadline / active.length > 0.4) {
    insights.push(`${noDeadline} задач без дедлайну — постав дати, щоб POLE міг точніше планувати тиждень.`);
  }
  if (reopened > 0) {
    insights.push(`${reopened} задач довелось повторно відкрити — можливо, крок «готово» настає зарано.`);
  }
  if (highActive > 3) {
    insights.push(`${highActive} задач одночасно позначені як «найважливіше» — якщо все горить, насправді нічого не горить.`);
  }
  if (tasks.length > 0 && tasks.every((t) => t.status !== "done")) {
    insights.push("У цій категорії ще жодної завершеної задачі — почни з найкоротшої, щоб зрушити з місця.");
  }
  if (insights.length === 0) {
    insights.push("Категорія у стабільному стані — явних проблем не видно.");
  }
  return insights;
}

export interface AutomationInstance {
  deadline: string | null;
  status: TaskStatus;
  priority: Task["priority"];
  estimatedMinutes: number;
}

export interface AutomationIdea {
  title: string;
  count: number;
  minutes: number;
  agent: string;
  instances: AutomationInstance[];
  // Union of stage titles seen across every repeat, in first-seen order —
  // gives the agent an actual procedure to follow instead of just a title.
  typicalSteps: string[];
}

// Deliberately conservative: not everything that repeats is worth handing
// off. Only surface a task group if it (a) actually repeats and (b) matches
// a keyword we can name a real specialization for — no generic "AI could
// maybe do this" filler — then cap it to the 2-3 strongest candidates so
// the list stays a short, credible shortlist instead of a wall of noise.
function generateAutomationIdeas(tasks: Task[], lang: Lang): AutomationIdea[] {
  const groups = new Map<string, Task[]>();
  tasks.forEach((t) => {
    const key = t.title.trim().toLowerCase();
    const list = groups.get(key) ?? [];
    list.push(t);
    groups.set(key, list);
  });

  const candidates: AutomationIdea[] = [];
  groups.forEach((list, key) => {
    if (list.length < 2) return;
    const agentMatch = AUTOMATION_KEYWORDS.find((k) => k.match.test(key));
    if (!agentMatch) return; // no plausible specialization → not a real automation candidate

    const seenSteps = new Set<string>();
    const typicalSteps: string[] = [];
    list.forEach((t) => {
      t.stages.forEach((s) => {
        const norm = s.title.trim();
        const key2 = norm.toLowerCase();
        if (norm && !seenSteps.has(key2)) {
          seenSteps.add(key2);
          typicalSteps.push(norm);
        }
      });
    });

    candidates.push({
      title: list[0].title,
      count: list.length,
      minutes: list.reduce((sum, t) => sum + t.estimatedMinutes, 0),
      agent: agentMatch.agent[lang],
      instances: list.map((t) => ({
        deadline: t.deadline,
        status: t.status,
        priority: t.priority,
        estimatedMinutes: t.estimatedMinutes,
      })),
      typicalSteps: typicalSteps.slice(0, 8),
    });
  });

  return candidates.sort((a, b) => b.count - a.count || b.minutes - a.minutes).slice(0, 3);
}

// The planner doesn't know which agent tool (if any) the person already
// uses — so instead of guessing an integration, it packages exactly what
// that agent would need: what the work actually involves (steps gathered
// from real past repeats), how often it comes up, and the specifics of
// each open instance — ready to paste wherever the person delegates work.
function buildHandoffBrief(categoryLabel: string, idea: AutomationIdea, lang: Lang): string {
  if (lang === "en") {
    const lines = [
      `Category: ${categoryLabel}`,
      `Task: ${idea.title}`,
      `Repeats: ${idea.count} time(s) · roughly ${formatMinutes(idea.minutes, lang)} total`,
      `Suggested owner: ${idea.agent}`,
      "",
      "Typical steps (gathered from previous repeats):",
      ...(idea.typicalSteps.length > 0
        ? idea.typicalSteps.map((s, i) => `  ${i + 1}. ${s}`)
        : ["  (no steps recorded — this task was done without a checklist)"]),
      "",
      "Instances:",
      ...idea.instances.map((inst, i) => {
        const parts = [
          inst.deadline ? `deadline ${inst.deadline}` : "no deadline",
          `status: ${STATUS_LABELS.en[inst.status]}`,
          `priority: ${PRIORITY_LABELS.en[inst.priority]}`,
          `time estimate: ${formatMinutes(inst.estimatedMinutes, lang)}`,
        ];
        return `  ${i + 1}. ${parts.join(" · ")}`;
      }),
      "",
      "Hand this brief to your AI agent or assistant (if you already have one set up) — there's enough context here to take this task on with the steps and dates above.",
    ];
    return lines.join("\n");
  }

  const lines = [
    `Категорія: ${categoryLabel}`,
    `Задача: ${idea.title}`,
    `Повторюється: ${idea.count} раз(и) · орієнтовно ${formatMinutes(idea.minutes, lang)} загалом`,
    `Рекомендований виконавець: ${idea.agent}`,
    "",
    "Типові кроки (зібрано з попередніх повторень):",
    ...(idea.typicalSteps.length > 0
      ? idea.typicalSteps.map((s, i) => `  ${i + 1}. ${s}`)
      : ["  (кроки не вказані — задача виконувалась без чекліста)"]),
    "",
    "Екземпляри:",
    ...idea.instances.map((inst, i) => {
      const parts = [
        inst.deadline ? `дедлайн ${inst.deadline}` : "без дедлайну",
        `статус: ${STATUS_LABELS.uk[inst.status]}`,
        `пріоритет: ${PRIORITY_LABELS.uk[inst.priority]}`,
        `оцінка часу: ${formatMinutes(inst.estimatedMinutes, lang)}`,
      ];
      return `  ${i + 1}. ${parts.join(" · ")}`;
    }),
    "",
    "Передай цей бриф своєму AI-агенту чи асистенту (якщо він у тебе вже налаштований) — тут достатньо контексту, щоб узяти цю задачу на себе за вказаними кроками й датами.",
  ];
  return lines.join("\n");
}

/** Clicking a category's root node opens this: an at-a-glance dashboard for
 * that category (status/priority breakdown, heuristic observations,
 * repeating-task automation ideas) plus a free-text box to ask POLE
 * something scoped just to this category's tasks. */
export function CategoryInsights({
  category,
  style,
  tasks,
  onClose,
}: {
  category: Category;
  style: { label: string; color: string };
  tasks: Task[];
  onClose: () => void;
}) {
  const { lang } = useLang();
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  // Copying a chunk of text sight-unseen felt too blind — clicking an idea
  // now previews the exact brief first, and only then offers to copy it.
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

  async function copyBrief(idea: AutomationIdea, index: number) {
    const text = buildHandoffBrief(style.label, idea, lang);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex((cur) => (cur === index ? null : cur)), 1800);
    } catch {
      // Clipboard API unavailable (e.g. insecure context) — button just
      // won't show the confirmation; nothing else depends on it.
    }
  }

  const total = tasks.length;
  const doneTasks = tasks.filter((t) => t.status === "done");
  const activeTasks = tasks.filter((t) => t.status !== "done");
  const statusSegments = STATUS_ORDER.map((s) => ({
    label: STATUS_LABELS[lang][s],
    value: tasks.filter((t) => t.status === s).length,
    color: STATUS_COLORS[s],
  }));
  const priorityCounts = { high: 0, medium: 0, low: 0 };
  activeTasks.forEach((t) => {
    priorityCounts[t.priority] += 1;
  });
  const maxPriority = Math.max(priorityCounts.high, priorityCounts.medium, priorityCounts.low, 1);
  const avgProgress =
    activeTasks.length > 0
      ? Math.round(
          (activeTasks.reduce((sum, t) => {
            const p = t.stages.length > 0 ? t.stages.filter((s) => s.done).length / t.stages.length : 0;
            return sum + p;
          }, 0) /
            activeTasks.length) *
            100
        )
      : 0;
  const totalMinutes = activeTasks.reduce((s, t) => s + t.estimatedMinutes, 0);
  const insights = generateInsights(tasks, lang);
  const automationIdeas = generateAutomationIdeas(tasks, lang);

  async function ask() {
    const trimmed = question.trim();
    if (!trimmed) return;
    setAsking(true);
    setAskError(null);
    try {
      const res = await fetch("/api/category-consult", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          category,
          question: trimmed,
          lang,
          tasks: tasks.map((t) => ({
            title: t.title,
            status: t.status,
            priority: t.priority,
            deadline: t.deadline,
            estimatedMinutes: t.estimatedMinutes,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || (lang === "en" ? "Couldn't get an answer" : "Не вдалося отримати відповідь"));
      setAnswer(data.answer);
    } catch (err) {
      setAskError((err as Error).message);
    } finally {
      setAsking(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 px-4 py-8 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-[24px] bg-paper p-6 shadow-2xl md:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-6 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-3.5 w-3.5 rounded" style={{ background: style.color }} />
            <div className="text-xl font-extrabold text-ink">
              {style.label} {lang === "en" ? "— statistics" : "— статистика"}
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-ink/40 transition hover:bg-black/5 hover:text-ink/70"
            aria-label={lang === "en" ? "Close" : "Закрити"}
          >
            ✕
          </button>
        </div>

        <div className="mb-7 flex flex-wrap items-center gap-6">
          <DonutChart segments={statusSegments} />
          <div className="flex flex-col gap-1.5">
            {statusSegments.map((s) => (
              <div key={s.label} className="flex items-center gap-2 text-xs text-ink/70">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
                {s.label}: <span className="font-semibold text-ink">{s.value}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-1 text-xs text-ink/50">
            <div>
              {lang === "en" ? "Total" : "Усього"}: <span className="font-semibold text-ink">{total}</span>
            </div>
            <div>
              {lang === "en" ? "Done" : "Виконано"}: <span className="font-semibold text-ink">{doneTasks.length}</span>
            </div>
            <div>
              {lang === "en" ? "Active hours" : "Активних годин"}:{" "}
              <span className="font-semibold text-ink">{formatMinutes(totalMinutes, lang)}</span>
            </div>
            <div>
              {lang === "en" ? "Average progress" : "Середній прогрес"}:{" "}
              <span className="font-semibold text-ink">{avgProgress}%</span>
            </div>
          </div>
        </div>

        <div className="mb-7">
          <div className="mb-2 text-[13px] font-bold uppercase tracking-wide text-ink/40">
            {lang === "en" ? "Priorities (active)" : "Пріоритети (активні)"}
          </div>
          <div className="flex flex-col gap-2">
            <BarRow label={PRIORITY_LABELS[lang].high} value={priorityCounts.high} max={maxPriority} color={PRIORITY_COLORS.high} />
            <BarRow label={PRIORITY_LABELS[lang].medium} value={priorityCounts.medium} max={maxPriority} color={PRIORITY_COLORS.medium} />
            <BarRow label={PRIORITY_LABELS[lang].low} value={priorityCounts.low} max={maxPriority} color={PRIORITY_COLORS.low} />
          </div>
        </div>

        <div className="mb-7 rounded-[16px] bg-ink p-5 text-white">
          <div className="mb-2.5 text-xs font-bold uppercase tracking-wide text-white/50">
            {lang === "en" ? "AI observations" : "AI спостереження"}
          </div>
          <div className="flex flex-col gap-1.5 text-sm text-white/85">
            {insights.map((line, i) => (
              <div key={i}>• {line}</div>
            ))}
          </div>
        </div>

        <div className="mb-7">
          <div className="mb-1 text-[13px] font-bold uppercase tracking-wide text-ink/40">
            {lang === "en" ? "Automation ideas" : "Ідеї для автоматизації"}
          </div>
          <p className="mb-2.5 text-xs text-ink/40">
            {lang === "en"
              ? "Not everything belongs here — just the 2-3 strongest candidates: tasks that genuinely repeat and have an obvious owner."
              : "Не все варто передавати автоматизації — тут лише 2-3 найсильніші кандидати: задачі, що реально повторюються і мають очевидного виконавця."}
          </p>
          {automationIdeas.length === 0 ? (
            <p className="text-sm text-ink/45">
              {lang === "en"
                ? "No tasks that clearly repeat and are worth automating yet."
                : "Поки немає задач, що явно повторюються і піддаються автоматизації."}
            </p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {automationIdeas.map((idea, i) => {
                const isExpanded = expandedIndex === i;
                return (
                  <div key={i} className="rounded-xl border border-ink/[0.07] bg-white px-4 py-3">
                    <div className="text-sm font-semibold text-ink">
                      «{idea.title}» — {lang === "en" ? `repeats ${idea.count}×` : `повторюється ${idea.count}×`}
                    </div>
                    <div className="mt-0.5 text-xs text-ink/50">
                      {lang === "en"
                        ? `~${formatMinutes(idea.minutes, lang)} total · could delegate to: ${idea.agent}`
                        : `~${formatMinutes(idea.minutes, lang)} загалом · можна доручити: ${idea.agent}`}
                    </div>
                    <div className="mt-2 flex gap-2">
                      <button
                        onClick={() => setExpandedIndex(isExpanded ? null : i)}
                        className="rounded-full border border-ink/15 px-3 py-1 text-[11px] font-semibold text-ink/60 transition hover:bg-black/5"
                      >
                        {isExpanded
                          ? lang === "en"
                            ? "Hide brief"
                            : "Сховати бриф"
                          : lang === "en"
                            ? "View brief"
                            : "Переглянути бриф"}
                      </button>
                      {isExpanded && (
                        <button
                          onClick={() => copyBrief(idea, i)}
                          className="rounded-full px-3 py-1 text-[11px] font-semibold text-white transition"
                          style={{ background: style.color }}
                        >
                          {copiedIndex === i ? (lang === "en" ? "✓ Copied" : "✓ Скопійовано") : lang === "en" ? "Copy" : "Скопіювати"}
                        </button>
                      )}
                    </div>
                    {isExpanded && (
                      <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-ink/[0.04] p-3 font-mono text-[11px] leading-relaxed text-ink/75">
                        {buildHandoffBrief(style.label, idea, lang)}
                      </pre>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div>
          <div className="mb-2.5 text-[13px] font-bold uppercase tracking-wide text-ink/40">
            {lang === "en" ? "Consult about this category" : "Порадитись по категорії"}
          </div>
          <div className="flex gap-2">
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") ask();
              }}
              placeholder={lang === "en" ? `Ask something about "${style.label}"…` : `Запитай щось про «${style.label}»…`}
              className="flex-1 rounded-lg border border-ink/10 bg-white px-3 py-2 text-sm text-ink outline-none ring-1 ring-accent/40"
            />
            <button
              onClick={ask}
              disabled={asking || !question.trim()}
              className="shrink-0 rounded-lg px-4 py-2 text-sm font-semibold text-white transition disabled:opacity-50"
              style={{ background: style.color }}
            >
              {asking ? "…" : lang === "en" ? "Ask" : "Запитати"}
            </button>
          </div>
          {askError && <p className="mt-2 text-xs text-red-500">{askError}</p>}
          {answer && (
            <div className="mt-3 rounded-xl border border-ink/[0.07] bg-white px-4 py-3 text-sm text-ink/80">{answer}</div>
          )}
        </div>
      </div>
    </div>
  );
}
