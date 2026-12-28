import type { Language } from "./domain/types";

/**
 * Tiny dictionary-free i18n helper. Views pass both Korean and English copy
 * through `tr()`; longer content lives in domain data objects with `*En` fields.
 */
let currentLanguage: Language = "ko";

export function setLanguage(language: Language): void {
  currentLanguage = language === "en" ? "en" : "ko";
  if (typeof document !== "undefined") {
    document.documentElement.lang = currentLanguage;
  }
}

export function getLanguage(): Language {
  return currentLanguage;
}

export function isEnglish(): boolean {
  return currentLanguage === "en";
}

export function tr(ko: string, en: string): string {
  return currentLanguage === "en" ? en : ko;
}

export function pick<T>(ko: T, en: T): T {
  return currentLanguage === "en" ? en : ko;
}
