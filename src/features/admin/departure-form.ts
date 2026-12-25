import { parseIstDateTimeLocal, parseRupeesToPaise } from "@/features/policies/policy-model";

/** Pure: checks the "add a group date" form. The database checks the same limits again. */

export type NewDeparture = {
  slug: string;
  departureAt: string;
  returnAt: string | null;
  bookingCutoffAt: string | null;
  totalSeats: number;
  adultPricePaise: number;
  childPricePaise: number | null;
  pickupInformation: string | null;
};

const MAX_PRICE_PAISE = 100_000_000;
const MAX_DAYS_AHEAD = 730;

export function parseDepartureForm(formData: FormData, now: Date): { departure: NewDeparture } | { errors: string[] } {
  const errors: string[] = [];
  const text = (key: string) => String(formData.get(key) ?? "").trim();

  const slug = text("slug");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) errors.push("Choose a tour.");

  const departureAt = parseIstDateTimeLocal(formData.get("departureAt"));
  const departureMs = departureAt ? Date.parse(departureAt) : null;
  if (departureMs === null) errors.push("Enter the departure date and time.");
  else if (departureMs <= now.getTime()) errors.push("The departure must be in the future.");
  else if (departureMs > now.getTime() + MAX_DAYS_AHEAD * 86_400_000) errors.push("The departure is more than two years away. Check the year.");

  const returnAt = parseIstDateTimeLocal(formData.get("returnAt"));
  if (returnAt === undefined) errors.push("Check the return date and time.");
  else if (returnAt && departureMs !== null && Date.parse(returnAt) <= departureMs) errors.push("The return must be after the departure.");

  const bookingCutoffAt = parseIstDateTimeLocal(formData.get("bookingCutoffAt"));
  if (bookingCutoffAt === undefined) errors.push("Check when bookings close.");
  else if (bookingCutoffAt) {
    if (Date.parse(bookingCutoffAt) <= now.getTime()) errors.push("The time when bookings close must be in the future.");
    if (departureMs !== null && Date.parse(bookingCutoffAt) > departureMs) errors.push("Bookings must close before the departure.");
  }

  const seats = text("totalSeats");
  const totalSeats = /^\d{1,3}$/.test(seats) ? Number(seats) : 0;
  if (totalSeats < 1 || totalSeats > 500) errors.push("Enter the number of seats, from 1 to 500.");

  const adultPricePaise = parseRupeesToPaise(formData.get("adultRupees"));
  if (adultPricePaise === null || adultPricePaise < 100 || adultPricePaise > MAX_PRICE_PAISE) {
    errors.push("Enter the price per adult in rupees, e.g. 12500.");
  }
  const childPricePaise = text("childRupees") === "" ? null : parseRupeesToPaise(formData.get("childRupees"));
  if (text("childRupees") !== "" && (childPricePaise === null || childPricePaise > MAX_PRICE_PAISE)) {
    errors.push("Enter the price per child in rupees, or leave it empty.");
  }

  const pickupInformation = text("pickupInformation") || null;
  if (pickupInformation && pickupInformation.length > 500) errors.push("Keep the pickup details under 500 characters.");

  if (errors.length || !departureAt || adultPricePaise === null) return { errors };
  return {
    departure: {
      slug, departureAt, returnAt: returnAt ?? null, bookingCutoffAt: bookingCutoffAt ?? null,
      totalSeats, adultPricePaise, childPricePaise, pickupInformation,
    },
  };
}

const messages: Record<string, string> = {
  SST_FORBIDDEN: "Your admin role does not allow this action.",
  SST_INVALID_REQUEST: "Some values are not valid. Please check the form.",
  SST_INVALID_DEPARTURE_DATES: "Check the dates: the departure must be in the future, the return after it, and bookings must close before it.",
  SST_TOUR_NOT_AVAILABLE: "This tour is switched off in the booking system, so dates cannot be added to it.",
  SST_DEPARTURE_EXISTS: "This tour already has a group date at that time. Nothing was added.",
  SST_DEPARTURE_NOT_FOUND: "This date cannot be changed. Reload the page.",
};

export function departureErrorMessage(error: { code?: string; message?: string }): string {
  // PostgREST: the function does not exist, so the migration has not been applied yet.
  if (error.code === "PGRST202") {
    return "Changing dates needs a one-time database setup first. For the developer: run "
      + "supabase/migrations/20261225120000_admin_group_departures.sql in Supabase.";
  }
  const code = /SST_[A-Z_]+/.exec(error.message ?? "")?.[0];
  return (code && messages[code]) || "Something went wrong. Nothing was changed. Please try again.";
}
