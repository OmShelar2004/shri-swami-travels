import { BookingError } from "@/features/bookings/booking-errors";
import {
  CANCELLABLE_STATUSES,
  type BookingRepository,
  type CreateBookingRecordInput,
  type CreateCustomerDateBookingInput,
  type CustomerBooking,
  type TourBookingSettings,
  type CustomerBookingTerms,
  type DepartureForBooking,
} from "@/features/bookings/booking-service";
import type { PolicyDocument } from "@/features/policies/policy-model";

/**
 * Test double that mirrors the contract of the Supabase repository and the
 * `create_customer_booking` database function (seat holds, expiry, idempotency,
 * snapshots). The real SQL behaviour is covered by supabase/tests/booking_system.test.sql.
 */
export class InMemoryBookingRepository implements BookingRepository {
  departures = new Map<string, DepartureForBooking & { totalSeats: number; packageTitle: string }>();
  bookings: (CustomerBooking & { customerId: string; idempotencyKey: string; fingerprint: string; departureId: string; holdExpiresAtMs: number })[] = [];
  createCalls: CreateBookingRecordInput[] = [];
  /** Policy documents by version id, standing in for the published policy tables. */
  policyDocuments = new Map<string, PolicyDocument>();
  snapshots = new Map<string, { policy: PolicyDocument | null; acceptedAt: string }>();
  cancellations = new Map<string, NonNullable<CustomerBookingTerms["cancellation"]>>();
  /** Admin online prices by tour slug (the customer chooses the date). */
  tourSettings = new Map<string, TourBookingSettings>();
  dateCalls: CreateCustomerDateBookingInput[] = [];

  constructor(private readonly clock: () => Date) {}

  heldOrConfirmedSeats(departureId: string) {
    this.expireHolds();
    return this.bookings
      .filter((booking) => booking.departureId === departureId && booking.status === "PENDING_PAYMENT")
      .reduce((sum, booking) => sum + booking.travellerCount, 0);
  }

  private expireHolds() {
    for (const booking of this.bookings) {
      if (booking.status === "PENDING_PAYMENT" && booking.holdExpiresAtMs <= this.clock().getTime()) {
        booking.status = "EXPIRED";
        booking.holdExpiresAt = null;
      }
    }
  }

  async findIdempotentRequest(idempotencyKey: string) {
    const booking = this.bookings.find((candidate) => candidate.idempotencyKey === idempotencyKey);
    return booking ? { customerId: booking.customerId, requestFingerprint: booking.fingerprint } : null;
  }

  async findDepartureForBooking(departureId: string) {
    const departure = this.departures.get(departureId);
    return departure ? structuredClone(departure) : null;
  }

