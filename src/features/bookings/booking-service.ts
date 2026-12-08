import { createHash } from "node:crypto";
import { z } from "zod";
import type { PolicyDocument } from "@/features/policies/policy-model";
import { BookingError } from "./booking-errors";
import { bookingRequestSchema, type BookingRequest, type TravellerDetails } from "./booking-schema";
import type { BookingPaymentStatus, BookingStatus } from "./booking-status";
import { daysBetween, indiaToday, travelDateStart } from "./travel-date";
import { calculateBookingQuote, type PaymentPlan, type PaymentTerms, type PricingRule } from "./pricing";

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
  /** Published policy in force for this departure now (departure > package > global), or null if none. */
  policy: { versionId: string; payment: PaymentTerms } | null;
};

/** The admin's online price for a tour (customer chooses the date). Read by trusted server code. */
export type TourBookingSettings = {
  slug: string;
  isEnabled: boolean;
  adultPricePaise: number;
  childPricePaise: number | null;
  minNoticeDays: number;
  maxTravellers: number;
  updatedAt: string;
  /** Published policy in force for this tour now (package > global), or null if none. */
  policy: { versionId: string; payment: PaymentTerms } | null;
};

/** The tour as shown on the website, used to create the booking system's record of it. */
export type TourInfo = { slug: string; title: string; destination: string; summary: string };

