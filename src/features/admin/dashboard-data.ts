import type { SupabaseClient } from "@supabase/supabase-js";
import {
  BOOKINGS_PAGE_SIZE,
  OPEN_CANCELLATION_STATUSES,
  bookingSearchFilter,
  istDayStart,
  type BookingStatusFilter,
} from "./dashboard-model";

/**
 * Server-only reads for the admin dashboard. Every query runs with the admin's own session, so
 * Row Level Security decides what is visible (is_admin()). Nothing here writes.
 */

type One<T> = T | T[] | null;
const one = <T,>(value: One<T>): T | null => (Array.isArray(value) ? value[0] ?? null : value);
const num = (value: number | string | null | undefined) => Number(value ?? 0);

function failed(what: string): never {
  throw new Error(`${what} could not be loaded.`);
}

export type BookingRow = {
  reference: string;
  status: string;
  paymentStatus: string;
  paymentPlan: string;
  customerName: string;
  mobileNumber: string;
  email: string | null;
  packageTitle: string | null;
  departureAt: string | null;
  travellerCount: number;
  totalAmountPaise: number;
  amountPaidPaise: number;
  outstandingAmountPaise: number;
  holdExpiresAt: string | null;
  createdAt: string;
};

const BOOKING_LIST_COLUMNS = "booking_code, status, payment_status, payment_plan, full_name, mobile_number, email, "
  + "package_snapshot, departure_snapshot, traveller_count, total_amount_paise, amount_paid_paise, outstanding_amount_paise, "
  + "hold_expires_at, created_at";

type RawBooking = {
  booking_code: string; status: string; payment_status: string; payment_plan: string; full_name: string;
  mobile_number: string; email: string | null; package_snapshot: { title?: string } | null;
  departure_snapshot: { departureAt?: string } | null; traveller_count: number; total_amount_paise: number;
  amount_paid_paise: number; outstanding_amount_paise: number; hold_expires_at: string | null; created_at: string;
};

function toBookingRow(row: RawBooking): BookingRow {
  return {
    reference: row.booking_code,
    status: row.status,
    paymentStatus: row.payment_status,
    paymentPlan: row.payment_plan,
    customerName: row.full_name,
    mobileNumber: row.mobile_number,
    email: row.email,
    packageTitle: row.package_snapshot?.title ?? null,
    departureAt: row.departure_snapshot?.departureAt ?? null,
    travellerCount: num(row.traveller_count),
    totalAmountPaise: num(row.total_amount_paise),
    amountPaidPaise: num(row.amount_paid_paise),
    outstandingAmountPaise: num(row.outstanding_amount_paise),
    holdExpiresAt: row.hold_expires_at,
    createdAt: row.created_at,
  };
}

// Overview -----------------------------------------------------------------------------

export type Overview = {
  bookingsToday: number;
  bookingsThisWeek: number;
  activeHolds: number;
  confirmed: number;
  balanceDue: number;
  openCancellations: number;
  newEnquiries: number;
  newVehicleEnquiries: number;
  recentBookings: BookingRow[];
  upcomingDepartures: DepartureRow[];
};

export async function getOverview(supabase: SupabaseClient, now = new Date()): Promise<Overview> {
  const count = (query: PromiseLike<{ count: number | null; error: unknown }>) =>
    Promise.resolve(query).then(({ count: total, error }) => (error ? failed("Overview") : total ?? 0));
  const bookings = () => supabase.from("bookings").select("id", { count: "exact", head: true });
  const nowIso = now.toISOString();

  const [bookingsToday, bookingsThisWeek, activeHolds, confirmed, balanceDue, openCancellations, newEnquiries, newVehicleEnquiries, recent, upcoming] =
    await Promise.all([
      count(bookings().gte("created_at", istDayStart(now).toISOString())),
      count(bookings().gte("created_at", istDayStart(now, 6).toISOString())),
      count(bookings().eq("status", "PENDING_PAYMENT").gt("hold_expires_at", nowIso)),
      count(bookings().eq("status", "CONFIRMED")),
      count(bookings().eq("status", "BALANCE_PENDING")),
      count(supabase.from("cancellation_requests").select("id", { count: "exact", head: true }).in("status", [...OPEN_CANCELLATION_STATUSES])),
      count(supabase.from("customer_enquiries").select("id", { count: "exact", head: true }).eq("status", "NEW")),
      count(supabase.from("vehicle_rental_enquiries").select("id", { count: "exact", head: true }).eq("status", "NEW")),
      supabase.from("bookings").select(BOOKING_LIST_COLUMNS).order("created_at", { ascending: false }).limit(8),
      listDepartures(supabase, { now, limit: 6 }),
    ]);
  if (recent.error) failed("Recent bookings");

  return {
    bookingsToday, bookingsThisWeek, activeHolds, confirmed, balanceDue, openCancellations, newEnquiries, newVehicleEnquiries,
    recentBookings: ((recent.data ?? []) as unknown as RawBooking[]).map(toBookingRow),
    upcomingDepartures: upcoming,
  };
}

