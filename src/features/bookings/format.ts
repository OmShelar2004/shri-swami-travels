const HUNDRED = BigInt(100);
const ZERO = BigInt(0);
const rupeeFormatter = new Intl.NumberFormat("en-IN");
const istDateTime = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
const istDate = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" });

/** Formats integer paise as rupees without floating-point arithmetic, e.g. 12345050 → "₹1,23,450.50". */
export function formatInr(paise: number): string {
  if (!Number.isSafeInteger(paise)) return "—";
  const value = BigInt(Math.abs(paise));
  const rupees = rupeeFormatter.format(value / HUNDRED);
  const remainder = value % HUNDRED;
  const fraction = remainder === ZERO ? "" : `.${remainder.toString().padStart(2, "0")}`;
  return `${paise < 0 ? "-" : ""}₹${rupees}${fraction}`;
}

export function formatIstDateTime(iso: string | null | undefined) {
  return iso ? `${istDateTime.format(new Date(iso))} IST` : "—";
}

export function formatIstDate(iso: string | null | undefined) {
  return iso ? istDate.format(new Date(iso)) : "—";
}
