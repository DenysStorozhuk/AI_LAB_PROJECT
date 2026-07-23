"use client";

import { useRef, useState, type PointerEvent } from "react";
import { useLang } from "../lib/i18n";

/**
 * Tinder-style yes/no card: drag right = yes, drag left = no.
 * Buttons underneath do the exact same thing (same exit animation) for
 * anyone who'd rather click than drag.
 */
export function SwipeYesNoCard({
  question,
  onAnswer,
}: {
  question: string;
  onAnswer: (value: string) => void;
}) {
  const { lang } = useLang();
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [exiting, setExiting] = useState<"left" | "right" | null>(null);
  const startXRef = useRef(0);

  const YES = lang === "en" ? "Yes" : "Так";
  const NO = lang === "en" ? "No" : "Ні";

  function commit(direction: "left" | "right") {
    if (exiting) return;
    setDragging(false);
    setExiting(direction);
    setTimeout(() => onAnswer(direction === "right" ? YES : NO), 200);
  }

  function handlePointerDown(e: PointerEvent<HTMLDivElement>) {
    if (exiting) return;
    setDragging(true);
    startXRef.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    setDragX(e.clientX - startXRef.current);
  }

  function handlePointerUp() {
    if (!dragging) return;
    const threshold = 90;
    if (dragX > threshold) commit("right");
    else if (dragX < -threshold) commit("left");
    else {
      setDragging(false);
      setDragX(0);
    }
  }

  const rotation = dragX / 16;
  const yesOpacity = Math.min(Math.max(dragX / 90, 0), 1);
  const noOpacity = Math.min(Math.max(-dragX / 90, 0), 1);

  const transform = exiting
    ? `translateX(${exiting === "right" ? 600 : -600}px) rotate(${exiting === "right" ? 28 : -28}deg)`
    : `translateX(${dragX}px) rotate(${rotation}deg)`;

  return (
    <div>
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{ transform, transition: dragging ? "none" : "transform 0.35s ease", touchAction: "none" }}
        className={`relative cursor-grab select-none rounded-2xl border border-white/10 bg-card2 p-6 text-center active:cursor-grabbing ${
          !dragging && !exiting ? "card-wobble" : ""
        }`}
      >
        <span
          className="pointer-events-none absolute left-3 top-3 -rotate-12 rounded-lg border-2 border-[#e3ff00] px-2 py-1 text-xs font-black tracking-wide text-[#e3ff00]"
          style={{ opacity: yesOpacity }}
        >
          {YES.toUpperCase()}
        </span>
        <span
          className="pointer-events-none absolute right-3 top-3 rotate-12 rounded-lg border-2 border-red-400 px-2 py-1 text-xs font-black tracking-wide text-red-400"
          style={{ opacity: noOpacity }}
        >
          {NO.toUpperCase()}
        </span>
        <p className="mt-4 text-[15px] font-medium leading-snug text-white">{question}</p>
        <p className="mt-4 text-[11px] text-white/30">
          {lang === "en" ? "← swipe the card, or tap a button →" : "← свайпни картку, або тисни кнопку →"}
        </p>
      </div>

      <div className="mt-3 flex gap-2">
        <button
          onClick={() => commit("left")}
          className="flex-1 rounded-xl bg-white/10 py-3 text-sm font-semibold text-white transition hover:bg-white/15"
        >
          {NO}
        </button>
        <button
          onClick={() => commit("right")}
          className="flex-1 rounded-xl bg-[#e3ff00] py-3 text-sm font-semibold text-bg transition hover:bg-[#eeff4d]"
        >
          {YES}
        </button>
      </div>
    </div>
  );
}
