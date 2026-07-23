import { NextRequest, NextResponse } from "next/server";
import { Task, TaskStatus } from "../../../lib/types";

export const runtime = "nodejs";

const MODEL = "claude-haiku-4-5-20251001";

type Lang = "uk" | "en";

interface ReplanRequestBody {
  tasks?: Task[]; // today's current tasks (status "today" or "later")
  instruction?: string; // the voice/text "what changed" sentence
  capacityMinutes?: number;
  lang?: string;
}

function languageInstruction(lang: Lang): string {
  return `LANGUAGE RULE: Detect the language of the user's instruction quoted below. If it is Ukrainian, write "reason" and every "diff" entry in Ukrainian. If it is English, write them in English. If the instruction is too short/ambiguous to tell, default to ${
    lang === "en" ? "English" : "Ukrainian"
  }. Never mix languages within one field.\n\n`;
}

function buildSystemPrompt(todayIso: string, capacityMinutes: number, lang: Lang): string {
  return `${languageInstruction(lang)}Ти — "Replan Out Loud", частина AI day-planner POLE. Юзер щойно сказав однією фразою, що змінилось у його дні (наприклад: "зустріч затягнулась, лишились тільки 2 години, залиш критичне"). Твоя робота — перебудувати сьогоднішній план під нову реальність.

Сьогодні: ${todayIso}. Базовий бюджет дня: ${capacityMinutes} хвилин.

ЖОРСТКІ ПРАВИЛА (без винятків):
1. Не плануй більше задач, ніж реально поміщається у доступний час, який випливає з фрази юзера.
2. Завжди лишай 10-15% часу як буфер — не заповнюй день впритул.
3. Задачі з дедлайном сьогодні НЕ переноси на "later" без пояснення чому саме довелось це зробити (наприклад, справді немає часу навіть на критичне).
4. Ніколи не видаляй задачу мовчки — кожна задача або лишається "today" (з новим scheduledTime), або йде в "later" (з reason), або юзер сам казав її прибрати.
5. Явно поясни у "diff", що саме змінилося і чому — це має бути зрозуміло людині за 2 секунди читання.
6. Якщо фраза юзера нечітка, обірвана чи не несе конкретного розпорядження (наприклад це випадковий тестовий запис або незавершене речення) — НЕ вигадуй зміни. Поверни всі задачі з їхніми поточними status/scheduledTime без змін, а в "diff" одним рядком напиши "Не зрозумів запит — план лишився без змін, спробуй сформулювати конкретніше". Це теж ВАЛІДНА відповідь і має прийти у тому самому форматі JSON.

Ти ЗАВЖДИ повертаєш валідний JSON у форматі нижче — навіть якщо нічого не змінюєш. Ніколи не відповідай простим текстом, поясненням чи питанням замість JSON.

Формат відповіді — ВИКЛЮЧНО валідний JSON, без markdown і тексту навколо:
{"tasks":[{"id":"<той самий id що прийшов у вхідних даних>","status":"today"|"later","scheduledTime":"HH:MM"|null,"reason":"коротке пояснення чому саме тут"}],"diff":["Спортзал перенесено на завтра","Звіт поставлено після дзвінка","Додано 25 хв буфера"]}

Обов'язково поверни рядок для КОЖНОГО id, що прийшов у вхідних задачах — навіть якщо для нього нічого не змінилося (тоді просто повтори його поточний status/scheduledTime і постав reason null або коротке "без змін"). "diff" — це список із 2-5 коротких рядків українською, тільки про реальні зміни.`;
}

function buildUserMessage(tasks: Task[], instruction: string): string {
  const compact = tasks.map((t) => ({
    id: t.id,
    title: t.title,
    priority: t.priority,
    energy: t.energy,
    estimatedMinutes: t.estimatedMinutes,
    deadline: t.deadline,
    status: t.status,
    scheduledTime: t.scheduledTime,
  }));
  return `Поточний план на сьогодні (JSON):\n${JSON.stringify(compact)}\n\nЩо сказав юзер: "${instruction}"`;
}