  async createBooking(input: CreateBookingRecordInput) {
    this.createCalls.push(input);
    this.expireHolds();
    const existing = this.bookings.find((booking) => booking.idempotencyKey === input.idempotencyKey);
    if (existing) {
      if (existing.customerId !== input.customerId || existing.fingerprint !== input.requestFingerprint) {
        throw new BookingError("IDEMPOTENCY_CONFLICT");
      }
      return { bookingReference: existing.reference, status: existing.status, replayed: true };
    }
    if (!input.quote) throw new BookingError("QUOTE_STALE");

    const departure = this.departures.get(input.departureId);
    if (!departure) throw new BookingError("DEPARTURE_NOT_FOUND");
    // Mirrors the database: the accepted version must still be the one in force.
    if (!departure.policy) throw new BookingError("POLICY_UNAVAILABLE");
    if (input.quote.policyAccepted !== true) throw new BookingError("POLICY_NOT_ACCEPTED");
    if (input.quote.policyVersionId !== departure.policy.versionId) throw new BookingError("POLICY_CHANGED");
    const seats = input.travellers.length;
    if (departure.totalSeats - this.heldOrConfirmedSeats(input.departureId) < seats) {
      throw new BookingError("INSUFFICIENT_SEATS");
    }

    const now = this.clock();
    const holdExpiresAtMs = now.getTime() + 10 * 60_000;
    const reference = `SST-${String(this.bookings.length + 1).padStart(8, "0")}`;
    this.snapshots.set(reference, { policy: this.policyDocuments.get(departure.policy.versionId) ?? null, acceptedAt: now.toISOString() });
    this.bookings.push({
      customerId: input.customerId,
      idempotencyKey: input.idempotencyKey,
      fingerprint: input.requestFingerprint,
      departureId: input.departureId,
      holdExpiresAtMs,
      reference,
      status: "PENDING_PAYMENT",
      paymentStatus: "UNPAID",
      paymentPlan: input.quote.paymentPlan,
      packageTitle: departure.packageTitle,
      packageSlug: null,
      departureAt: departure.departureAt.toISOString(),
      travellerCount: seats,
      pickupLocation: input.contact.pickupLocation ?? null,
      travellers: input.travellers.map((traveller) => ({ type: traveller.type, fullName: traveller.fullName, age: traveller.age ?? null })),
      currency: "INR",
      totalAmountPaise: input.quote.totalAmountPaise,
      initialAmountDuePaise: input.quote.initialAmountDuePaise,
      balanceAmountDuePaise: input.quote.balanceAmountDuePaise,
      amountPaidPaise: 0,
      outstandingAmountPaise: input.quote.totalAmountPaise,
      balanceDueAt: null,
      holdExpiresAt: new Date(holdExpiresAtMs).toISOString(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });
    return { bookingReference: reference, status: "PENDING_PAYMENT" as const, replayed: false };
  }

  async findTourBookingSettings(slug: string) {
    const settings = this.tourSettings.get(slug);
    return settings ? structuredClone(settings) : null;
  }

  /** Mirrors create_customer_date_booking: a private departure for this booking, then a normal booking. */
  async createCustomerDateBooking(input: CreateCustomerDateBookingInput) {
    this.dateCalls.push(input);
    const existing = this.bookings.find((booking) => booking.idempotencyKey === input.idempotencyKey);
    const departureId = existing?.departureId ?? `own-${input.idempotencyKey}`;
    if (!existing) {
      if (!input.quote) throw new BookingError("QUOTE_STALE");
      const settings = this.tourSettings.get(input.tour.slug);
      if (!settings || !settings.isEnabled) throw new BookingError("PRICING_UNAVAILABLE");
      if (settings.updatedAt !== input.quote.settingsUpdatedAt) throw new BookingError("QUOTE_STALE");
      this.departures.set(departureId, {
        departureId,
        departureAt: new Date(`${input.travelDate}T01:30:00.000Z`),
        bookingCutoffAt: null,
        departureStatus: "OPEN",
        isBookable: true,
        departureUpdatedAt: settings.updatedAt,
        packageIsPublished: true,
        packageUpdatedAt: settings.updatedAt,
        packageTitle: input.tour.title,
        totalSeats: input.travellers.length,
        pricingRule: { id: departureId, adultPricePaise: settings.adultPricePaise, childPricePaise: settings.childPricePaise, updatedAt: settings.updatedAt },
        policy: settings.policy,
      });
    }
    const { quote } = input;
    return this.createBooking({
      customerId: input.customerId,
      idempotencyKey: input.idempotencyKey,
      requestFingerprint: input.requestFingerprint,
      contact: input.contact,
      travellers: input.travellers,
      departureId,
      quote: quote && { ...quote, pricingRuleId: departureId, pricingRuleUpdatedAt: quote.settingsUpdatedAt, departureUpdatedAt: quote.settingsUpdatedAt, packageUpdatedAt: quote.settingsUpdatedAt },
    });
  }

  async listCustomerBookings(customerId: string) {
    return this.bookings.filter((booking) => booking.customerId === customerId).map((booking) => this.toCustomerBooking(booking));
  }

  async findCustomerBooking(customerId: string, reference: string) {
    const booking = this.bookings.find((candidate) => candidate.customerId === customerId && candidate.reference === reference);
    return booking ? this.toCustomerBooking(booking) : null;
  }

  async findCustomerBookingTerms(customerId: string, reference: string): Promise<CustomerBookingTerms | null> {
    const booking = this.bookings.find((candidate) => candidate.customerId === customerId && candidate.reference === reference);
    if (!booking) return null;
    const snapshot = this.snapshots.get(reference);
    return structuredClone({
      reference,
      status: booking.status,
      policy: snapshot?.policy ?? null,
      acceptedAt: snapshot?.acceptedAt ?? null,
      cancellation: this.cancellations.get(reference) ?? null,
      canRequestCancellation: CANCELLABLE_STATUSES.includes(booking.status),
    });
  }

  async requestCancellation(reference: string) {
    const booking = this.bookings.find((candidate) => candidate.reference === reference);
    if (!booking) throw new BookingError("BOOKING_NOT_FOUND");
    if (!CANCELLABLE_STATUSES.includes(booking.status)) throw new BookingError("CANCELLATION_NOT_AVAILABLE");
    this.cancellations.set(reference, {
      status: "REQUESTED",
      initiatedBy: "CUSTOMER",
      receivedAt: this.clock().toISOString(),
      explanation: "Test calculation.",
      requiresManualReview: false,
      proposedRefundPaise: Math.ceil(booking.amountPaidPaise * 0.8),
      approvedRefundPaise: null,
    });
    booking.status = "CANCELLATION_REQUESTED";
  }

  private toCustomerBooking(booking: InMemoryBookingRepository["bookings"][number]): CustomerBooking {
    const publicFields: Partial<typeof booking> = { ...booking };
    for (const key of ["customerId", "idempotencyKey", "fingerprint", "departureId", "holdExpiresAtMs"] as const) delete publicFields[key];
    return structuredClone(publicFields) as CustomerBooking;
  }
}