export type CreateCustomerDateBookingInput = Omit<CreateBookingRecordInput, "departureId" | "quote"> & {
  tour: TourInfo;
  travelDate: string;
  quote: {
    paymentPlan: PaymentPlan;
    settingsUpdatedAt: string;
    policyVersionId: string;
    policyAccepted: true;
    totalAmountPaise: number;
    initialAmountDuePaise: number;
    balanceAmountDuePaise: number;
  } | null;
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
    policyVersionId: string;
    policyAccepted: true;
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

/** What a customer sees about the terms they accepted and any cancellation in progress. */
export type CustomerBookingTerms = {
  reference: string;
  status: BookingStatus;
  policy: PolicyDocument | null;
  acceptedAt: string | null;
  cancellation: {
    status: string;
    initiatedBy: "CUSTOMER" | "COMPANY";
    receivedAt: string;
    explanation: string | null;
    requiresManualReview: boolean;
    proposedRefundPaise: number | null;
    approvedRefundPaise: number | null;
  } | null;
  canRequestCancellation: boolean;
};

export const CANCELLABLE_STATUSES: readonly BookingStatus[] = ["CONFIRMED", "BALANCE_PENDING"];

export interface BookingRepository {
  /** Looks up an earlier request with this idempotency key, for any customer. */
  findIdempotentRequest(idempotencyKey: string): Promise<{ customerId: string | null; requestFingerprint: string | null } | null>;
  findDepartureForBooking(departureId: string): Promise<DepartureForBooking | null>;
  createBooking(input: CreateBookingRecordInput): Promise<CreateBookingRecordResult>;
  findTourBookingSettings(slug: string): Promise<TourBookingSettings | null>;
  createCustomerDateBooking(input: CreateCustomerDateBookingInput): Promise<CreateBookingRecordResult>;
  listCustomerBookings(customerId: string): Promise<CustomerBooking[]>;
  findCustomerBooking(customerId: string, reference: string): Promise<CustomerBooking | null>;
  /** Accepted policy snapshot and latest cancellation request, for the customer's own booking only. */
  findCustomerBookingTerms(customerId: string, reference: string): Promise<CustomerBookingTerms | null>;
  /** Runs as the customer (their JWT); the database checks ownership, status and duplicates. */
  requestCancellation(reference: string, reason: string): Promise<void>;
}

function requireCustomer(customerId: string | null): string {
  if (!customerId) throw new BookingError("UNAUTHENTICATED");
  return customerId;
}

/** Stable hash of everything that defines a booking request (not the idempotency key itself). */
export function fingerprintBookingRequest(request: BookingRequest): string {
  const canonical = JSON.stringify([
    request.departureId ?? null,
    request.packageSlug ?? null,
    request.travelDate ?? null,
    request.paymentPlan,
    request.payNowPaise ?? null,
    request.fullName,
    request.email.toLowerCase(),
    request.mobileNumber,
    request.adults,
    request.children,
    request.travellers.map((traveller) => [traveller.type, traveller.fullName, traveller.age ?? null]),
    request.pickupLocation ?? null,
    request.specialRequirements ?? null,
    request.policyVersionId,
  ]);
  return createHash("sha256").update(canonical).digest("hex");
}

export async function createBooking(input: {
  repository: BookingRepository;
  customerId: string | null;
  body: unknown;
  now?: Date;
  /** Looks up a tour shown on the website (needed for bookings on the customer's own date). */
  findTour?: (slug: string) => TourInfo | null | Promise<TourInfo | null>;
}): Promise<{ booking: CustomerBooking; replayed: boolean }> {
  const customerId = requireCustomer(input.customerId);
  const now = input.now ?? new Date();

  const parsed = bookingRequestSchema.safeParse(input.body);
  if (!parsed.success) throw new BookingError("INVALID_REQUEST");
  const request = parsed.data;
  if (request.policyAccepted !== true) throw new BookingError("POLICY_NOT_ACCEPTED");

  const requestFingerprint = fingerprintBookingRequest(request);
  const record = {
    customerId,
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

  let result: CreateBookingRecordResult;
  if (request.departureId) {
    const departureRecord = { ...record, departureId: request.departureId };
    result = earlier
      ? await input.repository.createBooking({ ...departureRecord, quote: null })
      : await input.repository.createBooking({ ...departureRecord, quote: await quoteNewBooking(input.repository, request, now) });
  } else {
    const tour = await input.findTour?.(request.packageSlug!);
    if (!tour) throw new BookingError("DEPARTURE_NOT_FOUND");
    const ownDateRecord = { ...record, tour, travelDate: request.travelDate! };
    result = earlier
      ? await input.repository.createCustomerDateBooking({ ...ownDateRecord, quote: null })
      : await input.repository.createCustomerDateBooking({ ...ownDateRecord, quote: await quoteOwnDateBooking(input.repository, request, now) });
  }

  if (result.replayed && result.status === "EXPIRED") throw new BookingError("SEAT_HOLD_EXPIRED");

  const booking = await input.repository.findCustomerBooking(customerId, result.bookingReference);
  if (!booking) throw new BookingError("UNAVAILABLE");
  return { booking, replayed: result.replayed };
}

async function quoteOwnDateBooking(repository: BookingRepository, request: BookingRequest, now: Date) {
  const settings = await repository.findTourBookingSettings(request.packageSlug!);
  if (!settings || !settings.isEnabled) throw new BookingError("PRICING_UNAVAILABLE");
  const travelDate = request.travelDate!;
  const daysAhead = daysBetween(indiaToday(now), travelDate);
  if (Number.isNaN(daysAhead) || daysAhead < settings.minNoticeDays || daysAhead > 365) throw new BookingError("INVALID_TRAVEL_DATE");
  if (request.travellers.length > settings.maxTravellers) throw new BookingError("TOO_MANY_TRAVELLERS");
  if (!settings.policy) throw new BookingError("POLICY_UNAVAILABLE");
  if (settings.policy.versionId !== request.policyVersionId) throw new BookingError("POLICY_CHANGED");

  const quote = calculateBookingQuote({
    rule: { id: settings.slug, adultPricePaise: settings.adultPricePaise, childPricePaise: settings.childPricePaise },
    payment: settings.policy.payment,
    adults: request.adults,
    children: request.children,
    departureAt: travelDateStart(travelDate),
    now,
    paymentPlan: request.paymentPlan,
    payNowPaise: request.payNowPaise,
  });
  return {
    paymentPlan: quote.paymentPlan,
    settingsUpdatedAt: settings.updatedAt,
    policyVersionId: settings.policy.versionId,
    policyAccepted: true as const,
    totalAmountPaise: quote.totalAmountPaise,
    initialAmountDuePaise: quote.initialAmountDuePaise,
    balanceAmountDuePaise: quote.balanceAmountDuePaise,
  };
}

async function quoteNewBooking(repository: BookingRepository, request: BookingRequest, now: Date) {
  const departure = await repository.findDepartureForBooking(request.departureId!);
  if (!departure) throw new BookingError("DEPARTURE_NOT_FOUND");
  if (!departure.packageIsPublished || departure.departureStatus !== "OPEN" || !departure.isBookable) {
    throw new BookingError("DEPARTURE_NOT_BOOKABLE");
  }
  const cutoff = departure.bookingCutoffAt ?? departure.departureAt;
  if (cutoff.getTime() <= now.getTime()) throw new BookingError("BOOKING_CLOSED");
  // The customer must have accepted the version that is in force right now.
  if (!departure.policy) throw new BookingError("POLICY_UNAVAILABLE");
  if (departure.policy.versionId !== request.policyVersionId) throw new BookingError("POLICY_CHANGED");
  if (!departure.pricingRule) throw new BookingError("PRICING_UNAVAILABLE");

  const quote = calculateBookingQuote({
    rule: departure.pricingRule,
    payment: departure.policy.payment,
    adults: request.adults,
    children: request.children,
    departureAt: departure.departureAt,
    now,
    paymentPlan: request.paymentPlan,
    payNowPaise: request.payNowPaise,
  });

  // Seat availability is checked atomically by the database hold, not here.
  return {
    paymentPlan: quote.paymentPlan,
    pricingRuleId: departure.pricingRule.id,
    pricingRuleUpdatedAt: departure.pricingRule.updatedAt,
    departureUpdatedAt: departure.departureUpdatedAt,
    packageUpdatedAt: departure.packageUpdatedAt,
    policyVersionId: departure.policy.versionId,
    policyAccepted: true as const,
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

export async function getCustomerBookingTerms(input: {
  repository: BookingRepository;
  customerId: string | null;
  reference: string;
}) {
  const customerId = requireCustomer(input.customerId);
  if (!BOOKING_REFERENCE_PATTERN.test(input.reference)) throw new BookingError("BOOKING_NOT_FOUND");
  const terms = await input.repository.findCustomerBookingTerms(customerId, input.reference);
  if (!terms) throw new BookingError("BOOKING_NOT_FOUND");
  return terms;
}

const cancellationRequestSchema = z.object({ reason: z.string().trim().min(3).max(4000) });

/** Customer asks to cancel. Nothing is cancelled or refunded until an owner admin approves. */
export async function requestCustomerCancellation(input: {
  repository: BookingRepository;
  customerId: string | null;
  reference: string;
  body: unknown;
}) {
  const terms = await getCustomerBookingTerms(input);
  const parsed = cancellationRequestSchema.safeParse(input.body);
  if (!parsed.success) throw new BookingError("INVALID_REQUEST");
  if (terms.cancellation && ["REQUESTED", "AWAITING_CUSTOMER_DECISION", "APPROVED", "PROCESSING"].includes(terms.cancellation.status)) {
    throw new BookingError("CANCELLATION_ALREADY_REQUESTED");
  }
  if (!terms.canRequestCancellation) throw new BookingError("CANCELLATION_NOT_AVAILABLE");
  await input.repository.requestCancellation(input.reference, parsed.data.reason);
  return getCustomerBookingTerms(input);
}
