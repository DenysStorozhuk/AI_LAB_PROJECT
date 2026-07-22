"use client";

import type { ReactElement } from "react";

export type TabKey = "capture" | "inbox" | "today";

const TABS: { key: TabKey; label: string; icon: ReactElement }[] = [
  {
    key: "capture",
    label: "Capture",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
        <path
          d="M12 3v14m0 0l-5-5m5 5l5-5"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M4 21h16" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
      </svg>
    ),
  },
  {
    key: "inbox",
    label: "Inbox",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
        <path
          d="M4 12h4l2 3h4l2-3h4"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="3" y="6" width="18" height="14" rx="2" stroke="currentColor" strokeWidth={2} />
      </svg>
    ),
  },
  {
    key: "today",
    label: "Today",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
        <rect x="3" y="5" width="18" height="16" rx="2" stroke="currentColor" strokeWidth={2} />
        <path d="M3 10h18M8 3v4M16 3v4" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
      </svg>
    ),
  },
];

export function TabBar({
  active,
  onChange,
  badges,
  extraClassName = "",
}: {
  active: TabKey;
  onChange: (tab: TabKey) => void;
  badges: Partial<Record<TabKey, number>>;
  extraClassName?: string;
}) {
  return (
    <nav
      className={`fixed bottom-0 left-0 right-0 z-20 border-t border-white/5 bg-bg/95 backdrop-blur ${extraClassName}`}
    >
      <div className="mx-auto flex max-w-sm">
        {TABS.map((tab) => {
          const isActive = tab.key === active;
          const badge = badges[tab.key];
          return (
            <button
              key={tab.key}
              onClick={() => onChange(tab.key)}
              className="relative flex flex-1 flex-col items-center gap-1 py-3 text-xs font-medium"
            >
              <span className={isActive ? "text-accent" : "text-white/40"}>{tab.icon}</span>
              <span className={isActive ? "text-accent" : "text-white/40"}>{tab.label}</span>
              {!!badge && (
                <span className="absolute right-6 top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="h-safe" style={{ paddingBottom: "env(safe-area-inset-bottom)" }} />
    </nav>
  );
}