function clampStatus(value: unknown): TaskStatus | null {
  if (value === "today" || value === "later") return value;
  return null;
}

function clampReason(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  return value.trim().slice(0, 200);
}

function clampScheduledTime(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return /^\d{2}:\d{2}$/.test(value) ? value : null;
}

function clampDiff(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((d) => typeof d === "string" && d.trim())
    .map((d) => String(d).trim().slice(0, 200))
    .slice(0, 6);
}

function extractJsonObject(text: string): Record<string, unknown> {
  let cleaned = text.trim();
  cleaned = cleaned.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) {
    throw new Error("No JSON object found in model response");
  }
  const value = JSON.parse(cleaned.slice(start, end + 1));
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Parsed JSON is not an object");
  }
  return value as Record<string, unknown>;
}

export async function POST(req: NextRequest) {
  let body: ReplanRequestBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const lang: Lang = body.lang === "en" ? "en" : "uk";
  const tasks = Array.isArray(body.tasks) ? body.tasks : [];
  const instruction = (body.instruction || "").trim();
  const capacityMinutes = typeof body.capacityMinutes === "number" ? body.capacityMinutes : 8 * 60;

  if (tasks.length === 0) {
    return NextResponse.json(
      {
        error:
          lang === "en"
            ? "There are no tasks scheduled for today to replan."
            : "Немає задач на сьогодні для перепланування.",
      },
      { status: 400 }
    );
  }
  if (!instruction) {
    return NextResponse.json(
      { error: lang === "en" ? "Say what changed." : "Скажи, що саме змінилось." },
      { status: 400 }
    );
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          lang === "en"
            ? "ANTHROPIC_API_KEY is not configured on the server. Add it to your environment variables."
            : "ANTHROPIC_API_KEY не налаштований на сервері. Додай його у змінні середовища.",
      },
      { status: 500 }
    );
  }

  const todayIso = new Date().toISOString().slice(0, 10);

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
        max_tokens: 4096,
        temperature: 0,
        system: buildSystemPrompt(todayIso, capacityMinutes, lang),
        messages: [{ role: "user", content: buildUserMessage(tasks, instruction) }],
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
    const rawText: string = textBlock?.text ?? "";

    let parsed: Record<string, unknown>;
    try {
      parsed = extractJsonObject(rawText);
    } catch {
      // Graceful degrade instead of a hard error: an unclear/garbled
      // instruction (e.g. a stray voice-recognition test) shouldn't dead-end
      // the feature. Keep today's plan exactly as it was and say so.
      return NextResponse.json({
        tasks,
        diff: [
          lang === "en"
            ? "Couldn't parse that instruction — plan stayed unchanged. Try phrasing it more specifically."
            : "Не вдалося розібрати команду — план лишився без змін. Спробуй сформулювати конкретніше.",
        ],
      });
    }

    const rawUpdates = Array.isArray(parsed.tasks) ? parsed.tasks : [];
    const updatesById = new Map<string, { status: TaskStatus | null; scheduledTime: string | null; reason: string | null }>();
    for (const item of rawUpdates) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      if (typeof rec.id !== "string") continue;
      updatesById.set(rec.id, {
        status: clampStatus(rec.status),
        scheduledTime: clampScheduledTime(rec.scheduledTime),
        reason: clampReason(rec.reason),
      });
    }

    // Merge updates back onto the full original tasks — never drop a task
    // just because the model omitted it from its response.
    const mergedTasks: Task[] = tasks.map((t) => {
      const update = updatesById.get(t.id);
      if (!update) return t;
      return {
        ...t,
        status: update.status ?? t.status,
        scheduledTime: update.scheduledTime,
        reason: update.reason,
      };
    });

    const diff = clampDiff(parsed.diff);

    return NextResponse.json({ tasks: mergedTasks, diff });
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