// Bookings -------------------------------------------------------------------------------

export async function listBookings(supabase: SupabaseClient, filters: {
  search: string | null;
  status: BookingStatusFilter | null;
  departureId: string | null;
  page: number;
}): Promise<{ bookings: BookingRow[]; total: number }> {
  let query = supabase.from("bookings").select(BOOKING_LIST_COLUMNS, { count: "exact" });
  if (filters.search) query = query.or(bookingSearchFilter(filters.search));
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.departureId) query = query.eq("departure_id", filters.departureId);
  const from = (filters.page - 1) * BOOKINGS_PAGE_SIZE;
  const { data, error, count } = await query.order("created_at", { ascending: false }).range(from, from + BOOKINGS_PAGE_SIZE - 1);
  if (error) failed("Bookings");
  return { bookings: ((data ?? []) as unknown as RawBooking[]).map(toBookingRow), total: count ?? 0 };
}

export type BookingDetail = BookingRow & {
  id: string;
  adults: number;
  children: number;
  pickupLocation: string | null;
  specialRequirements: string | null;
  initialAmountDuePaise: number;
  balanceAmountDuePaise: number;
  balanceDueAt: string | null;
  returnAt: string | null;
  departureId: string;
  travellers: { type: string; fullName: string; age: number | null }[];
  history: { at: string; from: string | null; to: string; reason: string | null }[];
  payments: { status: string; amountPaise: number; providerPaymentId: string | null; capturedAt: string | null; createdAt: string }[];
  cancellations: { id: string; status: string; initiatedBy: string; receivedAt: string }[];
  policy: { versionId: string; versionNumber: number; acceptedAt: string } | null;
};

export async function getBooking(supabase: SupabaseClient, reference: string): Promise<BookingDetail | null> {
  const { data, error } = await supabase.from("bookings")
    .select(`id, departure_id, adults, children, pickup_location, special_requirements, initial_amount_due_paise, balance_amount_due_paise, balance_due_at, ${BOOKING_LIST_COLUMNS}, `
      + "booking_travellers(traveller_type, full_name, age), "
      + "booking_status_history(created_at, previous_status, next_status, reason), "
      + "payments(status, amount_paise, provider_payment_id, captured_at, created_at), "
      + "cancellation_requests(id, status, initiated_by, request_received_at, created_at), "
      + "booking_policy_snapshots(policy_version_id, policy_version_number, accepted_at)")
    .eq("booking_code", reference)
    .maybeSingle();
  if (error) failed("Booking");
  if (!data) return null;

  const row = data as unknown as RawBooking & {
    id: string; departure_id: string; adults: number; children: number; pickup_location: string | null;
    special_requirements: string | null; initial_amount_due_paise: number; balance_amount_due_paise: number;
    balance_due_at: string | null;
    booking_travellers: { traveller_type: string; full_name: string; age: number | null }[] | null;
    booking_status_history: { created_at: string; previous_status: string | null; next_status: string; reason: string | null }[] | null;
    payments: { status: string; amount_paise: number; provider_payment_id: string | null; captured_at: string | null; created_at: string }[] | null;
    cancellation_requests: { id: string; status: string; initiated_by: string | null; request_received_at: string | null; created_at: string }[] | null;
    booking_policy_snapshots: One<{ policy_version_id: string; policy_version_number: number; accepted_at: string }>;
    departure_snapshot: { departureAt?: string; returnAt?: string } | null;
  };
  const snapshot = one(row.booking_policy_snapshots);
  const byDate = <T,>(items: T[] | null, key: (item: T) => string) => [...(items ?? [])].sort((a, b) => key(a).localeCompare(key(b)));

  return {
    ...toBookingRow(row),
    id: row.id,
    departureId: row.departure_id,
    adults: num(row.adults),
    children: num(row.children),
    pickupLocation: row.pickup_location,
    specialRequirements: row.special_requirements,
    initialAmountDuePaise: num(row.initial_amount_due_paise),
    balanceAmountDuePaise: num(row.balance_amount_due_paise),
    balanceDueAt: row.balance_due_at,
    returnAt: row.departure_snapshot?.returnAt ?? null,
    travellers: (row.booking_travellers ?? []).map((traveller) => ({ type: traveller.traveller_type, fullName: traveller.full_name, age: traveller.age })),
    history: byDate(row.booking_status_history, (entry) => entry.created_at)
      .map((entry) => ({ at: entry.created_at, from: entry.previous_status, to: entry.next_status, reason: entry.reason })),
    payments: byDate(row.payments, (payment) => payment.created_at).map((payment) => ({
      status: payment.status, amountPaise: num(payment.amount_paise), providerPaymentId: payment.provider_payment_id,
      capturedAt: payment.captured_at, createdAt: payment.created_at,
    })),
    cancellations: byDate(row.cancellation_requests, (request) => request.request_received_at ?? request.created_at).map((request) => ({
      id: request.id, status: request.status, initiatedBy: request.initiated_by ?? "CUSTOMER",
      receivedAt: request.request_received_at ?? request.created_at,
    })),
    policy: snapshot
      ? { versionId: snapshot.policy_version_id, versionNumber: snapshot.policy_version_number, acceptedAt: snapshot.accepted_at }
      : null,
  };
}

