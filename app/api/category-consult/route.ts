import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const MODEL = "claude-haiku-4-5-20251001";

type Lang = "uk" | "en";

interface TaskSummary {
  title: string;
  status: string;
  priority: string;
  deadline: string | null;
  estimatedMinutes: number;
}

function clampTasks(value: unknown): TaskSummary[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((t): t is TaskSummary => t && typeof t === "object" && typeof (t as TaskSummary).title === "string")
    .slice(0, 60)
    .map((t) => ({
      title: String(t.title).slice(0, 200),
      status: String(t.status || ""),
      priority: String(t.priority || ""),
      deadline: typeof t.deadline === "string" ? t.deadline : null,
      estimatedMinutes: Number(t.estimatedMinutes) || 0,
    }));
}

// Feed the model natural phrasing, not raw field values — it tends to echo
// back whatever shape it's given, and "[today/high]" is not something a
// person would ever say out loud. Keyed by UI lang since these describe the
// task list context, not the user's question itself.
const STATUS_LABELS: Record<Lang, Record<string, string>> = {
  uk: {
    inbox: "ще не розплановано",
    today: "заплановано на сьогодні",
    later: "відкладено на пізніше",
    done: "вже виконано",
  },
  en: {
    inbox: "not yet planned",
    today: "scheduled for today",
    later: "deferred to later",
    done: "already done",
  },
};
const PRIORITY_LABELS: Record<Lang, Record<string, string>> = {
  uk: { high: "високий пріоритет", medium: "середній пріоритет", low: "низький пріоритет" },
  en: { high: "high priority", medium: "medium priority", low: "low priority" },
};

function languageInstruction(lang: Lang): string {
  return `LANGUAGE RULE: Detect the language of the user's question quoted below. If it is Ukrainian, answer entirely in Ukrainian. If it is English, answer entirely in English. If the question is too short/ambiguous to tell, default to ${
    lang === "en" ? "English" : "Ukrainian"
  }. Never mix languages in the answer.\n\n`;
}

// Defense-in-depth: the answer renders as plain text in the UI (no
// markdown parser), so strip any emphasis/heading/list syntax the model
// adds anyway despite being told not to — better than showing literal
// "**" characters to the user.
function stripMarkdown(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/(?<!\w)\*(\S(?:.*?\S)?)\*(?!\w)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/^[-*]\s+/gm, "")
    .trim();
}

// Scoped "consult" for a single category tree in Groups — separate from
// Replan Out Loud (which edits the plan) and refine-stages (which edits one
// task's steps). This one just answers a question grounded in that
// category's current tasks, nothing gets written back.
export async function POST(req: NextRequest) {
  let body: { category?: string; question?: string; tasks?: unknown; lang?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const lang: Lang = body.lang === "en" ? "en" : "uk";
  const category = (body.category || "").trim();
  const question = (body.question || "").trim();
  if (!category || !question) {
    return NextResponse.json(
      { error: lang === "en" ? "Empty question" : "Порожнє питання" },
      { status: 400 }
    );
  }
  const tasks = clampTasks(body.tasks);

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          lang === "en"
            ? "ANTHROPIC_API_KEY is not configured on the server."
            : "ANTHROPIC_API_KEY не налаштований на сервері.",
      },
      { status: 500 }
    );
  }

  const taskLines = tasks
    .map((t, i) => {
      const statusLabel = STATUS_LABELS[lang][t.status] ?? t.status;
      const priorityLabel = PRIORITY_LABELS[lang][t.priority] ?? t.priority;
      const deadlinePart = t.deadline
        ? lang === "en"
          ? `due ${t.deadline}`
          : `дедлайн ${t.deadline}`
        : lang === "en"
          ? "no deadline"
          : "без дедлайну";
      const minutesPart = lang === "en" ? `${t.estimatedMinutes}m` : `${t.estimatedMinutes} хв`;
      return `${i + 1}. «${t.title}» — ${statusLabel}, ${priorityLabel}, ${deadlinePart}, ${minutesPart}`;
    })
    .join("\n");

  const system = `${languageInstruction(lang)}Ти — POLE, дружній AI-асистент з планування дня. Користувач дивиться на категорію задач "${category}" і хоче порадитись саме по ній.

Задачі в цій категорії:
${taskLines || (lang === "en" ? "(no tasks)" : "(задач немає)")}

Дай коротку, конкретну відповідь (максимум 4-5 речень) мовою, визначеною за правилом LANGUAGE RULE вище. Пиши звичайними реченнями розмовною мовою — жодного markdown: без **, без *, без # заголовків, без списків із тире чи цифр, без технічних дужок на кшталт [today/high]. Називай статус і пріоритет задач так, як сказала б людина, а не кодами. Спирайся на реальні задачі вище, де це доречно, і не вигадуй ні задач, яких немає в списку, ні деталей (виконавців, категорій), яких там немає — якщо чогось не вистачає, чесно скажи, що цього немає в даних.`;

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 400,
        temperature: 0.4,
        system,
        messages: [{ role: "user", content: question.slice(0, 500) }],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? `Claude API error (${response.status}): ${errText.slice(0, 300)}`
              : `Claude API помилка (${response.status}): ${errText.slice(0, 300)}`,
        },
        { status: 502 }
      );
    }

    const data = await response.json();
    const textBlock = data?.content?.find((c: { type: string }) => c.type === "text");
    const answer: string = stripMarkdown(textBlock?.text ?? "");

    if (!answer) {
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "POLE couldn't put together an answer. Try again."
              : "POLE не зміг сформулювати відповідь. Спробуй ще раз.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ answer: answer.slice(0, 1200) });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          lang === "en"
            ? `Error connecting to Claude API: ${(err as Error).message}`
            : `Помилка звʼязку з Claude API: ${(err as Error).message}`,
      },
      { status: 500 }
    );
  }
}
