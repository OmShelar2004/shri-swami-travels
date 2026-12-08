const PLAIN_WORDS: Record<string, string> = {
  eyebrow: "small label",
  desc: "description",
  cta: "button",
  btn: "button",
  intro: "intro text",
  alt: "photo description",
  aria: "screen-reader",
  nav: "menu",
  hero: "top banner",
  faq: "FAQ",
  faqs: "FAQs",
  seo: "Google",
  meta: "Google",
  url: "link",
  href: "link",
};
const plain = (words: string) => words.split(" ").map((word) => PLAIN_WORDS[word] ?? word).join(" ");

/**
 * Turns a text key path into words an admin can read:
 * "whyUs.items.0.title" → "Why us › Item 1 › Title".
 */
export function readableTextPath(path: string) {
  const parts = path.split(".");
  const words: string[] = [];
  parts.forEach((part, index) => {
    if (/^\d+$/.test(part)) return;
    const spaced = plain(part.replace(/([a-z])([A-Z0-9])/g, "$1 $2").toLowerCase());
    const next = parts[index + 1];
    if (next !== undefined && /^\d+$/.test(next)) {
      const single = spaced.length > 3 && spaced.endsWith("s") ? spaced.slice(0, -1) : spaced;
      words.push(`${single} ${Number(next) + 1}`);
    } else {
      words.push(spaced);
    }
  });
  if (/^\d+$/.test(parts[0] ?? "")) words.unshift(`item ${Number(parts[0]) + 1}`);
  return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" › ").replace(/\s+/g, " ");
}
