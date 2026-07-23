"use client";

import { useLang } from "../lib/i18n";

/** Fixed-position so it's reachable from every screen on every breakpoint,
 * instead of fighting for space inside the already-tight Sidebar/TabBar
 * nav rows. Two explicit states (not a single toggle icon) so it's obvious
 * at a glance which mode is active. */
export function LanguageToggle() {
  const { lang, setLang } = useLang();

  return (
    <div className="fixed right-3 top-3 z-40 flex items-center gap-0.5 rounded-full border border-black/10 bg-paperCard/95 p-0.5 shadow-sm backdrop-blur md:right-4 md:top-4">
      <button
        onClick={() => setLang("uk")}
        aria-label="Українська"
        className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
          lang === "uk" ? "bg-accent text-white" : "text-ink/40 hover:text-ink/70"
        }`}
      >
        UA
      </button>
      <button
        onClick={() => setLang("en")}
        aria-label="English"
        className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
          lang === "en" ? "bg-accent text-white" : "text-ink/40 hover:text-ink/70"
        }`}
      >
        EN
      </button>
    </div>
  );
}
