"use client";

import { useRouter } from "next/navigation";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, useTransition } from "react";
import { isLanguage, LANGUAGE_COOKIE, type Language, type Localized } from "@/i18n/language";
import { EMPTY_EDITS, type SiteEdits } from "@/features/content/content-types";
import { getContent } from "@/i18n/content";
import { applyTextEdits, editableId } from "@/i18n/editable";
import { translations, type Translations } from "@/i18n/translations";

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: Translations;
  /** Admin edits to tours and page text, loaded on the server. */
  edits: SiteEdits;
}

const LanguageContext = createContext<LanguageContextType>({
  language: "en",
  setLanguage: () => {},
  t: translations.en,
  edits: EMPTY_EDITS,
});

/** Older versions kept the choice in localStorage only; it is moved into the cookie once. */
const LEGACY_STORAGE_KEY = "shri-swami-travels-lang";
const ONE_YEAR = 60 * 60 * 24 * 365;

function saveLanguage(lang: Language) {
  document.cookie = `${LANGUAGE_COOKIE}=${lang}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
  document.documentElement.lang = lang;
}

export function LanguageProvider({ initialLanguage, edits = EMPTY_EDITS, children }: { initialLanguage: Language; edits?: SiteEdits; children: React.ReactNode }) {
  const router = useRouter();
  const [language, setLanguageState] = useState<Language>(initialLanguage);
  const [, startTransition] = useTransition();

  const setLanguage = useCallback(
    (lang: Language) => {
      setLanguageState(lang);
      saveLanguage(lang);
      try {
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      } catch {
        // Storage may be blocked; the cookie is what matters.
      }
      // Rebuild the server-rendered parts of the page in the new language.
      startTransition(() => router.refresh());
    },
    [router],
  );

  // A visitor who picked a language before the cookie existed keeps their choice.
  useEffect(() => {
    if (document.cookie.includes(`${LANGUAGE_COOKIE}=`)) return;
    try {
      const saved = localStorage.getItem(LEGACY_STORAGE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time move of an older saved choice
      if (isLanguage(saved) && saved !== initialLanguage) setLanguage(saved);
    } catch {
      // Ignore storage access errors.
    }
  }, [initialLanguage, setLanguage]);

  const value = useMemo(
    () => ({ language, setLanguage, edits, t: applyTextEdits(editableId(translations), translations[language], language, edits.text) }),
    [language, setLanguage, edits],
  );
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}

/** Page text in the visitor's language, for client components. */
export function useMessages<T>(messages: Localized<T>): T {
  const { language, edits } = useContext(LanguageContext);
  return applyTextEdits(editableId(messages), messages[language], language, edits.text);
}

/** Tours, vehicles and services in the visitor's language, for client components. */
export function useContent() {
  const { language, edits } = useContext(LanguageContext);
  return getContent(language, edits);
}
