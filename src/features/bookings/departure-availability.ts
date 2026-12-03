import type { SupabaseClient } from "@supabase/supabase-js";
import { expireStaleBookings } from "./expire-stale-bookings";
import type { PolicyDocument } from "@/features/policies/policy-model";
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

export type PublicDepartureList = {
  departures: PublicDeparture[];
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
  return { departures, policies };
}

/** Reads open departures for a published package with the service-role client. Server-only. */
export async function listOpenDepartures(admin: SupabaseClient, packageSlug: string, now = new Date()): Promise<PublicDepartureList> {
  const { data: tourPackage, error } = await admin
    .from("tour_packages")
    .select("id")
    .eq("slug", packageSlug)
    .eq("is_published", true)
    .is("archived_at", null)
    .maybeSingle();
  if (error) throw error;
  if (!tourPackage) return { departures: [], policies: {} };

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
  if (!departures?.length) return { departures: [], policies: {} };

  const ids = departures.map((departure) => departure.id);
  const [
    { data: inventory, error: inventoryError },
    { data: rules, error: rulesError },
    { data: policies, error: policiesError },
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

  return toPublicDepartures({
    departures,
    inventory: inventory ?? [],
    rules: rules ?? [],
    policies: (policies ?? []) as PolicyRow[],
    now,
  });
}
