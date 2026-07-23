"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Lang = "uk" | "en";

const LANG_KEY = "ai-day-planner.lang.v1";

const LangContext = createContext<{ lang: Lang; setLang: (l: Lang) => void; toggleLang: () => void }>({
  lang: "uk",
  setLang: () => {},
  toggleLang: () => {},
});

/** Two full UI modes (Ukrainian / English), not a translation-key system —
 * for an app this size, components picking their own uk/en text inline
 * (via `lang === "en" ? ... : ...`) is easier to review and keep correct
 * than routing everything through a giant central dictionary. This
 * provider just owns which mode is active and persists the choice. */
export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("uk");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(LANG_KEY);
      if (stored === "uk" || stored === "en") setLangState(stored);
    } catch {
      // ignore — default to uk
    }
    setHydrated(true);
  }, []);

  function setLang(l: Lang) {
    setLangState(l);
    try {
      window.localStorage.setItem(LANG_KEY, l);
    } catch {
      // ignore quota errors
    }
  }

  function toggleLang() {
    setLang(lang === "uk" ? "en" : "uk");
  }

  // Avoid a flash of the wrong language before localStorage is read.
  if (!hydrated) return null;

  return <LangContext.Provider value={{ lang, setLang, toggleLang }}>{children}</LangContext.Provider>;
}

export function useLang() {
  return useContext(LangContext);
}

/** Locale string for Intl/toLocaleDateString calls, matching the UI mode. */
export function localeFor(lang: Lang): string {
  return lang === "en" ? "en-US" : "uk-UA";
}
