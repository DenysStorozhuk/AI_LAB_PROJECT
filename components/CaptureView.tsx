"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ParsedTaskInput } from "../lib/types";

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
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastAdded, setLastAdded] = useState<number | null>(null);
  const [recording, setRecording] = useState(false);
  const [micSupported, setMicSupported] = useState(false);
  const [justResolved, setJustResolved] = useState(false);
  const [questions, setQuestions] = useState<string[]>([]);
  const [answers, setAnswers] = useState<string[]>([]);
  const [glintVisible, setGlintVisible] = useState(false);
  const [glintStyle, setGlintStyle] = useState<CSSProperties>({ top: "-60px", left: "-60px" });
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    const w = window as any;
    const SpeechRecognitionCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) return;
    setMicSupported(true);
    const recognition: SpeechRecognitionLike = new SpeechRecognitionCtor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "uk-UA";
    recognitionRef.current = recognition;
  }, []);

  // Ambient "glint" — a soft blob that fades in at a random screen corner
  // every ~10-20s, purely decorative (see capture-focus-glow-design spec).
  useEffect(() => {
    const corners: CSSProperties[] = [
      { top: "-60px", left: "-60px" },
      { top: "-60px", right: "-60px" },
      { bottom: "-60px", left: "-60px" },
      { bottom: "-60px", right: "-60px" },
    ];
    let hideTimer: ReturnType<typeof setTimeout>;
    let showTimer: ReturnType<typeof setTimeout>;
    let cancelled = false;

    function scheduleNext() {
      const delay = 10000 + Math.random() * 10000;
      showTimer = setTimeout(() => {
        if (cancelled) return;
        setGlintStyle(corners[Math.floor(Math.random() * corners.length)]);
        setGlintVisible(true);
        hideTimer = setTimeout(() => {
          if (cancelled) return;
          setGlintVisible(false);
          scheduleNext();
        }, 2500);
      }, delay);
    }
    scheduleNext();

    return () => {
      cancelled = true;
      clearTimeout(showTimer);
      clearTimeout(hideTimer);
    };
  }, []);

  function toggleRecording() {
    const recognition = recognitionRef.current;
    if (!recognition) return;

    if (recording) {
      recognition.stop();
      setRecording(false);
      return;
    }

    // Snapshot whatever was already typed BEFORE this recording session —
    // we rebuild the transcript from scratch on every event (see below),
    // so we must not fold it into React state and re-read it back via
    // `prev`, or every event would re-append everything already committed.
    const baseText = text.trim();

    recognition.onresult = (event: any) => {
      // event.results is cumulative for the whole session: on every event
      // it contains ALL results recognized so far (finalized ones keep
      // isFinal = true). Rebuilding from index 0 each time — instead of
      // only from event.resultIndex — avoids double-appending finalized
      // chunks into state, which was causing the duplicated/stuttering
      // text.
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
    setJustResolved(true);
    setTimeout(() => setJustResolved(false), 1000);
    setTimeout(() => setLastAdded(null), 3500);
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
        body: JSON.stringify({ text: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Не вдалося розібрати текст");
      }
      // AI decided it needs more context before it can responsibly turn
      // this into tasks — show its questions instead of finishing.
      if (Array.isArray(data.questions) && data.questions.length > 0) {
        setQuestions(data.questions);
        setAnswers(new Array(data.questions.length).fill(""));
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
      const clarifications = questions.map((question, i) => ({
        question,
        answer: (answers[i] || "").trim(),
      }));
      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: trimmed, clarifications }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Не вдалося розібрати текст");
      }
      // The follow-up call is instructed to always finalize into tasks —
      // but fall back gracefully instead of getting stuck if it doesn't.
      finishWithTasks(data.tasks || []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const glowClass = loading
    ? "capture-glow-loading"
    : justResolved
    ? "capture-glow-resolved"
    : "capture-glow-idle";

  return (
    <div className="relative flex h-full flex-col overflow-hidden px-4 pt-6">
      <div className={`capture-glint ${glintVisible ? "capture-glint-visible" : ""}`} style={glintStyle} />

      <div className="chrome-blur overflow-hidden py-1">
        <h1 className="text-2xl font-bold text-white">Що в голові?</h1>
        <p className="mt-1 text-sm text-white/50">
          Диктуй або пиши все підряд — AI розкладе це на задачі з пріоритетом, часом і дедлайном.
        </p>
      </div>

      <div className={`relative z-10 mt-5 min-h-56 flex-1 rounded-2xl ${glowClass}`}>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={questions.length > 0}
          placeholder="Наприклад: до пʼятниці треба здати звіт клієнту, а ще подзвонити в банк завтра, і не забути купити подарунок на день народження..."
          className="h-full min-h-56 w-full resize-none rounded-2xl border border-white/5 bg-card p-4 text-[15px] leading-relaxed text-white placeholder-white/30 outline-none ring-accent/40 focus:ring-2 disabled:opacity-60"
        />
        {micSupported && questions.length === 0 && (
          <button
            onClick={toggleRecording}
            aria-label={recording ? "Зупинити диктування" : "Диктувати голосом"}
            className={`absolute bottom-4 right-4 flex h-11 w-11 items-center justify-center rounded-full transition ${
              recording ? "recording-pulse bg-accent" : "bg-white/10 hover:bg-white/20"
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 text-white" fill="none">
              <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
              <path
                d="M5 11a7 7 0 0014 0M12 18v3m-3 0h6"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
              />
            </svg>
          </button>
        )}
      </div>

      {questions.length > 0 && (
        <div className="mt-3 space-y-3">
          <p className="text-sm text-white/60">AI хоче уточнити перед тим, як планувати:</p>
          {questions.map((q, i) => (
            <div key={i}>
              <label className="mb-1 block text-xs text-white/50">{q}</label>
              <input
                value={answers[i] || ""}
                onChange={(e) =>
                  setAnswers((prev) => prev.map((a, idx) => (idx === i ? e.target.value : a)))
                }
                className="w-full rounded-xl border border-white/5 bg-card px-3 py-2 text-sm text-white outline-none ring-accent/40 focus:ring-2"
              />
            </div>
          ))}
        </div>
      )}

      {error && (
        <div className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">
          {error}
        </div>
      )}

      {lastAdded !== null && (
        <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-400">
          Додано задач: {lastAdded}. Перевір їх у вкладці Inbox.
        </div>
      )}

      <button
        onClick={questions.length > 0 ? handleAnswersSubmit : handleSubmit}
        disabled={!text.trim() || loading}
        className="my-5 rounded-2xl bg-accent py-3.5 text-center text-sm font-semibold text-white transition disabled:opacity-30"
      >
        {loading ? "Розбираю…" : questions.length > 0 ? "Продовжити" : "Розібрати на задачі"}
      </button>
    </div>
  );
}
