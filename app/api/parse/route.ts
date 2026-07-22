import { NextRequest, NextResponse } from "next/server";
import { Category, ParsedTaskInput, Priority } from "../../../lib/types";

export const runtime = "nodejs";

const MODEL = "claude-haiku-4-5-20251001";

interface Clarification {
  question: string;
  answer: string;
}

function buildSystemPrompt(isFollowUp: boolean): string {
  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);
  const weekday = today.toLocaleDateString("uk-UA", { weekday: "long" });

  const decisionRule = isFollowUp
    ? `Юзер щойно відповів на твої уточнюючі питання (дивись у повідомленні нижче). Тепер ти ОБОВ'ЯЗКОВО повертаєш тільки {"type":"tasks",...} — більше НЕ став питань, навіть якщо щось лишилось не до кінця ясно. Роби найкраще припущення на основі того, що маєш.`
    : `Спочатку оціни, чи вистачає контексту. Став уточнюючі питання ({"type":"questions",...}) ТІЛЬКИ якщо без відповіді ти будеш просто вгадувати щось важливе (наприклад, зовсім незрозумілий обсяг задачі чи суперечлива терміновість). Це має бути рідкісний випадок — у більшості випадків одразу розбирай текст на задачі ({"type":"tasks",...}), не зловживай питаннями. Максимум 3 короткі питання за раз.`;

  return `Ти — асистент, який перетворює хаотичний потік думок людини (голосом або текстом) на список чітких задач.

Сьогодні: ${todayIso} (${weekday}).

${decisionRule}

Якщо повертаєш задачі, для кожної визнач:
- "title": коротка, чітка назва задачі українською (без зайвих слів, дієслово + суть).
- "priority": "high" | "medium" | "low" — оціни за терміновістю та важливістю з контексту.
- "category": "робота" | "здоровʼя" | "особисте" — яка сфера життя стосується цієї задачі.
- "estimatedMinutes": реалістична оцінка часу в хвилинах (число, кратне 5, зазвичай 15-240).
- "deadline": дата у форматі YYYY-MM-DD, якщо в тексті згадано конкретний чи відносний дедлайн (сьогодні, завтра, у пʼятницю тощо) — розрахуй відносно сьогоднішньої дати. Якщо дедлайну немає — null.
- "stages": масив із 2-5 коротких етапів (рядки українською) від початку до завершення задачі. Для дуже простих/швидких задач достатньо 1-2 етапів.

Інші правила:
- Розбий вхідний текст на окремі, атомарні задачі. Одна дія = одна задача.
- Ігноруй порожні або беззмістовні фрагменти. Якщо в одному реченні кілька дій — розбий на кілька задач.
- Відповідай ВИКЛЮЧНО валідним JSON-обʼєктом, без жодного тексту до чи після, без markdown-огорожі.

Формат відповіді (задачі):
{"type":"tasks","tasks":[{"title":"Підготувати звіт для клієнта","priority":"high","category":"робота","estimatedMinutes":60,"deadline":"${todayIso}","stages":["Зібрати дані","Написати чернетку","Перевірити цифри","Надіслати клієнту"]}]}

Формат відповіді (уточнюючі питання, лише якщо справді потрібно і лише в першому виклику):
{"type":"questions","questions":["Наскільки терміново потрібно закрити цю задачу?","Що саме входить у цю справу?"]}`;
}

function buildUserMessage(text: string, clarifications?: Clarification[]): string {
  if (!clarifications || clarifications.length === 0) return text;
  const qa = clarifications
    .filter((c) => c.question && c.answer)
    .map((c) => `Питання: ${c.question}\nВідповідь: ${c.answer}`)
    .join("\n\n");
  return `${text}\n\n--- Уточнення від користувача ---\n${qa}`;
}

function clampPriority(value: unknown): Priority {
  if (value === "high" || value === "medium" || value === "low") return value;
  return "medium";
}

function clampCategory(value: unknown): Category {
  if (value === "робота" || value === "здоровʼя" || value === "особисте") return value;
  return "особисте";
}

