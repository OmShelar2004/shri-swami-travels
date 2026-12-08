import { beforeEach, describe, expect, it } from "vitest";
import { BookingError, bookingErrorFromDatabaseMessage } from "@/features/bookings/booking-errors";
import {
  createBooking,
  getCustomerBooking,
  getCustomerBookingTerms,
  listCustomerBookings,
  requestCustomerCancellation,
} from "@/features/bookings/booking-service";
import { canTransitionBooking } from "@/features/bookings/booking-status";
import { InMemoryBookingRepository } from "./support/in-memory-booking-repository";
import { TEST_POLICY_ID, testPayment, testPolicyDocument } from "./support/policy-fixtures";

const CUSTOMER_A = "aaaaaaaa-0000-4000-8000-000000000001";
const CUSTOMER_B = "bbbbbbbb-0000-4000-8000-000000000002";
const DEPARTURE = "9da48dde-6ae5-4b1d-9e18-84ab561a1d07";
const SMALL_DEPARTURE = "9da48dde-6ae5-4b1d-9e18-84ab561a1d08";

let currentTime: Date;
let repository: InMemoryBookingRepository;

function request(overrides: Record<string, unknown> = {}) {
  return {
    departureId: DEPARTURE,
    paymentPlan: "ADVANCE",
    fullName: "Asha Patil",
    email: "asha@example.com",
    mobileNumber: "+91 9323923183",
    adults: 2,
    children: 0,
    travellers: [
      { type: "ADULT", fullName: "Asha Patil" },
      { type: "ADULT", fullName: "Ravi Patil" },
    ],
    idempotencyKey: crypto.randomUUID(),
    policyVersionId: TEST_POLICY_ID,
    policyAccepted: true,
    ...overrides,
  };
}

function addDeparture(id: string, overrides: Record<string, unknown> = {}) {
  repository.departures.set(id, {
    departureId: id,
    departureAt: new Date("2027-01-01T01:30:00.000Z"),
    bookingCutoffAt: null,
    departureStatus: "OPEN",
    isBookable: true,
    departureUpdatedAt: "2026-11-30T00:00:00.000Z",
    packageIsPublished: true,
    packageUpdatedAt: "2026-11-30T00:00:00.000Z",
    packageTitle: "Test package",
    totalSeats: 10,
    pricingRule: {
      id: "rule-1",
      adultPricePaise: 333_333,
      childPricePaise: 200_000,
      updatedAt: "2026-11-30T00:00:00.000Z",
    },
    policy: { versionId: TEST_POLICY_ID, payment: testPayment },
    ...overrides,
  });
}

async function expectBookingError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(BookingError);
  await expect(promise).rejects.toMatchObject({ code });
}

beforeEach(() => {
  currentTime = new Date("2026-12-02T06:30:00.000Z");
  repository = new InMemoryBookingRepository(() => currentTime);
  repository.policyDocuments.set(TEST_POLICY_ID, testPolicyDocument);
  addDeparture(DEPARTURE);
  addDeparture(SMALL_DEPARTURE, { totalSeats: 2 });
});

function book(customerId: string | null, body: unknown) {
  return createBooking({ repository, customerId, body, now: currentTime });
}

