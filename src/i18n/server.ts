import { cookies } from "next/headers";
import { isLanguage, LANGUAGE_COOKIE, type Language, type Localized } from "./language";

/** The visitor's chosen language, read from their cookie (English if none). */
export async function getLanguage(): Promise<Language> {
  const value = (await cookies()).get(LANGUAGE_COOKIE)?.value;
  return isLanguage(value) ? value : "en";
}

/** Page text in the visitor's language, for server components. */
export async function getMessages<T>(messages: Localized<T>): Promise<T> {
  return messages[await getLanguage()];
}

export { getContent } from "./content";
