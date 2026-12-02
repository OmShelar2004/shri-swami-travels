import type { SupabaseClient } from "@supabase/supabase-js";
import { expireStaleBookings } from "./expire-stale-bookings";
import { isAdvancePaymentAvailable, getBalanceDueAt } from "./pricing";

export type PublicDeparture = {
  departureId: string;
  departureAt: string;
  returnAt: string | null;
  pickupInformation: string | null;
  seatsAvailable: number;
  adultPricePaise: number;
  childPricePaise: number | null;
  advancePaymentPercent: number;
  advanceAvailable: boolean;
  balanceDueAt: string;
};

type DepartureRow = {
  id: string;
  departure_at: string;
  return_at: string | null;
  booking_cutoff_at: string | null;
  pickup_information: string | null;
};
type InventoryRow = { departure_id: string; total_seats: number; held_seats: number; confirmed_seats: number };
type RuleRow = {
  departure_id: string | null;
  adult_price_paise: number;
  child_price_paise: number | null;
  advance_payment_percent: number;
  full_payment_window_days: number;
};

/** Pure: combines trusted rows into what the booking page may show. Departures without inventory or price are hidden. */
export function toPublicDepartures(input: {
  departures: DepartureRow[];
  inventory: InventoryRow[];
  rules: RuleRow[];
  now: Date;
}): PublicDeparture[] {
  const defaultRule = input.rules.find((rule) => rule.departure_id === null);
  return input.departures.flatMap((departure) => {
    const departureAt = new Date(departure.departure_at);
    const cutoff = departure.booking_cutoff_at ? new Date(departure.booking_cutoff_at) : departureAt;
    if (cutoff.getTime() <= input.now.getTime()) return [];
    const inventory = input.inventory.find((row) => row.departure_id === departure.id);
    const rule = input.rules.find((candidate) => candidate.departure_id === departure.id) ?? defaultRule;
    if (!inventory || !rule) return [];
    const seatsAvailable = Number(inventory.total_seats) - Number(inventory.held_seats) - Number(inventory.confirmed_seats);
    return [{
      departureId: departure.id,
      departureAt: departure.departure_at,
      returnAt: departure.return_at,
      pickupInformation: departure.pickup_information,
      seatsAvailable: Math.max(0, seatsAvailable),
      adultPricePaise: Number(rule.adult_price_paise),
      childPricePaise: rule.child_price_paise === null ? null : Number(rule.child_price_paise),
      advancePaymentPercent: rule.advance_payment_percent,
      advanceAvailable: isAdvancePaymentAvailable(departureAt, input.now, rule.full_payment_window_days),
      balanceDueAt: getBalanceDueAt(departureAt, rule.full_payment_window_days).toISOString(),
    }];
  });
}

/** Reads open departures for a published package with the service-role client. Server-only. */
export async function listOpenDepartures(admin: SupabaseClient, packageSlug: string, now = new Date()) {
  const { data: tourPackage, error } = await admin
    .from("tour_packages")
    .select("id")
    .eq("slug", packageSlug)
    .eq("is_published", true)
    .is("archived_at", null)
    .maybeSingle();
  if (error) throw error;
  if (!tourPackage) return [];

  // Free seats from lapsed holds first, so "seats left" is not understated.
  await expireStaleBookings(admin);

  const nowIso = now.toISOString();
  const { data: departures, error: departuresError } = await admin
    .from("package_departures")
    .select("id, departure_at, return_at, booking_cutoff_at, pickup_information")
    .eq("package_id", tourPackage.id)
    .eq("departure_status", "OPEN")
    .eq("is_bookable", true)
    .gt("departure_at", nowIso)
    .order("departure_at", { ascending: true })
    .limit(50);
  if (departuresError) throw departuresError;
  if (!departures?.length) return [];

  const ids = departures.map((departure) => departure.id);
  const [{ data: inventory, error: inventoryError }, { data: rules, error: rulesError }] = await Promise.all([
    admin.from("departure_inventory").select("departure_id, total_seats, held_seats, confirmed_seats").in("departure_id", ids),
    admin
      .from("package_pricing_rules")
      .select("departure_id, adult_price_paise, child_price_paise, advance_payment_percent, full_payment_window_days")
      .eq("package_id", tourPackage.id)
      .eq("is_active", true)
      .lte("valid_from", nowIso)
      .or(`valid_to.is.null,valid_to.gt.${nowIso}`),
  ]);
  if (inventoryError) throw inventoryError;
  if (rulesError) throw rulesError;

  return toPublicDepartures({ departures, inventory: inventory ?? [], rules: rules ?? [], now });
}
