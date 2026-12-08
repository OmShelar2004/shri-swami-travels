import { cookies } from "next/headers";
import { getSiteEdits } from "@/features/content/site-edits";
import { getContent as buildContent, type LocalizedContent } from "./content";
import { applyTextEdits, editableId } from "./editable";
import { isLanguage, LANGUAGE_COOKIE, type Language, type Localized } from "./language";

/** The visitor's chosen language, read from their cookie (English if none). */
export async function getLanguage(): Promise<Language> {
  const value = (await cookies()).get(LANGUAGE_COOKIE)?.value;
  return isLanguage(value) ? value : "en";
}

/** Page text in a language (the visitor's by default), with any admin rewording applied. */
export async function getMessages<T>(messages: Localized<T>, language?: Language): Promise<T> {
  const [lang, edits] = await Promise.all([language ?? getLanguage(), getSiteEdits()]);
  return applyTextEdits(editableId(messages), messages[lang], lang, edits.text);
}

/** Tours, vehicles and services in a language, including tours admins have edited or added. */
export async function getSiteContent(language: Language): Promise<LocalizedContent> {
  return buildContent(language, await getSiteEdits());
}

export { getSiteEdits };
