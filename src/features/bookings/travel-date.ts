/** Travel-date helpers shared by the booking page and the server (India has no daylight saving). */

/** The travel date as the instant the tour starts: 7:00 in India on that day. */
export function travelDateStart(travelDate: string): Date {
  return new Date(`${travelDate}T07:00:00+05:30`);
}

/** Today's date in India, as YYYY-MM-DD. */
export function indiaToday(now: Date): string {
  return new Date(now.getTime() + 330 * 60 * 1000).toISOString().slice(0, 10);
}

/** Days from one YYYY-MM-DD date to another. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / (24 * 60 * 60 * 1000));
}

/** A YYYY-MM-DD date plus some days. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}
