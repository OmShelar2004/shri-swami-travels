import type { SupabaseClient } from "@supabase/supabase-js";
import { expireStaleBookings } from "./expire-stale-bookings";
import type { PolicyDocument } from "@/features/policies/policy-model";
import { addDays, indiaToday } from "./travel-date";
import { getBalanceDueAt, isAdvancePaymentAvailable, isFullPaymentAvailable } from "./pricing";

export type PublicDeparture = {
  departureId: string;
  departureAt: string;
  returnAt: string | null;
  pickupInformation: string | null;
  seatsAvailable: number;
  adultPricePaise: number;
  childPricePaise: number | null;
  /** Published policy in force for this date; null means online booking is not open for it yet. */
  policyVersionId: string | null;
  fullPaymentAvailable: boolean;
  advancePaymentPercent: number | null;
  advanceAvailable: boolean;
  balanceDueAt: string | null;
  holdDurationMinutes: number | null;
};

/** Booking on the customer's own date at the admin's price; null when the tour has no online price. */
export type PublicOwnDate = {
  adultPricePaise: number;
  childPricePaise: number | null;
  maxTravellers: number;
  /** First and last dates a customer may choose (YYYY-MM-DD, India time). */
  earliestDate: string;
  latestDate: string;
  policyVersionId: string | null;
  fullPaymentAvailable: boolean;
  advanceEnabled: boolean;
  advancePaymentPercent: number | null;
  /** Advance is not offered for trips starting within this many days. */
  fullPaymentRequiredWithinDays: number | null;
  balanceDueDaysBeforeDeparture: number | null;
  holdDurationMinutes: number | null;
};

export type PublicDepartureList = {
  departures: PublicDeparture[];
  ownDate: PublicOwnDate | null;
  /** Each policy document once, keyed by version id (several dates usually share one). */
  policies: Record<string, PolicyDocument>;
};

type DepartureRow = {
  id: string;
  departure_at: string;
  return_at: string | null;
  booking_cutoff_at: string | null;
  pickup_information: string | null;
};
type InventoryRow = { departure_id: string; total_seats: number; held_seats: number; confirmed_seats: number };
type RuleRow = { departure_id: string | null; adult_price_paise: number; child_price_paise: number | null };
type PolicyRow = { departure_id: string; policy_version_id: string; document: PolicyDocument };

/** Pure: combines trusted rows into what the booking page may show. Departures without inventory or price are hidden. */
export function toPublicDepartures(input: {
  departures: DepartureRow[];
  inventory: InventoryRow[];
  rules: RuleRow[];
  policies: PolicyRow[];
  now: Date;
}): PublicDepartureList {
  const defaultRule = input.rules.find((rule) => rule.departure_id === null);
  const policies: Record<string, PolicyDocument> = {};
  const departures = input.departures.flatMap((departure): PublicDeparture[] => {
    const departureAt = new Date(departure.departure_at);
    const cutoff = departure.booking_cutoff_at ? new Date(departure.booking_cutoff_at) : departureAt;
    if (cutoff.getTime() <= input.now.getTime()) return [];
    const inventory = input.inventory.find((row) => row.departure_id === departure.id);
    const rule = input.rules.find((candidate) => candidate.departure_id === departure.id) ?? defaultRule;
    if (!inventory || !rule) return [];
    const seatsAvailable = Number(inventory.total_seats) - Number(inventory.held_seats) - Number(inventory.confirmed_seats);
    const policy = input.policies.find((row) => row.departure_id === departure.id) ?? null;
    if (policy) policies[policy.policy_version_id] = policy.document;
    const payment = policy?.document.payment ?? null;
    return [{
      departureId: departure.id,
      departureAt: departure.departure_at,
      returnAt: departure.return_at,
      pickupInformation: departure.pickup_information,
      seatsAvailable: Math.max(0, seatsAvailable),
      adultPricePaise: Number(rule.adult_price_paise),
      childPricePaise: rule.child_price_paise === null ? null : Number(rule.child_price_paise),
      policyVersionId: policy?.policy_version_id ?? null,
      fullPaymentAvailable: payment ? isFullPaymentAvailable(payment) : false,
      advancePaymentPercent: payment?.advancePaymentPercent ?? null,
      advanceAvailable: payment ? isAdvancePaymentAvailable(departureAt, input.now, payment) : false,
      balanceDueAt: payment ? getBalanceDueAt(departureAt, payment.balanceDueDaysBeforeDeparture).toISOString() : null,
      holdDurationMinutes: payment?.holdDurationMinutes ?? null,
    }];
  });
  return { departures, policies, ownDate: null };
}


