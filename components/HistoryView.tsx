"use client";

import { useEffect, useRef, useState } from "react";
import { ReplanLogEntry } from "../lib/types";
import { localeFor, useLang } from "../lib/i18n";

function formatTimestamp(iso: string, locale: string): string {
  const d = new Date(iso);
  const datePart = d.toLocaleDateString(locale, { day: "numeric", month: "short" });
  const timePart = d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  return `${datePart} · ${timePart}`;
}

/** Permanent log of every "Replan Out Loud" round — POLE's summary used to
 * flash for a few seconds and disappear; now every round is kept here so
 * you can scroll back and see how (and why) the plan evolved. `highlightId`
 * lets Groups deep-link straight to the round that touched a given task. */
export function HistoryView({
  log,
  onClear,
  highlightId,
}: {
  log: ReplanLogEntry[];
  onClear: () => void;
  highlightId?: string | null;
}) {
  const { lang } = useLang();
  const locale = localeFor(lang);
  const [glowId, setGlowId] = useState<string | null>(null);
  const entryRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (!highlightId) return;
    const el = entryRefs.current[highlightId];
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    setGlowId(highlightId);
    const t = setTimeout(() => setGlowId(null), 2200);
    return () => clearTimeout(t);
  }, [highlightId]);

  return (
    <div className="mx-auto flex h-full w-full max-w-2xl flex-col overflow-y-auto bg-paper px-4 pt-6 pb-24 text-ink md:px-10 md:pt-16">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold leading-tight text-ink">
            {lang === "en" ? "History" : "Історія"}
          </h1>
          <p className="mt-1 text-sm text-ink/50">
            {lang === "en"
              ? "Every “Replan Out Loud” round — what you said and what POLE changed."
              : "Кожен раунд «Replan Out Loud» — що ти сказав і що POLE змінив."}
          </p>
        </div>
        {log.length > 0 && (
          <button
            onClick={onClear}
            className="shrink-0 rounded-full border border-black/10 px-3 py-1.5 text-xs font-medium text-ink/50 transition hover:bg-black/5 hover:text-ink/70"
          >
            {lang === "en" ? "Clear" : "Очистити"}
          </button>
        )}
      </div>

      {log.length === 0 ? (
        <div className="mt-10 rounded-2xl bg-paperCard p-6 text-center shadow-sm">
          <p className="text-sm text-ink/50">
            {lang === "en"
              ? "Your “Replan Out Loud” rounds will show up here — nothing yet."
              : "Тут з'являться твої «Replan Out Loud» — поки що порожньо."}
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {log.map((entry) => (
            <div
              key={entry.id}
              ref={(el) => {
                entryRefs.current[entry.id] = el;
              }}
              className={`rounded-2xl bg-paperCard p-4 shadow-sm transition ${
                glowId === entry.id ? "ring-2 ring-accent" : ""
              }`}
            >
              <p className="text-[11px] font-medium uppercase tracking-wide text-ink/35">
                {formatTimestamp(entry.timestamp, locale)}
              </p>
              <p className="mt-1.5 text-sm font-medium text-ink">«{entry.instruction}»</p>
              <div className="mt-2 space-y-1">
                {entry.diff.length === 0 ? (
                  <p className="text-xs text-ink/45">
                    {lang === "en" ? "No significant changes." : "Без суттєвих змін."}
                  </p>
                ) : (
                  entry.diff.map((line, i) => (
                    <p key={i} className="text-xs text-ink/60">
                      · {line}
                    </p>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