// Departures -----------------------------------------------------------------------------

export type DepartureRow = {
  id: string;
  packageTitle: string | null;
  departureAt: string;
  returnAt: string | null;
  status: string;
  isBookable: boolean;
  totalSeats: number | null;
  heldSeats: number;
  confirmedSeats: number;
  freeSeats: number | null;
  /** Made for one customer's own travel date (not a group date). */
  customerDate: boolean;
};

export async function listDepartures(supabase: SupabaseClient, options: { now?: Date; past?: boolean; limit?: number } = {}): Promise<DepartureRow[]> {
  const nowIso = (options.now ?? new Date()).toISOString();
  let query = supabase.from("package_departures")
    .select("*, tour_packages(title)");
  query = options.past
    ? query.lt("departure_at", nowIso).order("departure_at", { ascending: false })
    : query.gte("departure_at", nowIso).order("departure_at", { ascending: true });
  const { data: departures, error } = await query.limit(options.limit ?? 100);
  if (error) failed("Departures");
  if (!departures?.length) return [];

  const { data: inventory, error: inventoryError } = await supabase.from("departure_inventory")
    .select("departure_id, total_seats, held_seats, confirmed_seats")
    .in("departure_id", departures.map((departure) => departure.id));
  if (inventoryError) failed("Seat counts");

  return departures.map((departure) => {
    const seats = inventory?.find((row) => row.departure_id === departure.id);
    const total = seats ? num(seats.total_seats) : null;
    const held = num(seats?.held_seats);
    const confirmed = num(seats?.confirmed_seats);
    return {
      id: departure.id,
      packageTitle: one(departure.tour_packages as One<{ title: string }>)?.title ?? null,
      departureAt: departure.departure_at,
      returnAt: departure.return_at,
      status: departure.departure_status,
      isBookable: departure.is_bookable,
      totalSeats: total,
      heldSeats: held,
      confirmedSeats: confirmed,
      freeSeats: total === null ? null : Math.max(0, total - held - confirmed),
      customerDate: Boolean((departure as { is_customer_date?: boolean }).is_customer_date),
    };
  });
}

// Enquiries ------------------------------------------------------------------------------

export type EnquiryRow = { id: string; createdAt: string; status: string; name: string; mobile: string; email: string | null; about: string | null; message: string };

export async function listEnquiries(supabase: SupabaseClient): Promise<{ tours: EnquiryRow[]; vehicles: EnquiryRow[] }> {
  const [tours, vehicles] = await Promise.all([
    supabase.from("customer_enquiries")
      .select("id, created_at, status, full_name, mobile_number, email, message, tour_packages(title)")
      .order("created_at", { ascending: false }).limit(100),
    supabase.from("vehicle_rental_enquiries")
      .select("id, created_at, status, full_name, mobile_number, email, pickup_location, destination, travel_date, passenger_count, requirements, vehicles(name)")
      .order("created_at", { ascending: false }).limit(100),
  ]);
  if (tours.error || vehicles.error) failed("Enquiries");

  return {
    tours: (tours.data ?? []).map((row) => ({
      id: row.id, createdAt: row.created_at, status: row.status, name: row.full_name, mobile: row.mobile_number, email: row.email,
      about: one(row.tour_packages as One<{ title: string }>)?.title ?? null, message: row.message,
    })),
    vehicles: (vehicles.data ?? []).map((row) => ({
      id: row.id, createdAt: row.created_at, status: row.status, name: row.full_name, mobile: row.mobile_number, email: row.email,
      about: one(row.vehicles as One<{ name: string }>)?.name ?? null,
      message: [
        `${row.pickup_location} → ${row.destination}`,
        `Travel date: ${row.travel_date}`,
        `Passengers: ${row.passenger_count}`,
        row.requirements ? `Requirements: ${row.requirements}` : null,
      ].filter(Boolean).join("\n"),
    })),
  };
}
