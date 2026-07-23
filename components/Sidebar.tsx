"use client";

import { TabKey } from "./TabBar";
import { PolLogo } from "./PolLogo";
import { Lang, localeFor, useLang } from "../lib/i18n";

// Ordered to match the actual flow of a day, not just a feature list:
// dump thoughts (Capture) → AI sorts them and shows what's burning (Групи)
// → [Reality Check happens inline here, no separate tab] → the day's plan
// (Today, the screen opened most often) → zoomed-out week view (Week).
// Inbox/Історія are supporting/meta screens, not part of that core loop.
const NAV_ITEMS: { key: TabKey; uk: string; en: string }[] = [
  { key: "capture", uk: "Нова думка", en: "New thought" },
  { key: "groups", uk: "Групи", en: "Groups" },
  { key: "today", uk: "Сьогодні", en: "Today" },
  { key: "week", uk: "Тиждень", en: "Week" },
  { key: "inbox", uk: "Вхідні", en: "Inbox" },
  { key: "history", uk: "Історія", en: "History" },
];

const TAGLINE: Record<Lang, string> = {
  uk: "Плануй уголос ефективно",
  en: "Plan out loud efficiently",
};

export function Sidebar({
  active,
  onChange,
  badges,
}: {
  active: TabKey;
  onChange: (tab: TabKey) => void;
  badges: Partial<Record<TabKey, number>>;
}) {
  const { lang } = useLang();
  const dateLabel = new Date().toLocaleDateString(localeFor(lang), {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r border-white/[0.06] bg-bg px-4 py-7 md:flex">
      <div className="flex items-center gap-2.5 px-2 pb-8">
        <PolLogo size={36} />
        <div>
          <div className="text-[18px] font-extrabold leading-tight tracking-tight text-white">
            POLE<span className="text-accent">.</span>
          </div>
          <div className="text-[11px] text-white/40">{TAGLINE[lang]}</div>
        </div>
      </div>

      <nav className="flex flex-col gap-0.5">
        {NAV_ITEMS.map((item) => {
          const isActive = item.key === active;
          const badge = badges[item.key];
          return (
            <button
              key={item.key}
              onClick={() => onChange(item.key)}
              className={`flex items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-left text-sm transition ${
                isActive ? "bg-card2 font-semibold text-white" : "font-medium text-white/50 hover:text-white/70"
              }`}
            >
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${isActive ? "bg-accent" : "bg-transparent"}`} />
              <span className="flex-1">{lang === "en" ? item.en : item.uk}</span>
              {!!badge && (
                <span className="rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="mt-auto px-3 py-2.5 text-xs capitalize text-white/35">{dateLabel}</div>
    </aside>
  );
}