describe("createBooking", () => {
  it("creates a pending booking with server-calculated amounts and a seat hold", async () => {
    const { booking, replayed } = await book(CUSTOMER_A, request());
    expect(replayed).toBe(false);
    expect(booking).toMatchObject({
      status: "PENDING_PAYMENT",
      paymentStatus: "UNPAID",
      paymentPlan: "ADVANCE",
      travellerCount: 2,
      totalAmountPaise: 666_666,
      initialAmountDuePaise: 200_000,
      balanceAmountDuePaise: 466_666,
      amountPaidPaise: 0,
      outstandingAmountPaise: 666_666,
    });
    expect(booking.holdExpiresAt).toBe("2026-12-02T06:40:00.000Z");
    expect(repository.createCalls[0].customerId).toBe(CUSTOMER_A);
  });

  it("ignores any price, customer id or status supplied by the browser", async () => {
    await book(CUSTOMER_A, request({ totalAmountPaise: 1, customerId: CUSTOMER_B, status: "CONFIRMED" }));
    const call = repository.createCalls[0];
    expect(call.customerId).toBe(CUSTOMER_A);
    expect(call.quote?.totalAmountPaise).toBe(666_666);
  });

  it("rejects an unknown departure", async () => {
    await expectBookingError(book(CUSTOMER_A, request({ departureId: "00000000-0000-4000-8000-000000000000" })), "DEPARTURE_NOT_FOUND");
  });

  it.each([
    ["unpublished package", { packageIsPublished: false }],
    ["cancelled departure", { departureStatus: "CANCELLED" }],
    ["draft departure", { departureStatus: "DRAFT", isBookable: false }],
  ])("rejects a %s", async (_label, overrides) => {
    addDeparture(DEPARTURE, overrides);
    await expectBookingError(book(CUSTOMER_A, request()), "DEPARTURE_NOT_BOOKABLE");
  });

  it("rejects a departure whose booking cutoff has passed", async () => {
    addDeparture(DEPARTURE, { bookingCutoffAt: new Date(currentTime.getTime() - 1) });
    await expectBookingError(book(CUSTOMER_A, request()), "BOOKING_CLOSED");
  });

  it("rejects a departure with no active pricing rule instead of inventing a price", async () => {
    addDeparture(DEPARTURE, { pricingRule: null });
    await expectBookingError(book(CUSTOMER_A, request()), "PRICING_UNAVAILABLE");
  });

  it("rejects a booking when there are not enough seats", async () => {
    await book(CUSTOMER_A, request({ departureId: SMALL_DEPARTURE }));
    await expectBookingError(book(CUSTOMER_B, request({ departureId: SMALL_DEPARTURE })), "INSUFFICIENT_SEATS");
  });

  it("requires full payment within 7 days of departure", async () => {
    addDeparture(DEPARTURE, { departureAt: new Date(currentTime.getTime() + 5 * 24 * 60 * 60 * 1000) });
    await expectBookingError(book(CUSTOMER_A, request()), "ADVANCE_NOT_AVAILABLE");
    const { booking } = await book(CUSTOMER_A, request({ paymentPlan: "FULL" }));
    expect(booking.initialAmountDuePaise).toBe(booking.totalAmountPaise);
  });

  it("rejects invalid traveller details", async () => {
    await expectBookingError(book(CUSTOMER_A, request({ adults: 3 })), "INVALID_REQUEST");
    await expectBookingError(book(CUSTOMER_A, { ...request(), email: "not-an-email" }), "INVALID_REQUEST");
  });

  it("returns the original booking for a duplicate request without holding more seats", async () => {
    const body = request({ departureId: SMALL_DEPARTURE });
    const first = await book(CUSTOMER_A, body);
    const second = await book(CUSTOMER_A, body);
    expect(second.replayed).toBe(true);
    expect(second.booking.reference).toBe(first.booking.reference);
    expect(repository.bookings).toHaveLength(1);
    expect(repository.heldOrConfirmedSeats(SMALL_DEPARTURE)).toBe(2);
  });

  it("rejects reuse of an idempotency key for a different request or customer", async () => {
    const body = request();
    await book(CUSTOMER_A, body);
    await expectBookingError(book(CUSTOMER_B, body), "IDEMPOTENCY_CONFLICT");
    await expectBookingError(book(CUSTOMER_A, { ...body, paymentPlan: "FULL" }), "IDEMPOTENCY_CONFLICT");
  });

  it("reports an expired seat hold and releases the seats", async () => {
    const body = request({ departureId: SMALL_DEPARTURE });
    await book(CUSTOMER_A, body);
    currentTime = new Date(currentTime.getTime() + 11 * 60_000);
    await expectBookingError(book(CUSTOMER_A, body), "SEAT_HOLD_EXPIRED");
    expect(repository.heldOrConfirmedSeats(SMALL_DEPARTURE)).toBe(0);
    await expect(book(CUSTOMER_B, request({ departureId: SMALL_DEPARTURE }))).resolves.toBeTruthy();
  });

  it("keeps the original price snapshot after the package price changes", async () => {
    const body = request();
    const { booking } = await book(CUSTOMER_A, body);
    addDeparture(DEPARTURE, { pricingRule: { ...repository.departures.get(DEPARTURE)!.pricingRule!, adultPricePaise: 999_999, updatedAt: "2026-12-02T00:00:00.000Z" } });

    const replay = await book(CUSTOMER_A, body);
    expect(replay.booking.totalAmountPaise).toBe(booking.totalAmountPaise);
    expect((await getCustomerBooking({ repository, customerId: CUSTOMER_A, reference: booking.reference })).totalAmountPaise).toBe(666_666);

    const newBooking = await book(CUSTOMER_A, request());
    expect(newBooking.booking.totalAmountPaise).toBe(1_999_998);
  });
});

