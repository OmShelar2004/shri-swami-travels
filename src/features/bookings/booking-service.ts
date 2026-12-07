import { createHash } from "node:crypto";
import { BookingError } from "./booking-errors";
import { bookingRequestSchema, type BookingRequest, type TravellerDetails } from "./booking-schema";
import type { BookingPaymentStatus, BookingStatus } from "./booking-status";
import { calculateBookingQuote, type PaymentPlan, type PricingRule } from "./pricing";

export const BOOKING_REFERENCE_PATTERN = /^SST-[A-Z0-9]{8}$/;

/** Trusted departure data read by server code (service role). */
export type DepartureForBooking = {
  departureId: string;
  departureAt: Date;
  bookingCutoffAt: Date | null;
  departureStatus: string;
  isBookable: boolean;
  departureUpdatedAt: string;
  packageIsPublished: boolean;
  packageUpdatedAt: string;
  pricingRule: (PricingRule & { updatedAt: string }) | null;
};

export type CreateBookingRecordInput = {
  customerId: string;
  departureId: string;
  idempotencyKey: string;
  requestFingerprint: string;
  contact: {
    fullName: string;
    email: string;
    mobileNumber: string;
    pickupLocation?: string;
    specialRequirements?: string;
  };
  travellers: TravellerDetails[];
  /** Null only when replaying an existing request; the database returns the stored booking. */
  quote: {
    paymentPlan: PaymentPlan;
    pricingRuleId: string;
    pricingRuleUpdatedAt: string;
    departureUpdatedAt: string;
    packageUpdatedAt: string;
    totalAmountPaise: number;
    initialAmountDuePaise: number;
    balanceAmountDuePaise: number;
  } | null;
};

export type CreateBookingRecordResult = {
  bookingReference: string;
  status: BookingStatus;
  replayed: boolean;
};

