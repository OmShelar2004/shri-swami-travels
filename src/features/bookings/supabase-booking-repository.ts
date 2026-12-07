import type { SupabaseClient } from "@supabase/supabase-js";
import { BookingError, bookingErrorFromDatabaseMessage } from "./booking-errors";
import type { BookingRepository, CustomerBooking, DepartureForBooking } from "./booking-service";
import { expireStaleBookings } from "./expire-stale-bookings";
import type { BookingPaymentStatus, BookingStatus } from "./booking-status";
import type { PaymentPlan } from "./pricing";

const CUSTOMER_BOOKING_COLUMNS = [
  "booking_code",
  "status",
  "payment_status",
  "payment_plan",
  "package_snapshot",
  "departure_snapshot",
  "traveller_count",
  "pickup_location",
  "total_amount_paise",
  "initial_amount_due_paise",
  "balance_amount_due_paise",
  "amount_paid_paise",
  "outstanding_amount_paise",
  "balance_due_at",
  "hold_expires_at",
  "created_at",
  "updated_at",
  "booking_travellers(traveller_type, full_name, age)",
].join(", ");

type BookingRow = {
  booking_code: string;
  status: BookingStatus;
  payment_status: BookingPaymentStatus;
  payment_plan: PaymentPlan;
  package_snapshot: { title?: string; slug?: string } | null;
  departure_snapshot: { departureAt?: string } | null;
  traveller_count: number;
  pickup_location: string | null;
  total_amount_paise: number;
  initial_amount_due_paise: number;
  balance_amount_due_paise: number;
  amount_paid_paise: number;
  outstanding_amount_paise: number;
  balance_due_at: string | null;
  hold_expires_at: string | null;
  created_at: string;
  updated_at: string;
  booking_travellers: { traveller_type: "ADULT" | "CHILD"; full_name: string; age: number | null }[] | null;
};