describe("database error mapping", () => {
  it("maps database limit errors to friendly 429 responses", () => {
    expect(bookingErrorFromDatabaseMessage("SST_TOO_MANY_PENDING_BOOKINGS")).toMatchObject({ code: "TOO_MANY_PENDING_BOOKINGS", status: 429 });
    expect(bookingErrorFromDatabaseMessage("SST_BOOKING_RATE_LIMITED")).toMatchObject({ code: "BOOKING_RATE_LIMITED", status: 429 });
    expect(bookingErrorFromDatabaseMessage("insufficient seats")).toMatchObject({ code: "INSUFFICIENT_SEATS" });
    expect(bookingErrorFromDatabaseMessage("something unexpected")).toMatchObject({ code: "UNAVAILABLE", status: 503 });
  });
});

describe("customer booking access", () => {
  it("requires a signed-in customer for every booking operation", async () => {
    await expectBookingError(book(null, request()), "UNAUTHENTICATED");
    await expectBookingError(listCustomerBookings({ repository, customerId: null }), "UNAUTHENTICATED");
    await expectBookingError(getCustomerBooking({ repository, customerId: null, reference: "SST-00000001" }), "UNAUTHENTICATED");
  });

  it("hides another customer's booking behind the same not-found response", async () => {
    const { booking } = await book(CUSTOMER_A, request());
    await expectBookingError(getCustomerBooking({ repository, customerId: CUSTOMER_B, reference: booking.reference }), "BOOKING_NOT_FOUND");
    await expectBookingError(getCustomerBooking({ repository, customerId: CUSTOMER_B, reference: "SST-99999999" }), "BOOKING_NOT_FOUND");
    await expectBookingError(getCustomerBooking({ repository, customerId: CUSTOMER_B, reference: "../../admin" }), "BOOKING_NOT_FOUND");
    expect(await listCustomerBookings({ repository, customerId: CUSTOMER_B })).toEqual([]);
    expect(await listCustomerBookings({ repository, customerId: CUSTOMER_A })).toHaveLength(1);
  });
});

describe("booking lifecycle", () => {
  it("only allows documented transitions", () => {
    expect(canTransitionBooking("PENDING_PAYMENT", "BALANCE_PENDING")).toBe(true);
    expect(canTransitionBooking("PENDING_PAYMENT", "EXPIRED")).toBe(true);
    expect(canTransitionBooking("EXPIRED", "PENDING_PAYMENT")).toBe(false);
    expect(canTransitionBooking("REFUNDED", "CONFIRMED")).toBe(false);
    expect(canTransitionBooking("CONFIRMED", "REFUNDED")).toBe(false);
  });
});

