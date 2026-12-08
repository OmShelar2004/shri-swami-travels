import type { TextEdits } from "@/features/content/content-types";
import type { Language, Localized } from "./language";

/**
 * Page text that admins can reword in the admin area. A block of messages is made editable by
 * wrapping it in `editable("home", defineMessages(...))`. Each plain piece of text then has a
 * key such as "home.whyUs.title" (array items use their position: "legal.terms.paragraphs.0").
 * Text with placeholders (functions such as `(name) => ...`) stays in the code.
 */

const ids = new WeakMap<object, string>();

export function editable<T>(id: string, messages: Localized<T>): Localized<T> {
  ids.set(messages, id);
  return messages;
}

export function editableId(messages: object): string | undefined {
  return ids.get(messages);
}

const applied = new WeakMap<TextEdits, Map<string, unknown>>();

/** The text with any admin rewording applied. Returns the same object when nothing changed. */
export function applyTextEdits<T>(id: string | undefined, value: T, language: Language, edits: TextEdits): T {
  if (!id) return value;
  const prefix = `${id}.`;
  if (!Object.keys(edits).some((key) => key.startsWith(prefix) && edits[key]?.[language])) return value;

  let byId = applied.get(edits);
  if (!byId) applied.set(edits, (byId = new Map()));
  const memoKey = `${id}:${language}`;
  if (byId.has(memoKey)) return byId.get(memoKey) as T;

  const walk = (node: unknown, path: string): unknown => {
    if (typeof node === "string") return edits[`${prefix}${path}`]?.[language] ?? node;
    if (Array.isArray(node)) return node.map((item, index) => walk(item, path ? `${path}.${index}` : String(index)));
    if (node && typeof node === "object" && Object.getPrototypeOf(node) === Object.prototype) {
      return Object.fromEntries(Object.entries(node).map(([key, item]) => [key, walk(item, path ? `${path}.${key}` : key)]));
    }
    return node;
  };
  const result = walk(value, "") as T;
  byId.set(memoKey, result);
  return result;
}

export type TextEntry = { key: string; path: string; original: Record<Language, string> };

/** Every plain piece of text in a block, with its original wording in the three languages. */
export function listTextEntries(id: string, messages: Localized<unknown>): TextEntry[] {
  const entries: TextEntry[] = [];
  const pick = (root: unknown, path: string[]) =>
    path.reduce<unknown>((node, part) => (node && typeof node === "object" ? (node as Record<string, unknown>)[part] : undefined), root);
  const walk = (node: unknown, path: string[]) => {
    if (typeof node === "string") {
      const read = (language: Language) => {
        const value = pick(messages[language], path);
        return typeof value === "string" ? value : "";
      };
      entries.push({ key: `${id}.${path.join(".")}`, path: path.join("."), original: { en: node, hi: read("hi"), mr: read("mr") } });
    } else if (Array.isArray(node)) {
      node.forEach((item, index) => walk(item, [...path, String(index)]));
    } else if (node && typeof node === "object" && Object.getPrototypeOf(node) === Object.prototype) {
      for (const [key, item] of Object.entries(node)) walk(item, [...path, key]);
    }
  };
  walk(messages.en, []);
  return entries;
}
