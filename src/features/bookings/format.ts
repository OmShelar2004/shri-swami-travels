const HUNDRED = BigInt(100);
const ZERO = BigInt(0);
const rupeeFormatter = new Intl.NumberFormat("en-IN");
type DateLanguage = "en" | "hi" | "mr";
// Hindi and Marathi month names, with ordinary 0-9 digits like the rest of the site.
const locales: Record<DateLanguage, string> = { en: "en-IN", hi: "hi-IN-u-nu-latn", mr: "mr-IN-u-nu-latn" };
const istDateTime = Object.fromEntries(
  Object.entries(locales).map(([language, locale]) => [language, new Intl.DateTimeFormat(locale, { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })]),
) as Record<DateLanguage, Intl.DateTimeFormat>;
const istDate = Object.fromEntries(
  Object.entries(locales).map(([language, locale]) => [language, new Intl.DateTimeFormat(locale, { timeZone: "Asia/Kolkata", dateStyle: "medium" })]),
) as Record<DateLanguage, Intl.DateTimeFormat>;

const istTime = Object.fromEntries(
  Object.entries(locales).map(([language, locale]) => [language, new Intl.DateTimeFormat(locale, { timeZone: "Asia/Kolkata", timeStyle: "short" })]),
) as Record<DateLanguage, Intl.DateTimeFormat>;

/** Formats integer paise as rupees without floating-point arithmetic, e.g. 12345050 → "₹1,23,450.50". */
export function formatInr(paise: number): string {
  if (!Number.isSafeInteger(paise)) return "—";
  const value = BigInt(Math.abs(paise));
  const rupees = rupeeFormatter.format(value / HUNDRED);
  const remainder = value % HUNDRED;
  const fraction = remainder === ZERO ? "" : `.${remainder.toString().padStart(2, "0")}`;
  return `${paise < 0 ? "-" : ""}₹${rupees}${fraction}`;
}

export function formatIstDateTime(iso: string | null | undefined, language: DateLanguage = "en") {
  return iso ? `${istDateTime[language].format(new Date(iso))} IST` : "—";
}

export function formatIstDate(iso: string | null | undefined, language: DateLanguage = "en") {
  return iso ? istDate[language].format(new Date(iso)) : "—";
}

export function formatIstTime(iso: string | null | undefined, language: DateLanguage = "en") {
  return iso ? `${istTime[language].format(new Date(iso))} IST` : "—";
}
