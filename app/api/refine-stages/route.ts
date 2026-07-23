import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const MODEL = "claude-haiku-4-5-20251001";

type Lang = "uk" | "en";

function languageInstruction(lang: Lang): string {
  return `LANGUAGE RULE: Detect the language of the task title and existing steps quoted below. If they are Ukrainian, write "stages" and "question" in Ukrainian. If they are English, write them in English. If ambiguous, default to ${
    lang === "en" ? "English" : "Ukrainian"
  }. Never mix languages within one field.\n\n`;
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

function clampStages(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((s) => typeof s === "string" && s.trim())
    .map((s) => String(s).trim().slice(0, 100))
    .slice(0, 8);
}

// AI can't always tell when a plan is genuinely complete — better to ask
// than to silently guess. This is the fallback question if the model
// doesn't give us one.
const DEFAULT_QUESTION: Record<Lang, string> = {
  uk: "Це покриває все, що потрібно, чи щось ще бракує?",
  en: "Does this cover everything, or is something still missing?",
};

export async function POST(req: NextRequest) {
  let body: { title?: string; stages?: string[]; lang?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const lang: Lang = body.lang === "en" ? "en" : "uk";
  const title = (body.title || "").trim();
  if (!title) {
    return NextResponse.json(
      { error: lang === "en" ? "Empty task title" : "Порожня назва задачі" },
      { status: 400 }
    );
  }
  const existingStages = Array.isArray(body.stages)
    ? body.stages.filter((s): s is string => typeof s === "string" && s.trim().length > 0)
    : [];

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

  const system = `${languageInstruction(lang)}Ти — асистент, який допомагає довести план виконання задачі до пуття.

Задача: "${title}"
Поточні кроки плану: ${
    existingStages.length > 0 ? existingStages.map((s, i) => `${i + 1}. ${s}`).join("\n") : "(кроків ще немає)"
  }

Проаналізуй, чи цей план справді доводить задачу до завершення від початку до кінця. Якщо чогось бракує (наприклад, немає фінального кроку "здати"/"надіслати"/"перевірити"/"забронювати") — додай ці кроки в правильному місці послідовності. НЕ викидай кроки, які вже є і доречні; онови формулювання лише якщо це справді потрібно для ясності. Результат — 2-6 коротких кроків українською.

Додай також коротке уточнююче питання (макс. 12 слів) — чи цей оновлений план дійсно покриває все, що потрібно, чи користувачу варто самому щось дописати.

Відповідай ВИКЛЮЧНО валідним JSON-обʼєктом, без жодного тексту до чи після, без markdown-огорожі:
{"stages":["крок 1","крок 2","крок 3"],"question":"Це покриває все, чи щось додати?"}`;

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
        max_tokens: 600,
        temperature: 0,
        system,
        messages: [{ role: "user", content: "Онови план." }],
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
        {
          error:
            lang === "en"
              ? "POLE got a little tangled up in the steps. Try again."
              : "POLE трохи заплутався в кроках. Спробуй ще раз.",
        },
        { status: 502 }
      );
    }

    const stages = clampStages(parsed.stages);
    const question =
      typeof parsed.question === "string" && parsed.question.trim()
        ? parsed.question.trim().slice(0, 200)
        : DEFAULT_QUESTION[lang];

    if (stages.length === 0) {
      return NextResponse.json(
        { error: lang === "en" ? "Couldn't extend the plan." : "Не вдалося доповнити план." },
        { status: 422 }
      );
    }

    return NextResponse.json({ stages, question });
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