/** Pure: the "choose your own date" option, from the admin's price row and the policy in force. */
export function toPublicOwnDate(input: {
  settings: { adult_price_paise: number; child_price_paise: number | null; min_notice_days: number; max_travellers: number } | null;
  policy: { policy_version_id: string; document: PolicyDocument } | null;
  today: string;
}): PublicOwnDate | null {
  const { settings, policy } = input;
  if (!settings) return null;
  const payment = policy?.document.payment ?? null;
  return {
    adultPricePaise: Number(settings.adult_price_paise),
    childPricePaise: settings.child_price_paise === null ? null : Number(settings.child_price_paise),
    maxTravellers: settings.max_travellers,
    earliestDate: addDays(input.today, settings.min_notice_days),
    latestDate: addDays(input.today, 365),
    policyVersionId: policy?.policy_version_id ?? null,
    fullPaymentAvailable: payment ? isFullPaymentAvailable(payment) : false,
    advanceEnabled: Boolean(payment?.advancePaymentEnabled),
    advancePaymentPercent: payment?.advancePaymentPercent ?? null,
    fullPaymentRequiredWithinDays: payment?.fullPaymentRequiredWithinDays ?? null,
    balanceDueDaysBeforeDeparture: payment?.balanceDueDaysBeforeDeparture ?? null,
    holdDurationMinutes: payment?.holdDurationMinutes ?? null,
  };
}

/** True when Supabase says a table or column does not exist (migration not applied yet). */
function isMissingSchema(error: { code?: string }) {
  return error.code === "42P01" || error.code === "42703" || error.code === "PGRST205" || error.code === "PGRST204";
}

/** Reads open departures and the own-date option for a tour with the service-role client. Server-only. */
export async function listOpenDepartures(admin: SupabaseClient, packageSlug: string, now = new Date()): Promise<PublicDepartureList> {
  const [{ data: tourPackage, error }, { data: settings, error: settingsError }] = await Promise.all([
    admin.from("tour_packages").select("id").eq("slug", packageSlug).eq("is_published", true).is("archived_at", null).maybeSingle(),
    admin.from("tour_booking_settings")
      .select("adult_price_paise, child_price_paise, min_notice_days, max_travellers")
      .eq("slug", packageSlug).eq("is_enabled", true).maybeSingle(),
  ]);
  if (error) throw error;
  // Before the customer-date migration runs, the settings table and column do not exist yet:
  // keep showing the owner's group dates instead of failing the whole page.
  const ownDateReady = !settingsError || !isMissingSchema(settingsError);
  if (settingsError && ownDateReady) throw settingsError;

  const policies: Record<string, PolicyDocument> = {};
  let ownDate: PublicOwnDate | null = null;
  if (settings) {
    const { data: policyRows, error: policyError } = await admin.rpc("resolve_policy_version", {
      p_package_id: tourPackage?.id ?? null,
      p_departure_id: null,
    });
    if (policyError) throw policyError;
    const policy = (Array.isArray(policyRows) ? policyRows[0] : policyRows) as { policy_version_id: string; document: PolicyDocument } | null;
    if (policy) policies[policy.policy_version_id] = policy.document;
    const today = indiaToday(now);
    ownDate = toPublicOwnDate({ settings, policy: policy ?? null, today });
  }
  if (!tourPackage) return { departures: [], policies, ownDate };

  // Free seats from lapsed holds first, so "seats left" is not understated.
  await expireStaleBookings(admin);

  const nowIso = now.toISOString();
  let departureQuery = admin
    .from("package_departures")
    .select("id, departure_at, return_at, booking_cutoff_at, pickup_information")
    .eq("package_id", tourPackage.id)
    .eq("departure_status", "OPEN")
    .eq("is_bookable", true);
  // Dates made for one customer's own booking are private.
  if (ownDateReady) departureQuery = departureQuery.eq("is_customer_date", false);
  const { data: departures, error: departuresError } = await departureQuery
    .gt("departure_at", nowIso)
    .order("departure_at", { ascending: true })
    .limit(50);
  if (departuresError) throw departuresError;
  if (!departures?.length) return { departures: [], policies, ownDate };

  const ids = departures.map((departure) => departure.id);
  const [
    { data: inventory, error: inventoryError },
    { data: rules, error: rulesError },
    { data: departurePolicies, error: policiesError },
  ] = await Promise.all([
    admin.from("departure_inventory").select("departure_id, total_seats, held_seats, confirmed_seats").in("departure_id", ids),
    admin
      .from("package_pricing_rules")
      .select("departure_id, adult_price_paise, child_price_paise")
      .eq("package_id", tourPackage.id)
      .eq("is_active", true)
      .lte("valid_from", nowIso)
      .or(`valid_to.is.null,valid_to.gt.${nowIso}`),
    admin.rpc("resolve_departure_policies", { p_departure_ids: ids, p_at: nowIso }),
  ]);
  if (inventoryError) throw inventoryError;
  if (rulesError) throw rulesError;
  if (policiesError) throw policiesError;

  const list = toPublicDepartures({
    departures,
    inventory: inventory ?? [],
    rules: rules ?? [],
    policies: (departurePolicies ?? []) as PolicyRow[],
    now,
  });
  return { departures: list.departures, policies: { ...policies, ...list.policies }, ownDate };
}
