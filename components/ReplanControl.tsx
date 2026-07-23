"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { localeFor, useLang } from "../lib/i18n";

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

export function ReplanControl({
  onReplan,
  trigger,
}: {
  onReplan: (instruction: string) => Promise<{ ok: boolean; diff?: string[]; error?: string }>;
  /** Optional custom trigger (e.g. an inline button styled per-category in
   * Groups) — receives an `open()` callback. Falls back to the default
   * floating pill if not provided, so existing callers are unaffected. */
  trigger?: (open: () => void) => ReactNode;
}) {
  const { lang } = useLang();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [recording, setRecording] = useState(false);
  const [micSupported, setMicSupported] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [diff, setDiff] = useState<string[] | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    const w = window as any;
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    setMicSupported(true);
    const recognition: SpeechRecognitionLike = new Ctor();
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
    recognition.lang = localeFor(lang);
    const baseText = text.trim();
    recognition.onresult = (event: any) => {
      let finalText = "";
      let interim = "";
      for (let i = 0; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalText += transcript + " ";
        else interim += transcript;
      }
      setText(`${baseText ? baseText + " " : ""}${finalText}${interim}`.trim());
    };
    recognition.onerror = () => setRecording(false);
    recognition.onend = () => setRecording(false);
    recognition.start();
    setRecording(true);
  }

  async function submit() {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    setError(null);
    setDiff(null);
    const result = await onReplan(trimmed);
    setLoading(false);
    if (!result.ok) {
      setError(result.error || (lang === "en" ? "Couldn't replan the day" : "Не вдалося переплан увати день"));
      return;
    }
    setDiff(result.diff || []);
    setText("");
    // No auto-dismiss: the summary stays up until you close it yourself —
    // it's also saved permanently in History either way.
  }

  function closeSummary() {
    setDiff(null);
    setOpen(false);
  }

  if (!open) {
    if (trigger) return <>{trigger(() => setOpen(true))}</>;
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-24 left-1/2 z-10 -translate-x-1/2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white shadow-lg transition hover:opacity-90"
      >
        {lang === "en" ? "🎙 Tell me what changed" : "🎙 Скажи, що змінилося"}
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 px-4 pb-24">
      <div className="sheet-enter w-full max-w-sm rounded-3xl bg-paperCard p-5 shadow-xl">
        {diff ? (
          <div>
            <p className="text-sm font-semibold text-ink">
              {lang === "en" ? "Plan updated" : "План оновлено"}
            </p>
            <div className="mt-2 space-y-1">
              {diff.length === 0 ? (
                <p className="text-sm text-ink/50">
                  {lang === "en" ? "No significant changes." : "Без суттєвих змін."}
                </p>
              ) : (
                diff.map((line, i) => (
                  <p key={i} className="text-sm text-ink/70">
                    · {line}
                  </p>
                ))
              )}
            </div>
            <button
              onClick={closeSummary}
              className="mt-4 w-full rounded-2xl bg-ink py-3 text-sm font-semibold text-white transition hover:opacity-90"
            >
              {lang === "en" ? "Done" : "Готово"}
            </button>
          </div>
        ) : (
          <>
            <p className="text-sm font-semibold text-ink">
              {lang === "en" ? "What changed?" : "Що змінилося?"}
            </p>
            <textarea
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                lang === "en"
                  ? "E.g.: meeting ran until 4:30, keep only the critical stuff"
                  : "Напр.: зустріч затягнулась до 16:30, лиши тільки критичне"
              }
              className="mt-2 h-20 w-full resize-none rounded-xl border border-black/10 bg-paperCard2 p-3 text-sm text-ink outline-none ring-accent/40 focus:ring-2"
            />
            {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
            <div className="mt-3 flex items-center gap-2">
              {micSupported && (
                <button
                  onClick={toggleRecording}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition ${
                    recording ? "recording-pulse bg-accent" : "bg-black/5 hover:bg-black/10"
                  }`}
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5 text-ink" fill="none">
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
              <button
                onClick={submit}
                disabled={!text.trim() || loading}
                className="flex-1 rounded-2xl bg-accent py-3 text-sm font-semibold text-white transition disabled:opacity-30"
              >
                {loading ? (lang === "en" ? "Replanning…" : "Переплановую…") : lang === "en" ? "Replan" : "Перепланувати"}
              </button>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="mt-3 w-full text-center text-xs text-ink/40 underline"
            >
              {lang === "en" ? "Cancel" : "Скасувати"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