function clampMinutes(value: unknown): number {
  const n = typeof value === "number" ? value : parseInt(String(value), 10);
  if (!Number.isFinite(n) || n <= 0) return 30;
  return Math.min(Math.max(Math.round(n / 5) * 5, 5), 480);
}

function clampDeadline(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = value.match(/^\d{4}-\d{2}-\d{2}$/);
  if (!match) return null;
  const d = new Date(value + "T00:00:00");
  if (Number.isNaN(d.getTime())) return null;
  return value;
}

function clampStages(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((s) => typeof s === "string" && s.trim())
    .map((s) => String(s).trim().slice(0, 100))
    .slice(0, 6);
}

function clampQuestions(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((q) => typeof q === "string" && q.trim())
    .map((q) => String(q).trim().slice(0, 200))
    .slice(0, 3);
}

function extractJsonObject(text: string): Record<string, unknown> {
  let cleaned = text.trim();
  cleaned = cleaned.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) {
    throw new Error("No JSON object found in model response");
  }
  const jsonSlice = cleaned.slice(start, end + 1);
  const value = JSON.parse(jsonSlice);
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Parsed JSON is not an object");
  }
  return value as Record<string, unknown>;
}

export async function POST(req: NextRequest) {
  let body: { text?: string; clarifications?: Clarification[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const text = (body.text || "").trim();
  if (!text) {
    return NextResponse.json({ error: "Порожній текст" }, { status: 400 });
  }
  const clarifications = Array.isArray(body.clarifications) ? body.clarifications : undefined;
  const isFollowUp = !!clarifications && clarifications.length > 0;

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "ANTHROPIC_API_KEY не налаштований на сервері. Додай його у змінні середовища." },
      { status: 500 }
    );
  }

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
        max_tokens: 2048,
        temperature: 0,
        system: buildSystemPrompt(isFollowUp),
        messages: [
          {
            role: "user",
            content: buildUserMessage(text, clarifications),
          },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      return NextResponse.json(
        { error: `Claude API помилка (${response.status}): ${errText.slice(0, 300)}` },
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
      return NextResponse.json(
        { error: "Не вдалося розібрати відповідь моделі як JSON.", raw: rawText.slice(0, 500) },
        { status: 502 }
      );
    }

    // Prefer the explicit "type" discriminator, but fall back to whichever
    // key is actually present in case the model didn't include "type".
    const wantsQuestions =
      parsed.type === "questions" || (parsed.type === undefined && Array.isArray(parsed.questions));
    const wantsTasks =
      parsed.type === "tasks" || (parsed.type === undefined && Array.isArray(parsed.tasks));

    if (wantsQuestions && !isFollowUp) {
      const questions = clampQuestions(parsed.questions);
      if (questions.length > 0) {
        return NextResponse.json({ questions });
      }
      // Model said "questions" but gave us none usable — fall through and
      // try to treat it as a (possibly empty) task list instead below.
    }

    const rawTasks = Array.isArray(parsed.tasks) ? parsed.tasks : wantsTasks ? [] : undefined;
    if (rawTasks === undefined) {
      return NextResponse.json({ error: "Модель повернула невідомий формат відповіді." }, { status: 502 });
    }

    const tasks: ParsedTaskInput[] = rawTasks
      .filter(
        (item: unknown) =>
          item && typeof item === "object" && typeof (item as any).title === "string" && (item as any).title.trim()
      )
      .map((item: unknown) => {
        const rec = item as Record<string, unknown>;
        return {
          title: String(rec.title).trim().slice(0, 200),
          priority: clampPriority(rec.priority),
          category: clampCategory(rec.category),
          estimatedMinutes: clampMinutes(rec.estimatedMinutes),
          deadline: clampDeadline(rec.deadline),
          stages: clampStages(rec.stages),
        };
      });

    if (tasks.length === 0) {
      return NextResponse.json(
        { error: "Не вдалося виділити жодної задачі з тексту." },
        { status: 422 }
      );
    }

    return NextResponse.json({ tasks });
  } catch (err) {
    return NextResponse.json(
      { error: `Помилка звʼязку з Claude API: ${(err as Error).message}` },
      { status: 500 }
    );
  }
}
