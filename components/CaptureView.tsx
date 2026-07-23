"use client";

import { useEffect, useRef, useState } from "react";
import { ClarifyingQuestion, ParsedTaskInput } from "../lib/types";
import { PolLogo } from "./PolLogo";
import { SwipeYesNoCard } from "./SwipeYesNoCard";
import { Lang, localeFor, useLang } from "../lib/i18n";

const DATE_PRESETS: { uk: string; en: string; days: number }[] = [
  { uk: "Сьогодні", en: "Today", days: 0 },
  { uk: "Завтра", en: "Tomorrow", days: 1 },
  { uk: "Через 3 дні", en: "In 3 days", days: 3 },
  { uk: "Наступного тижня", en: "Next week", days: 7 },
];

function presetDateAnswer(label: string, days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${label} (${d.toISOString().slice(0, 10)})`;
}

const SKIP_ANSWER: Record<Lang, string> = {
  uk: "Пропущено — я спішу, уточнимо це потім на ходу. Зроби найкраще припущення.",
  en: "Skipped — I'm in a hurry, we'll sort it out later. Make your best guess.",
};

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  onresult: ((event: any) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: any) => void) | null;
};

export function CaptureView({
  onParsed,
}: {
  onParsed: (tasks: ParsedTaskInput[]) => void;
}) {
  const { lang } = useLang();
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastAdded, setLastAdded] = useState<number | null>(null);
  const [recording, setRecording] = useState(false);
  const [micSupported, setMicSupported] = useState(false);
  const [justResolved, setJustResolved] = useState(false);
  const [questions, setQuestions] = useState<ClarifyingQuestion[]>([]);
  const [answers, setAnswers] = useState<string[]>([]);
  const [qIndex, setQIndex] = useState(0);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    const w = window as any;
    const SpeechRecognitionCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) return;
    setMicSupported(true);
    const recognition: SpeechRecognitionLike = new SpeechRecognitionCtor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognitionRef.current = recognition;
  }, []);

  function toggleRecording() {
    const recognition = recognitionRef.current;
    if (!recognition) return;

    if (recording) {
      recognition.stop();
      setRecording(false);
      return;
    }

    // Recognizer language follows the current UI language — set right
    // before start() rather than only once, since `lang` can change while
    // the recognizer instance (held in a ref) persists across renders.
    recognition.lang = localeFor(lang);

    // Snapshot whatever was already typed BEFORE this recording session —
    // we rebuild the transcript from scratch on every event (see below),
    // so we must not fold it into React state and re-read it back via
    // `prev`, or every event would re-append everything already committed.
    const baseText = text.trim();

    recognition.onresult = (event: any) => {
      let finalText = "";
      let interim = "";
      for (let i = 0; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalText += transcript + " ";
        } else {
          interim += transcript;
        }
      }
      const combined = `${baseText ? baseText + " " : ""}${finalText}${interim}`.trim();
      setText(combined);
    };
    recognition.onerror = () => setRecording(false);
    recognition.onend = () => setRecording(false);
    recognition.start();
    setRecording(true);
  }

  function finishWithTasks(tasks: ParsedTaskInput[]) {
    onParsed(tasks);
    setLastAdded(tasks.length);
    setText("");
    setQuestions([]);
    setAnswers([]);
    setQIndex(0);
    setJustResolved(true);
    setTimeout(() => setJustResolved(false), 1000);
    setTimeout(() => setLastAdded(null), 3500);
  }

  function setAnswerAt(index: number, value: string) {
    setAnswers((prev) => prev.map((a, i) => (i === index ? value : a)));
  }

  function answerAndAdvance(value: string) {
    setAnswerAt(qIndex, value);
    if (qIndex < questions.length - 1) {
      setQIndex((i) => i + 1);
    }
  }

  function skipQuestion() {
    answerAndAdvance(SKIP_ANSWER[lang]);
  }

  async function handleSubmit() {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: trimmed, lang }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || (lang === "en" ? "Couldn't parse the text" : "Не вдалося розібрати текст"));
      }
      if (Array.isArray(data.questions) && data.questions.length > 0) {
        setQuestions(data.questions);
        setAnswers(new Array(data.questions.length).fill(""));
        setQIndex(0);
        return;
      }
      finishWithTasks(data.tasks || []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function handleAnswersSubmit() {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    setError(null);
    try {
      const clarifications = questions.map((q, i) => ({
        question: q.question,
        answer: (answers[i] || "").trim(),
      }));
      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: trimmed, clarifications, lang }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || (lang === "en" ? "Couldn't parse the text" : "Не вдалося розібрати текст"));
      }
      finishWithTasks(data.tasks || []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const orbClass = recording ? "recording-pulse" : justResolved ? "orb-resolved" : "orb-idle";

  return (
    <div className="mx-auto flex h-full w-full max-w-xl flex-col overflow-y-auto bg-bg px-5 pb-4 pt-8 text-white md:px-10 md:pt-16">
      <div className="flex items-center gap-2.5">
        <PolLogo size={36} />
        <div>
          <span className="text-lg font-black tracking-tight">
            POLE<span className="text-accent">.</span>
          </span>
          <span className="ml-2 text-xs font-medium uppercase tracking-widest text-white/40">
            {lang === "en" ? "Plan Out Loud Efficiently" : "Плануй уголос ефективно"}
          </span>
        </div>
      </div>

      <h1 className="mt-8 text-3xl font-bold leading-tight">
        {lang === "en" ? "What's on your mind?" : "Що в голові?"}
      </h1>
      <p className="mt-2 text-sm text-white/50">
        {lang === "en"
          ? "Talk or type everything at once — POLE will find the tasks, estimate the time, and build a realistic day."
          : "Говори або пиши все підряд — POLE знайде задачі, оцінить час і складе реальний день."}
      </p>

      <div className="mt-8 flex flex-col items-center">
        <button
          onClick={micSupported ? toggleRecording : undefined}
          disabled={!micSupported}
          aria-label={
            recording
              ? lang === "en"
                ? "Stop dictating"
                : "Зупинити диктування"
              : lang === "en"
                ? "Dictate by voice"
                : "Диктувати голосом"
          }
          className={`flex h-32 w-32 items-center justify-center rounded-full transition disabled:bg-card disabled:opacity-40 ${
            recording ? "bg-accent" : "bg-[#e3ff00]"
          } ${orbClass}`}
        >
          <svg
            viewBox="0 0 24 24"
            className={`h-10 w-10 ${recording ? "text-white" : "text-bg"}`}
            fill="none"
          >
            <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
            <path
              d="M5 11a7 7 0 0014 0M12 18v3m-3 0h6"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
            />
          </svg>
        </button>
        <p className="mt-3 text-xs text-white/40">
          {!micSupported
            ? lang === "en"
              ? "Voice isn't available in this browser — type below instead"
              : "Голос недоступний у цьому браузері — пиши текстом нижче"
            : recording
              ? lang === "en"
                ? "Listening… tap to stop"
                : "Слухаю… натисни, щоб зупинити"
              : lang === "en"
                ? "Tap and say what's on your mind"
                : "Натисни і скажи все, що в голові"}
        </p>
      </div>

      <div className="mt-6 flex-1">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={questions.length > 0}
          placeholder={
            lang === "en"
              ? "Or type here: need to send the client report by Friday, also call the bank tomorrow, and don't forget the birthday gift..."
              : "Або пиши тут: до пʼятниці треба здати звіт клієнту, а ще подзвонити в банк завтра, і не забути купити подарунок на день народження..."
          }
          className="h-40 w-full resize-none rounded-2xl border border-white/10 bg-card p-4 text-[15px] leading-relaxed text-white placeholder-white/30 outline-none ring-accent/40 focus:ring-2 disabled:opacity-60"
        />
      </div>

      {questions.length > 0 && (
        <div className="mt-4 rounded-2xl border border-white/10 bg-card p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs text-white/40">
              {lang === "en" ? `Question ${qIndex + 1} of ${questions.length}` : `Питання ${qIndex + 1} з ${questions.length}`}
            </span>
            <div className="flex gap-1">
              {questions.map((_, i) => (
                <span
                  key={i}
                  className={`h-1.5 w-5 rounded-full ${i <= qIndex ? "bg-accent" : "bg-white/10"}`}
                />
              ))}
            </div>
          </div>

          {questions[qIndex].type !== "yesno" && (
            <p className="mb-4 text-[15px] font-medium leading-snug text-white">
              {questions[qIndex].question}
            </p>
          )}

          {questions[qIndex].type === "yesno" && (
            <SwipeYesNoCard
              key={qIndex}
              question={questions[qIndex].question}
              onAnswer={(value) => answerAndAdvance(value)}
            />
          )}

          {questions[qIndex].type === "date" && (
            <div>
              <div className="mb-2 flex flex-wrap gap-2">
                {DATE_PRESETS.map((preset) => (
                  <button
                    key={preset.uk}
                    onClick={() => answerAndAdvance(presetDateAnswer(lang === "en" ? preset.en : preset.uk, preset.days))}
                    className="rounded-full bg-white/10 px-3 py-1.5 text-xs text-white transition hover:bg-white/15"
                  >
                    {lang === "en" ? preset.en : preset.uk}
                  </button>
                ))}
              </div>
              <input
                type="date"
                onChange={(e) => e.target.value && answerAndAdvance(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-card2 px-3 py-2 text-sm text-white outline-none ring-accent/40 focus:ring-2"
              />
            </div>
          )}

          {questions[qIndex].type === "text" && (
            <div>
              <input
                autoFocus
                value={answers[qIndex] || ""}
                onChange={(e) => setAnswerAt(qIndex, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && answers[qIndex]?.trim() && qIndex < questions.length - 1) {
                    setQIndex((i) => i + 1);
                  }
                }}
                className="w-full rounded-xl border border-white/10 bg-card2 px-3 py-2 text-sm text-white outline-none ring-accent/40 focus:ring-2"
              />
              {qIndex < questions.length - 1 && (
                <button
                  onClick={() => answers[qIndex]?.trim() && setQIndex((i) => i + 1)}
                  disabled={!answers[qIndex]?.trim()}
                  className="mt-2 w-full rounded-xl bg-white/10 py-2.5 text-sm font-semibold text-white transition disabled:opacity-30"
                >
                  {lang === "en" ? "Next" : "Далі"}
                </button>
              )}
            </div>
          )}

          <div className="mt-3 flex items-center justify-between">
            {qIndex > 0 ? (
              <button onClick={() => setQIndex((i) => i - 1)} className="text-xs text-white/40 underline">
                {lang === "en" ? "Back" : "Назад"}
              </button>
            ) : (
              <span />
            )}
            <button onClick={skipQuestion} className="text-xs text-white/40 underline">
              {lang === "en" ? "Skip — we'll sort it out later" : "Пропустити — уточнимо потім на ходу"}
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">
          {error}
        </div>
      )}

      {lastAdded !== null && (
        <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-400">
          {lang === "en"
            ? `Added ${lastAdded} task${lastAdded === 1 ? "" : "s"}. Checking if they fit into the day…`
            : `Додано задач: ${lastAdded}. Перевіряю, чи вони вміщаються у день…`}
        </div>
      )}

      <button
        onClick={questions.length > 0 ? handleAnswersSubmit : handleSubmit}
        disabled={
          loading || (questions.length > 0 ? answers.some((a) => !a.trim()) : !text.trim())
        }
        className="my-5 rounded-2xl bg-[#e3ff00] py-3.5 text-center text-sm font-semibold text-bg shadow-[0_0_28px_rgba(227,255,0,0.5)] transition hover:bg-[#eeff4d] disabled:bg-white/10 disabled:text-white/30 disabled:shadow-none"
      >
        {loading
          ? lang === "en"
            ? "Parsing…"
            : "Розбираю…"
          : questions.length > 0
            ? lang === "en"
              ? "Continue"
              : "Продовжити"
            : lang === "en"
              ? "Plan my day"
              : "Спланувати день"}
      </button>
    </div>
  );
}
