import { NextRequest, NextResponse } from "next/server";
import { Category, ClarifyingQuestion, Energy, ParsedTaskInput, Priority, QuestionType } from "../../../lib/types";

export const runtime = "nodejs";

const MODEL = "claude-haiku-4-5-20251001";

type Lang = "uk" | "en";

interface Clarification {
  question: string;
  answer: string;
}

// Prepended to every system prompt so the model writes free-text fields
// (titles, stages, questions) in whichever language the user actually
// typed/spoke, not necessarily the UI language — the UI toggle is only a
// fallback for genuinely ambiguous input (e.g. a bare date or emoji).
function languageInstruction(lang: Lang): string {
  return `LANGUAGE RULE: Detect the language of the user's raw input text below. If it is Ukrainian, write every free-text output field (task titles, "stages" steps, "questions") in Ukrainian. If it is English, write them in English. If the input is too short or ambiguous to tell (e.g. just a date, a number, a single emoji), default to ${
    lang === "en" ? "English" : "Ukrainian"
  }. Never mix languages within one field. This rule never changes the fixed values elsewhere in this prompt: "category" is always exactly "робота", "здоровʼя", or "особисте", and "priority"/"energy" are always their fixed English codes ("high"/"medium"/"low", "deep"/"light") — only the human-readable free text changes language.\n\n`;
}

function buildSystemPrompt(isFollowUp: boolean, lang: Lang): string {
  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);
  const weekday = today.toLocaleDateString("uk-UA", { weekday: "long" });

  const decisionRule = isFollowUp
    ? `Юзер щойно відповів на твої уточнюючі питання (дивись у повідомленні нижче). Тепер ти ОБОВ'ЯЗКОВО повертаєш тільки {"type":"tasks",...} — більше НЕ став питань, навіть якщо щось лишилось не до кінця ясно. Роби найкраще припущення на основі того, що маєш.`
    : `Спочатку оціни, чи вистачає контексту хоча б для ОДНІЄЇ задачі з дампу. Став уточнюючі питання ({"type":"questions",...}), якщо є реальна невизначеність у чомусь важливому для планування, наприклад:
- дедлайн не згаданий і не очевидний з контексту, а задача звучить терміново чи важливо;
- незрозуміло, наскільки це пріоритетно відносно інших задач у дампі;
- обсяг/суть задачі описані настільки загально, що неможливо адекватно оцінити час чи розбити на етапи (наприклад "розібратись з проєктом", "зробити ремонт");
- у дампі є суперечність (дві задачі претендують на "найтерміновіше").
Не бійся ставити питання — краще один раз уточнити, ніж видати задачу з вигаданим дедлайном чи пріоритетом. Питай тільки про те, що дійсно потрібно для якісного плану, не про дрібниці. Максимум 3 короткі, конкретні питання за раз.

Кожне питання має поле "type", щоб інтерфейс показав правильний спосіб відповісти:
- "yesno" — коли відповідь по суті так/ні (наприклад "чи це можна відкласти на завтра?").
- "date" — коли питання саме про дату/дедлайн (наприклад "коли саме дедлайн?").
- "text" — для всього іншого, короткою вільною відповіддю (наприклад "скільки приблизно часу це займе?").

Баланс типів дуже важливий: юзер відповідає на ходу, тапом чи свайпом, тому ~80% питань мають бути "yesno" (чи "date"), і не більше ~10-20% — "text". Уникай "text", якщо питання можна переформулювати як "yesno".

Якщо не вистачає деталей саме про ОБСЯГ чи ЕТАПИ розмитої задачі (той випадок, де раніше просилось написати вільний текст) — не став відкрите питання. Замість цього сам придумай чорновий розбір (2-4 короткі кроки) і постав "yesno": "Для «Х» пропоную кроки: [крок1] → [крок2] → [крок3]. Підходить такий план?". Якщо юзер відповість "Так" — використай саме ці кроки як "stages" готової задачі. Якщо "Ні" чи пропустив — все одно постав задачу з якимось розумним чорновим планом (не блокуй), просто познач це в назві задачі нейтрально.`;

  return `${languageInstruction(lang)}Ти — асистент, який перетворює хаотичний потік думок людини (голосом або текстом) на список чітких задач.

Сьогодні: ${todayIso} (${weekday}).

${decisionRule}

Якщо повертаєш задачі, для кожної визнач:
- "title": коротка, чітка назва задачі українською (без зайвих слів, дієслово + суть).
- "priority": "high" | "medium" | "low" — оціни за терміновістю та важливістю з контексту.
- "category": "робота" | "здоровʼя" | "особисте" — яка сфера життя стосується цієї задачі.
- "estimatedMinutes": реалістична оцінка часу в хвилинах (число, кратне 5, зазвичай 15-240).
- "energy": "deep" | "light" — "deep" для задач, що потребують концентрації/творчого мислення (написати звіт, підготувати презентацію), "light" для простих/механічних (подзвонити, купити, забрати).
- "deadline": дата у форматі YYYY-MM-DD, якщо в тексті згадано конкретний чи відносний дедлайн (сьогодні, завтра, у пʼятницю тощо) — розрахуй відносно сьогоднішньої дати. Якщо дедлайну немає — null.
- "stages": масив із 2-5 коротких етапів (рядки українською) від початку до завершення задачі. Для дуже простих/швидких задач достатньо 1-2 етапів.

Інші правила:
- Розбий вхідний текст на окремі, атомарні задачі. Одна дія = одна задача.
- Ігноруй порожні або беззмістовні фрагменти. Якщо в одному реченні кілька дій — розбий на кілька задач.
- Відповідай ВИКЛЮЧНО валідним JSON-обʼєктом, без жодного тексту до чи після, без markdown-огорожі.

Формат відповіді (задачі):
{"type":"tasks","tasks":[{"title":"Підготувати звіт для клієнта","priority":"high","category":"робота","energy":"deep","estimatedMinutes":60,"deadline":"${todayIso}","stages":["Зібрати дані","Написати чернетку","Перевірити цифри","Надіслати клієнту"]}]}

Формат відповіді (уточнюючі питання, лише якщо справді потрібно і лише в першому виклику):
{"type":"questions","questions":[{"question":"Це можна перенести на завтра?","type":"yesno"},{"question":"Коли саме дедлайн?","type":"date"},{"question":"Що саме входить у цю справу?","type":"text"}]}`;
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