describe("booking terms at checkout", () => {
  it("refuses a booking unless the customer ticked the acceptance box", async () => {
    await expectBookingError(book(CUSTOMER_A, request({ policyAccepted: false })), "POLICY_NOT_ACCEPTED");
    expect(repository.createCalls).toHaveLength(0);
  });

  it("refuses a booking when no policy is published for the date", async () => {
    addDeparture(DEPARTURE, { policy: null });
    await expectBookingError(book(CUSTOMER_A, request()), "POLICY_UNAVAILABLE");
  });

  it("refuses a booking when the terms changed after the customer read them", async () => {
    await expectBookingError(book(CUSTOMER_A, request({ policyVersionId: crypto.randomUUID() })), "POLICY_CHANGED");
    expect(repository.createCalls).toHaveLength(0);
  });

  it("sends the accepted version to the database and saves a copy with the booking", async () => {
    const { booking } = await book(CUSTOMER_A, request());
    expect(repository.createCalls[0].quote).toMatchObject({ policyVersionId: TEST_POLICY_ID, policyAccepted: true });
    const terms = await getCustomerBookingTerms({ repository, customerId: CUSTOMER_A, reference: booking.reference });
    expect(terms.policy?.policyVersionId).toBe(TEST_POLICY_ID);
    expect(terms.acceptedAt).toBe(currentTime.toISOString());
  });

  it("uses the policy's payment rules, so a policy without the advance option refuses it", async () => {
    addDeparture(DEPARTURE, { policy: { versionId: TEST_POLICY_ID, payment: { ...testPayment, advancePaymentEnabled: false } } });
    await expectBookingError(book(CUSTOMER_A, request()), "PAYMENT_PLAN_NOT_AVAILABLE");
  });
});

describe("customer cancellation requests", () => {
  async function confirmedBooking(customerId = CUSTOMER_A) {
    const { booking } = await book(customerId, request({ paymentPlan: "FULL" }));
    const stored = repository.bookings.find((item) => item.reference === booking.reference)!;
    stored.status = "CONFIRMED";
    stored.amountPaidPaise = stored.totalAmountPaise;
    return booking.reference;
  }

  it("records a request for the customer's own paid booking", async () => {
    const reference = await confirmedBooking();
    const terms = await requestCustomerCancellation({ repository, customerId: CUSTOMER_A, reference, body: { reason: "Family emergency" } });
    expect(terms.status).toBe("CANCELLATION_REQUESTED");
    expect(terms.cancellation).toMatchObject({ status: "REQUESTED", initiatedBy: "CUSTOMER" });
  });

  it("does not let one customer see or cancel another customer's booking", async () => {
    const reference = await confirmedBooking(CUSTOMER_A);
    await expectBookingError(getCustomerBookingTerms({ repository, customerId: CUSTOMER_B, reference }), "BOOKING_NOT_FOUND");
    await expectBookingError(
      requestCustomerCancellation({ repository, customerId: CUSTOMER_B, reference, body: { reason: "Not mine" } }),
      "BOOKING_NOT_FOUND",
    );
    expect(repository.cancellations.size).toBe(0);
  });

  it("refuses duplicates, unpaid bookings, signed-out visitors and empty reasons", async () => {
    const reference = await confirmedBooking();
    await requestCustomerCancellation({ repository, customerId: CUSTOMER_A, reference, body: { reason: "Plans changed" } });
    await expectBookingError(
      requestCustomerCancellation({ repository, customerId: CUSTOMER_A, reference, body: { reason: "Again" } }),
      "CANCELLATION_ALREADY_REQUESTED",
    );

    const { booking: unpaid } = await book(CUSTOMER_A, request());
    await expectBookingError(
      requestCustomerCancellation({ repository, customerId: CUSTOMER_A, reference: unpaid.reference, body: { reason: "Plans changed" } }),
      "CANCELLATION_NOT_AVAILABLE",
    );
    await expectBookingError(
      requestCustomerCancellation({ repository, customerId: null, reference, body: { reason: "Plans changed" } }),
      "UNAUTHENTICATED",
    );
    const other = await confirmedBooking();
    await expectBookingError(
      requestCustomerCancellation({ repository, customerId: CUSTOMER_A, reference: other, body: { reason: " " } }),
      "INVALID_REQUEST",
    );
  });
});

