"use client";

import { CapacityInfo, Task } from "../lib/types";
import { Lang, useLang } from "../lib/i18n";

function hm(minutes: number, lang: Lang): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (lang === "en") {
    if (h === 0) return `${m}m`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}m`;
  }
  if (h === 0) return `${m} хв`;
  if (m === 0) return `${h} год`;
  return `${h} год ${m} хв`;
}

export function RealityCheckCard({
  capacity,
  deferredTasks,
  scheduledCount,
  onAccept,
  onLighten,
  onFitMore,
  onDismiss,
}: {
  capacity: CapacityInfo;
  deferredTasks: Task[];
  scheduledCount: number;
  onAccept: () => void;
  onLighten: () => void;
  onFitMore: () => void;
  onDismiss: () => void;
}) {
  const { lang } = useLang();
  const overflowPct = Math.min(
    100,
    Math.round((capacity.plannedMinutes / Math.max(capacity.availableMinutes, 1)) * 100)
  );

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 px-4 pb-4 sm:items-center">
      <div className="sheet-enter max-h-[85vh] w-full max-w-sm overflow-y-auto rounded-3xl bg-paperCard p-6 shadow-xl">
        <p className="text-xs font-semibold uppercase tracking-wide text-accent">Reality Check</p>
        <h2 className="mt-1 text-2xl font-bold leading-tight text-ink">
          {capacity.fits
            ? lang === "en"
              ? "The day realistically fits"
              : "День реально вміщується"
            : lang === "en"
              ? "You have more tasks than time"
              : "У тебе більше задач, ніж часу"}
        </h2>

        <p className="mt-3 text-[15px] leading-relaxed text-ink/70">
          {lang === "en" ? (
            <>
              <span className="font-semibold text-ink">{hm(capacity.plannedMinutes, lang)}</span> of tasks for{" "}
              <span className="font-semibold text-ink">{hm(capacity.availableMinutes, lang)}</span> of available time.
            </>
          ) : (
            <>
              <span className="font-semibold text-ink">{hm(capacity.plannedMinutes, lang)}</span> задач на{" "}
              <span className="font-semibold text-ink">{hm(capacity.availableMinutes, lang)}</span> доступного часу.
            </>
          )}
        </p>

        <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-black/5">
          <div
            className={`capacity-fill h-full rounded-full ${overflowPct > 100 ? "bg-red-400" : "bg-accent"}`}
            style={{ width: `${Math.min(overflowPct, 100)}%` }}
          />
        </div>

        <p className="mt-2 text-xs text-ink/50">
          {lang === "en" ? (
            <>
              {scheduledCount} tasks fit today
              {deferredTasks.length > 0 && `, ${deferredTasks.length} deferred`}. Kept {hm(capacity.bufferMinutes, lang)}{" "}
              of buffer — so the day isn&apos;t scheduled to the minute.
            </>
          ) : (
            <>
              {scheduledCount} задач вміщається сьогодні
              {deferredTasks.length > 0 && `, ${deferredTasks.length} перенесено`}. Про запас лишили{" "}
              {hm(capacity.bufferMinutes, lang)} вільного часу — щоб день не був розписаний по хвилинах.
            </>
          )}
        </p>

        {deferredTasks.length > 0 && (
          <div className="mt-4 space-y-2 rounded-2xl bg-paperCard2 p-3">
            <p className="text-xs font-semibold text-ink/60">
              {lang === "en" ? "Deferred for later:" : "Перенесено на потім:"}
            </p>
            {deferredTasks.map((t) => (
              <div key={t.id} className="text-xs text-ink/70">
                <span className="font-medium text-ink">{t.title}</span>
                {t.reason && <span className="text-ink/45"> — {t.reason}</span>}
              </div>
            ))}
          </div>
        )}

        <div className="mt-5 space-y-2">
          <button
            onClick={onAccept}
            className="w-full rounded-2xl bg-accent py-3.5 text-center text-sm font-semibold text-white transition hover:bg-accentDark"
          >
            {lang === "en" ? "Accept the realistic plan" : "Прийняти реальний план"}
          </button>
          <div className="flex gap-2">
            <button
              onClick={onLighten}
              className="flex-1 rounded-2xl bg-black/5 py-3 text-center text-xs font-semibold text-ink/70 transition hover:bg-black/10"
            >
              {lang === "en" ? "Make the day lighter" : "Зробити день легшим"}
            </button>
            <button
              onClick={onFitMore}
              className="flex-1 rounded-2xl bg-black/5 py-3 text-center text-xs font-semibold text-ink/70 transition hover:bg-black/10"
            >
              {lang === "en" ? "Try to fit more" : "Спробувати вмістити більше"}
            </button>
          </div>
          <button onClick={onDismiss} className="w-full py-2 text-center text-xs text-ink/40 underline">
            {lang === "en" ? "Review manually in Inbox" : "Переглянути вручну в Inbox"}
          </button>
        </div>
      </div>
    </div>
  );
}
