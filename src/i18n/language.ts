export type Language = "en" | "hi" | "mr";

export const LANGUAGES: readonly Language[] = ["en", "hi", "mr"];

/** Cookie that remembers the visitor's language, so pages are built in it on the server. */
export const LANGUAGE_COOKIE = "ss-lang";

export function isLanguage(value: unknown): value is Language {
  return value === "en" || value === "hi" || value === "mr";
}

/** Text in all three languages. Hindi and Marathi must have the same shape as English. */
export type Localized<T> = { en: T; hi: T; mr: T };

/**
 * Declares a block of page text in the three languages. TypeScript checks that the Hindi and
 * Marathi blocks have every key the English one has, so no text can be left untranslated.
 */
export function defineMessages<T>(en: T, hi: NoInfer<T>, mr: NoInfer<T>): Localized<T> {
  return { en, hi, mr };
}