/** Customer-safe view of a stored booking. Amounts come from the booking's own snapshot columns. */
export type CustomerBooking = {
  reference: string;
  status: BookingStatus;
  paymentStatus: BookingPaymentStatus;
  paymentPlan: PaymentPlan;
  packageTitle: string | null;
  /** Tour slug, used to show the tour photo and translated name. */
  packageSlug: string | null;
  departureAt: string | null;
  travellerCount: number;
  pickupLocation: string | null;
  travellers: { type: "ADULT" | "CHILD"; fullName: string; age: number | null }[];
  currency: "INR";
  totalAmountPaise: number;
  initialAmountDuePaise: number;
  balanceAmountDuePaise: number;
  amountPaidPaise: number;
  outstandingAmountPaise: number;
  balanceDueAt: string | null;
  holdExpiresAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export interface BookingRepository {
  /** Looks up an earlier request with this idempotency key, for any customer. */
  findIdempotentRequest(idempotencyKey: string): Promise<{ customerId: string | null; requestFingerprint: string | null } | null>;
  findDepartureForBooking(departureId: string): Promise<DepartureForBooking | null>;
  createBooking(input: CreateBookingRecordInput): Promise<CreateBookingRecordResult>;
  listCustomerBookings(customerId: string): Promise<CustomerBooking[]>;
  findCustomerBooking(customerId: string, reference: string): Promise<CustomerBooking | null>;
}

function requireCustomer(customerId: string | null): string {
  if (!customerId) throw new BookingError("UNAUTHENTICATED");
  return customerId;
}

/** Stable hash of everything that defines a booking request (not the idempotency key itself). */
export function fingerprintBookingRequest(request: BookingRequest): string {
  const canonical = JSON.stringify([
    request.departureId,
    request.paymentPlan,
    request.fullName,
    request.email.toLowerCase(),
    request.mobileNumber,
    request.adults,
    request.children,
    request.travellers.map((traveller) => [traveller.type, traveller.fullName, traveller.age ?? null]),
    request.pickupLocation ?? null,
    request.specialRequirements ?? null,
  ]);
  return createHash("sha256").update(canonical).digest("hex");
}

export async function createBooking(input: {
  repository: BookingRepository;
  customerId: string | null;
  body: unknown;
  now?: Date;
}): Promise<{ booking: CustomerBooking; replayed: boolean }> {
  const customerId = requireCustomer(input.customerId);
  const now = input.now ?? new Date();

  const parsed = bookingRequestSchema.safeParse(input.body);
  if (!parsed.success) throw new BookingError("INVALID_REQUEST");
  const request = parsed.data;

  const requestFingerprint = fingerprintBookingRequest(request);
  const record = {
    customerId,
    departureId: request.departureId,
    idempotencyKey: request.idempotencyKey,
    requestFingerprint,
    contact: {
      fullName: request.fullName,
      email: request.email,
      mobileNumber: request.mobileNumber,
      pickupLocation: request.pickupLocation,
      specialRequirements: request.specialRequirements,
    },
    travellers: request.travellers,
  };

  // A retried request must return the original booking even if seats, prices or
  // the 7-day window have changed since, so replays skip the new-booking checks.
  const earlier = await input.repository.findIdempotentRequest(request.idempotencyKey);
  if (earlier && (earlier.customerId !== customerId || earlier.requestFingerprint !== requestFingerprint)) {
    throw new BookingError("IDEMPOTENCY_CONFLICT");
  }

  const result = earlier
    ? await input.repository.createBooking({ ...record, quote: null })
    : await input.repository.createBooking({ ...record, quote: await quoteNewBooking(input.repository, request, now) });

  if (result.replayed && result.status === "EXPIRED") throw new BookingError("SEAT_HOLD_EXPIRED");

  const booking = await input.repository.findCustomerBooking(customerId, result.bookingReference);
  if (!booking) throw new BookingError("UNAVAILABLE");
  return { booking, replayed: result.replayed };
}

async function quoteNewBooking(repository: BookingRepository, request: BookingRequest, now: Date) {
  const departure = await repository.findDepartureForBooking(request.departureId);
  if (!departure) throw new BookingError("DEPARTURE_NOT_FOUND");
  if (!departure.packageIsPublished || departure.departureStatus !== "OPEN" || !departure.isBookable) {
    throw new BookingError("DEPARTURE_NOT_BOOKABLE");
  }
  const cutoff = departure.bookingCutoffAt ?? departure.departureAt;
  if (cutoff.getTime() <= now.getTime()) throw new BookingError("BOOKING_CLOSED");
  if (!departure.pricingRule) throw new BookingError("PRICING_UNAVAILABLE");

  const quote = calculateBookingQuote({
    rule: departure.pricingRule,
    adults: request.adults,
    children: request.children,
    departureAt: departure.departureAt,
    now,
    paymentPlan: request.paymentPlan,
  });

  // Seat availability is checked atomically by the database hold, not here.
  return {
    paymentPlan: quote.paymentPlan,
    pricingRuleId: departure.pricingRule.id,
    pricingRuleUpdatedAt: departure.pricingRule.updatedAt,
    departureUpdatedAt: departure.departureUpdatedAt,
    packageUpdatedAt: departure.packageUpdatedAt,
    totalAmountPaise: quote.totalAmountPaise,
    initialAmountDuePaise: quote.initialAmountDuePaise,
    balanceAmountDuePaise: quote.balanceAmountDuePaise,
  };
}

export async function listCustomerBookings(input: { repository: BookingRepository; customerId: string | null }) {
  return input.repository.listCustomerBookings(requireCustomer(input.customerId));
}

export async function getCustomerBooking(input: {
  repository: BookingRepository;
  customerId: string | null;
  reference: string;
}) {
  const customerId = requireCustomer(input.customerId);
  // Unknown, malformed and other customers' references all look identical to the caller.
  if (!BOOKING_REFERENCE_PATTERN.test(input.reference)) throw new BookingError("BOOKING_NOT_FOUND");
  const booking = await input.repository.findCustomerBooking(customerId, input.reference);
  if (!booking) throw new BookingError("BOOKING_NOT_FOUND");
  return booking;
}