describe("booking on the customer's own date", () => {
  const TOUR = { slug: "goa", title: "Goa", destination: "Goa", summary: "Beaches and forts." };
  const findTour = (slug: string) => (slug === "goa" ? TOUR : null);

  beforeEach(() => {
    repository.tourSettings.set("goa", {
      slug: "goa",
      isEnabled: true,
      adultPricePaise: 1_000_000,
      childPricePaise: 500_000,
      minNoticeDays: 3,
      maxTravellers: 4,
      updatedAt: "2026-12-01T00:00:00.000Z",
      policy: { versionId: TEST_POLICY_ID, payment: testPayment },
    });
  });

  const ownDate = (overrides: Record<string, unknown> = {}) =>
    request({ departureId: undefined, packageSlug: "goa", travelDate: "2027-01-20", ...overrides });
  const bookOwnDate = (body: unknown) => createBooking({ repository, customerId: CUSTOMER_A, body, now: currentTime, findTour });

  it("prices the booking from the admin's tour price, on the chosen date", async () => {
    const { booking } = await bookOwnDate(ownDate({ paymentPlan: "FULL" }));
    expect(booking.totalAmountPaise).toBe(2_000_000);
    expect(booking.initialAmountDuePaise).toBe(2_000_000);
    expect(repository.dateCalls[0]).toMatchObject({ travelDate: "2027-01-20", tour: TOUR, quote: { settingsUpdatedAt: "2026-12-01T00:00:00.000Z" } });
  });

  it("lets the customer pay any amount from the advance up to (not including) the total", async () => {
    const advance = await bookOwnDate(ownDate());
    expect(advance.booking.initialAmountDuePaise).toBe(600_000);
    const custom = await bookOwnDate(ownDate({ payNowPaise: 1_500_000 }));
    expect(custom.booking.initialAmountDuePaise).toBe(1_500_000);
    expect(custom.booking.balanceAmountDuePaise).toBe(500_000);
    await expectBookingError(bookOwnDate(ownDate({ payNowPaise: 100_000 })), "INVALID_PAYMENT_AMOUNT");
    await expectBookingError(bookOwnDate(ownDate({ payNowPaise: 2_000_000 })), "INVALID_PAYMENT_AMOUNT");
    await expectBookingError(bookOwnDate(ownDate({ paymentPlan: "FULL", payNowPaise: 1_500_000 })), "INVALID_REQUEST");
  });

  it("needs the admin's notice period, a date within a year and no more travellers than allowed", async () => {
    // Today in India is 2026-12-02; 3 days' notice means 2026-12-05 is the first date.
    await expectBookingError(bookOwnDate(ownDate({ travelDate: "2026-12-04", paymentPlan: "FULL" })), "INVALID_TRAVEL_DATE");
    await expect(bookOwnDate(ownDate({ travelDate: "2026-12-05", paymentPlan: "FULL" }))).resolves.toBeTruthy();
    await expectBookingError(bookOwnDate(ownDate({ travelDate: "2028-01-01" })), "INVALID_TRAVEL_DATE");
    const five = Array.from({ length: 5 }, (_, index) => ({ type: "ADULT", fullName: `Adult ${index + 1}` }));
    await expectBookingError(bookOwnDate(ownDate({ adults: 5, travellers: five })), "TOO_MANY_TRAVELLERS");
  });

  it("refuses tours without an online price, hidden tours and a group date mixed with an own date", async () => {
    repository.tourSettings.get("goa")!.isEnabled = false;
    await expectBookingError(bookOwnDate(ownDate()), "PRICING_UNAVAILABLE");
    await expectBookingError(bookOwnDate(ownDate({ packageSlug: "hidden-tour" })), "DEPARTURE_NOT_FOUND");
    await expectBookingError(bookOwnDate(ownDate({ departureId: DEPARTURE })), "INVALID_REQUEST");
    await expectBookingError(bookOwnDate(ownDate({ travelDate: undefined })), "INVALID_REQUEST");
  });

  it("returns the same booking for a repeated request", async () => {
    const body = ownDate();
    const first = await bookOwnDate(body);
    const again = await bookOwnDate(body);
    expect(again.replayed).toBe(true);
    expect(again.booking.reference).toBe(first.booking.reference);
  });
});