function clampEnergy(value: unknown): Energy {
  if (value === "deep" || value === "light") return value;
  return "light";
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

function clampQuestionType(value: unknown): QuestionType {
  if (value === "yesno" || value === "date" || value === "text") return value;
  return "text";
}

function clampQuestions(value: unknown): ClarifyingQuestion[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (q): q is Record<string, unknown> =>
        !!q && typeof q === "object" && typeof (q as any).question === "string" && (q as any).question.trim()
    )
    .map((q) => ({
      question: String(q.question).trim().slice(0, 200),
      type: clampQuestionType(q.type),
    }))
    .slice(0, 3);
}

// When the model's response can't be used (truncated/garbled JSON, unknown
// shape, or nothing extractable), showing a raw technical error is jarring
// mid brain-dump. Show something calming/funny instead and nudge the user
// to just try again, shorter/slower — nothing was lost, they can re-record.
const FRIENDLY_RETRY_MESSAGES: Record<Lang, string[]> = {
  uk: [
    "Мати амбіції — це добре... але твій план сьогодні занадто накручений. Спробуй ще раз, трохи повільніше.",
    "Ого, скільки всього одразу. POLE трохи загубився в цьому потоці свідомості — спробуй розказати простіше.",
    "Видихни. Спробуй ще раз, розбивши думку на менші шматки.",
    "Забагато на один подих. Скажи ще раз — по одній думці за раз.",
    "POLE завис від захвату твоїми планами. Спробуй ще раз, трохи коротше.",
    "Щось пішло не так на боці POLE, а не через тебе. Спробуй ще раз.",
  ],
  en: [
    "Ambition is great... but today's plan is too tangled up. Try again, a bit slower.",
    "Whoa, that's a lot at once. POLE got a little lost in the stream of consciousness — try breaking it down.",
    "Take a breath. Try again, splitting the thought into smaller pieces.",
    "Too much in one breath. Say it again — one thought at a time.",
    "POLE froze up from all your plans. Try again, a bit shorter.",
    "Something went wrong on POLE's end, not yours. Try again.",
  ],
};

function pickFriendlyRetry(lang: Lang): string {
  const list = FRIENDLY_RETRY_MESSAGES[lang];
  return list[Math.floor(Math.random() * list.length)];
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
  let body: { text?: string; clarifications?: Clarification[]; lang?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const lang: Lang = body.lang === "en" ? "en" : "uk";
  const text = (body.text || "").trim();
  if (!text) {
    return NextResponse.json({ error: lang === "en" ? "Empty text" : "Порожній текст" }, { status: 400 });
  }
  const clarifications = Array.isArray(body.clarifications) ? body.clarifications : undefined;
  const isFollowUp = !!clarifications && clarifications.length > 0;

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
        // Bumped from 2048: a heavy brain-dump (15+ tasks, each with up to
        // 5 stages) can produce a JSON response that gets truncated at
        // 2048 tokens, which then fails to parse. 4096 gives real headroom.
        max_tokens: 4096,
        temperature: 0,
        system: buildSystemPrompt(isFollowUp, lang),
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
      return NextResponse.json(
        { error: pickFriendlyRetry(lang), raw: rawText.slice(0, 500) },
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
      return NextResponse.json({ error: pickFriendlyRetry(lang) }, { status: 502 });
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
          energy: clampEnergy(rec.energy),
          estimatedMinutes: clampMinutes(rec.estimatedMinutes),
          deadline: clampDeadline(rec.deadline),
          stages: clampStages(rec.stages),
        };
      });

    if (tasks.length === 0) {
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "Couldn't extract any task from that text. Try describing what needs to be done more specifically."
              : "Не вдалося виділити жодної задачі з тексту. Спробуй розказати конкретніше, що треба зробити.",
        },
        { status: 422 }
      );
    }

    return NextResponse.json({ tasks });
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