function toCustomerBooking(row: BookingRow): CustomerBooking {
  return {
    reference: row.booking_code,
    status: row.status,
    paymentStatus: row.payment_status,
    paymentPlan: row.payment_plan,
    packageTitle: row.package_snapshot?.title ?? null,
    packageSlug: row.package_snapshot?.slug ?? null,
    departureAt: row.departure_snapshot?.departureAt ?? null,
    travellerCount: row.traveller_count,
    pickupLocation: row.pickup_location ?? null,
    travellers: (row.booking_travellers ?? []).map((traveller) => ({
      type: traveller.traveller_type,
      fullName: traveller.full_name,
      age: traveller.age,
    })),
    currency: "INR",
    totalAmountPaise: Number(row.total_amount_paise),
    initialAmountDuePaise: Number(row.initial_amount_due_paise),
    balanceAmountDuePaise: Number(row.balance_amount_due_paise),
    amountPaidPaise: Number(row.amount_paid_paise),
    outstandingAmountPaise: Number(row.outstanding_amount_paise),
    balanceDueAt: row.balance_due_at,
    holdExpiresAt: row.hold_expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Server-only. Never import into client components.
 *
 * @param admin  Service-role client: used only for trusted reads of pricing/departures
 *               and the `create_customer_booking` database function.
 * @param customer Session client carrying the customer's JWT: every customer read goes
 *               through Row Level Security *and* an explicit customer_id filter.
 */
export function createSupabaseBookingRepository(clients: {
  admin: SupabaseClient;
  customer: SupabaseClient;
}): BookingRepository {
  const { admin, customer } = clients;

  return {
    async findIdempotentRequest(idempotencyKey) {
      const { data, error } = await admin
        .from("bookings")
        .select("customer_id, request_fingerprint")
        .eq("idempotency_key", idempotencyKey)
        .maybeSingle();
      if (error) throw new BookingError("UNAVAILABLE");
      return data ? { customerId: data.customer_id, requestFingerprint: data.request_fingerprint } : null;
    },

    async findDepartureForBooking(departureId): Promise<DepartureForBooking | null> {
      const { data: departure, error } = await admin
        .from("package_departures")
        .select("id, package_id, departure_at, booking_cutoff_at, departure_status, is_bookable, updated_at, tour_packages(is_published, archived_at, updated_at)")
        .eq("id", departureId)
        .maybeSingle();
      if (error) throw new BookingError("UNAVAILABLE");
      if (!departure) return null;

      const tourPackage = (Array.isArray(departure.tour_packages) ? departure.tour_packages[0] : departure.tour_packages) as
        | { is_published: boolean; archived_at: string | null; updated_at: string }
        | null;
      const nowIso = new Date().toISOString();
      const { data: rules, error: rulesError } = await admin
        .from("package_pricing_rules")
        .select("id, departure_id, adult_price_paise, child_price_paise, advance_payment_percent, full_payment_window_days, hold_duration_minutes, updated_at")
        .eq("package_id", departure.package_id)
        .eq("is_active", true)
        .lte("valid_from", nowIso)
        .or(`valid_to.is.null,valid_to.gt.${nowIso}`)
        .or(`departure_id.is.null,departure_id.eq.${departure.id}`);
      if (rulesError) throw new BookingError("UNAVAILABLE");

      // A departure-specific rule overrides the package default.
      const rule = rules?.find((candidate) => candidate.departure_id === departure.id)
        ?? rules?.find((candidate) => candidate.departure_id === null)
        ?? null;

      return {
        departureId: departure.id,
        departureAt: new Date(departure.departure_at),
        bookingCutoffAt: departure.booking_cutoff_at ? new Date(departure.booking_cutoff_at) : null,
        departureStatus: departure.departure_status,
        isBookable: departure.is_bookable,
        departureUpdatedAt: departure.updated_at,
        packageIsPublished: Boolean(tourPackage?.is_published && !tourPackage.archived_at),
        packageUpdatedAt: tourPackage?.updated_at ?? "",
        pricingRule: rule && {
          id: rule.id,
          adultPricePaise: Number(rule.adult_price_paise),
          childPricePaise: rule.child_price_paise === null ? null : Number(rule.child_price_paise),
          advancePaymentPercent: rule.advance_payment_percent,
          fullPaymentWindowDays: rule.full_payment_window_days,
          holdDurationMinutes: rule.hold_duration_minutes,
          updatedAt: rule.updated_at,
        },
      };
    },

    async createBooking(input) {
      const { data, error } = await admin.rpc("create_customer_booking", {
        p_customer_id: input.customerId,
        p_departure_id: input.departureId,
        p_idempotency_key: input.idempotencyKey,
        p_request_fingerprint: input.requestFingerprint,
        p_contact: input.contact,
        p_travellers: input.travellers,
        p_quote: input.quote ?? {},
      });
      if (error) throw bookingErrorFromDatabaseMessage(error.message);
      const row = (Array.isArray(data) ? data[0] : data) as
        | { result_booking_code: string; result_status: BookingStatus; result_replayed: boolean }
        | undefined;
      if (!row) throw new BookingError("UNAVAILABLE");
      return { bookingReference: row.result_booking_code, status: row.result_status, replayed: row.result_replayed };
    },

    async listCustomerBookings(customerId) {
      // Lapsed unpaid bookings should show as EXPIRED, not "Awaiting payment".
      await expireStaleBookings(admin);
      const { data, error } = await customer
        .from("bookings")
        .select(CUSTOMER_BOOKING_COLUMNS)
        .eq("customer_id", customerId)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw new BookingError("UNAVAILABLE");
      return ((data ?? []) as unknown as BookingRow[]).map(toCustomerBooking);
    },

    async findCustomerBooking(customerId, reference) {
      await expireStaleBookings(admin);
      const { data, error } = await customer
        .from("bookings")
        .select(CUSTOMER_BOOKING_COLUMNS)
        .eq("customer_id", customerId)
        .eq("booking_code", reference)
        .maybeSingle();
      if (error) throw new BookingError("UNAVAILABLE");
      return data ? toCustomerBooking(data as unknown as BookingRow) : null;
    },
  };
}
