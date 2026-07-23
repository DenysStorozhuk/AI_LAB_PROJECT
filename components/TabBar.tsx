"use client";

import { useLang } from "../lib/i18n";

export type TabKey = "capture" | "inbox" | "today" | "week" | "history" | "groups";

export function TabBar({
  active,
  onChange,
  badges,
}: {
  active: TabKey;
  onChange: (tab: TabKey) => void;
  badges: Partial<Record<TabKey, number>>;
}) {
  const { lang } = useLang();
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-20 border-t border-black/5 bg-paperCard/95 backdrop-blur md:hidden">
      <div className="mx-auto flex max-w-sm items-end justify-between px-3">
        <button
          onClick={() => onChange("today")}
          className="relative flex flex-1 flex-col items-center gap-1 py-3 text-xs font-medium"
        >
          <svg
            viewBox="0 0 24 24"
            className={`h-5 w-5 ${active === "today" ? "text-accent" : "text-ink/40"}`}
            fill="none"
          >
            <rect x="3" y="5" width="18" height="16" rx="2" stroke="currentColor" strokeWidth={2} />
            <path d="M3 10h18M8 3v4M16 3v4" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
          </svg>
          <span className={active === "today" ? "text-accent" : "text-ink/40"}>{lang === "en" ? "Today" : "Сьогодні"}</span>
          {!!badges.today && (
            <span className="absolute right-2 top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">
              {badges.today}
            </span>
          )}
        </button>

        <button
          onClick={() => onChange("week")}
          className="relative flex flex-1 flex-col items-center gap-1 py-3 text-xs font-medium"
        >
          <svg
            viewBox="0 0 24 24"
            className={`h-5 w-5 ${active === "week" ? "text-accent" : "text-ink/40"}`}
            fill="none"
          >
            <rect x="3" y="4" width="18" height="17" rx="2" stroke="currentColor" strokeWidth={2} />
            <path d="M3 9h18M8 2v4M16 2v4" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
            <path d="M7 13h2M11 13h2M15 13h2M7 17h2M11 17h2" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
          </svg>
          <span className={active === "week" ? "text-accent" : "text-ink/40"}>{lang === "en" ? "Week" : "Тиждень"}</span>
        </button>

        <button
          onClick={() => onChange("groups")}
          className="relative flex flex-1 flex-col items-center gap-1 py-3 text-xs font-medium"
        >
          <svg
            viewBox="0 0 24 24"
            className={`h-5 w-5 ${active === "groups" ? "text-accent" : "text-ink/40"}`}
            fill="none"
          >
            <circle cx="12" cy="5" r="2.2" stroke="currentColor" strokeWidth={2} />
            <circle cx="6" cy="18" r="2.2" stroke="currentColor" strokeWidth={2} />
            <circle cx="18" cy="18" r="2.2" stroke="currentColor" strokeWidth={2} />
            <path d="M12 7.2V12M12 12L7 16M12 12l5 4" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
          </svg>
          <span className={active === "groups" ? "text-accent" : "text-ink/40"}>{lang === "en" ? "Groups" : "Групи"}</span>
        </button>

        <button
          onClick={() => onChange("capture")}
          aria-label={lang === "en" ? "New thought" : "Нова думка"}
          className="relative -mt-6 flex flex-1 flex-col items-center gap-1 pb-2"
        >
          <span
            className={`flex h-14 w-14 items-center justify-center rounded-full shadow-lg transition ${
              active === "capture" ? "bg-accentDark" : "bg-accent"
            }`}
          >
            <svg viewBox="0 0 24 24" className="h-6 w-6 text-white" fill="none">
              <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" />
            </svg>
          </span>
          <span className={`text-xs font-medium ${active === "capture" ? "text-accent" : "text-ink/40"}`}>
            {lang === "en" ? "New" : "Нова"}
          </span>
        </button>

        <button
          onClick={() => onChange("inbox")}
          className="relative flex flex-1 flex-col items-center gap-1 py-3 text-xs font-medium"
        >
          <svg
            viewBox="0 0 24 24"
            className={`h-5 w-5 ${active === "inbox" ? "text-accent" : "text-ink/40"}`}
            fill="none"
          >
            <path
              d="M4 12h4l2 3h4l2-3h4"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <rect x="3" y="6" width="18" height="14" rx="2" stroke="currentColor" strokeWidth={2} />
          </svg>
          <span className={active === "inbox" ? "text-accent" : "text-ink/40"}>{lang === "en" ? "Inbox" : "Вхідні"}</span>
          {!!badges.inbox && (
            <span className="absolute right-2 top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">
              {badges.inbox}
            </span>
          )}
        </button>

        <button
          onClick={() => onChange("history")}
          className="relative flex flex-1 flex-col items-center gap-1 py-3 text-xs font-medium"
        >
          <svg
            viewBox="0 0 24 24"
            className={`h-5 w-5 ${active === "history" ? "text-accent" : "text-ink/40"}`}
            fill="none"
          >
            <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth={2} />
            <path d="M12 8v4l3 2" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className={active === "history" ? "text-accent" : "text-ink/40"}>{lang === "en" ? "History" : "Історія"}</span>
        </button>
      </div>
      <div style={{ paddingBottom: "env(safe-area-inset-bottom)" }} />
    </nav>
  );
}
