import { beforeEach, describe, expect, it, vi } from "vitest";
import { InMemoryBookingRepository } from "./support/in-memory-booking-repository";
import { TEST_POLICY_ID, testPayment, testPolicyDocument } from "./support/policy-fixtures";

const context = vi.hoisted(() => ({ customerId: null as string | null, repository: null as unknown }));
vi.mock("@/features/bookings/booking-context", () => ({
  getBookingRequestContext: async () => ({ customerId: context.customerId, repository: context.repository }),
}));

import { GET as getBooking } from "@/app/api/bookings/[reference]/route";
import { GET as listBookings, POST as createBookingRoute } from "@/app/api/bookings/route";
import { POST as requestCancellationRoute } from "@/app/api/bookings/[reference]/cancellation/route";
import { GET as getTerms } from "@/app/api/bookings/[reference]/terms/route";

const CUSTOMER_A = "aaaaaaaa-0000-4000-8000-000000000001";
const CUSTOMER_B = "bbbbbbbb-0000-4000-8000-000000000002";
const DEPARTURE = "9da48dde-6ae5-4b1d-9e18-84ab561a1d07";

function postRequest(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://localhost:3000/api/bookings", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost:3000", ...headers },
    body: JSON.stringify(body),
  });
}

const body = {
  departureId: DEPARTURE,
  paymentPlan: "FULL",
  fullName: "Asha Patil",
  email: "asha@example.com",
  mobileNumber: "+91 9323923183",
  adults: 1,
  travellers: [{ type: "ADULT", fullName: "Asha Patil" }],
  idempotencyKey: "00000000-0000-4000-8000-000000000001",
  policyVersionId: TEST_POLICY_ID,
  policyAccepted: true,
  totalAmountPaise: 1,
};

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_ONLINE_BOOKING_ENABLED", "true");
  const repository = new InMemoryBookingRepository(() => new Date());
  repository.departures.set(DEPARTURE, {
    departureId: DEPARTURE,
    departureAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    bookingCutoffAt: null,
    departureStatus: "OPEN",
    isBookable: true,
    departureUpdatedAt: "2026-11-30T00:00:00.000Z",
    packageIsPublished: true,
    packageUpdatedAt: "2026-11-30T00:00:00.000Z",
    packageTitle: "Test package",
    totalSeats: 10,
    pricingRule: { id: "rule-1", adultPricePaise: 500_000, childPricePaise: null, updatedAt: "2026-11-30T00:00:00.000Z" },
    policy: { versionId: TEST_POLICY_ID, payment: testPayment },
  });
  repository.policyDocuments.set(TEST_POLICY_ID, testPolicyDocument);
  context.repository = repository;
  context.customerId = null;
});

describe("/api/bookings", () => {
  it("refuses to hold seats while online booking is switched off", async () => {
    vi.stubEnv("NEXT_PUBLIC_ONLINE_BOOKING_ENABLED", "false");
    context.customerId = CUSTOMER_A;
    const response = await createBookingRoute(postRequest(body));
    expect(response.status).toBe(503);
    expect((await response.json()).error.code).toBe("ONLINE_BOOKING_DISABLED");
  });

  it("returns 401 when no customer is signed in", async () => {
    const response = await createBookingRoute(postRequest(body));
    expect(response.status).toBe(401);
    expect((await listBookings()).status).toBe(401);
  });

  it("limits repeated booking attempts from one address", async () => {
    context.customerId = CUSTOMER_A;
    const headers = { "x-forwarded-for": "203.0.113.9" };
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 21; attempt += 1) {
      statuses.push((await createBookingRoute(postRequest({ ...body, idempotencyKey: crypto.randomUUID() }, headers))).status);
    }
    expect(statuses.slice(0, 20).every((status) => status !== 429)).toBe(true);
    expect(statuses[20]).toBe(429);
  });

  it("rejects cross-site requests", async () => {
    context.customerId = CUSTOMER_A;
    const response = await createBookingRoute(postRequest(body, { origin: "https://evil.example" }));
    expect(response.status).toBe(403);
  });

  it("creates a booking with the server price and returns a customer-safe payload", async () => {
    context.customerId = CUSTOMER_A;
    const response = await createBookingRoute(postRequest(body));
    expect(response.status).toBe(201);
    const json = await response.json();
    expect(json.booking).toMatchObject({ status: "pending_payment", paymentStatus: "unpaid", paymentPlan: "full", totalAmountPaise: 500_000 });
    expect(json.booking).not.toHaveProperty("customerId");
    expect(json.booking).not.toHaveProperty("idempotencyKey");

    const replay = await createBookingRoute(postRequest(body));
    expect(replay.status).toBe(200);
    expect((await replay.json()).replayed).toBe(true);
  });

  it("returns 404 when a customer requests another customer's booking", async () => {
    context.customerId = CUSTOMER_A;
    const created = await (await createBookingRoute(postRequest(body))).json();
    const reference = created.booking.reference as string;

    const own = await getBooking(new Request("http://localhost:3000"), { params: Promise.resolve({ reference }) });
    expect(own.status).toBe(200);

    context.customerId = CUSTOMER_B;
    const other = await getBooking(new Request("http://localhost:3000"), { params: Promise.resolve({ reference }) });
    expect(other.status).toBe(404);
    expect(await other.json()).toEqual({ error: { code: "BOOKING_NOT_FOUND", message: "Booking not found." } });

    context.customerId = null;
    const anonymous = await getBooking(new Request("http://localhost:3000"), { params: Promise.resolve({ reference }) });
    expect(anonymous.status).toBe(401);
  });
});

describe("/api/bookings/[reference]/terms and /cancellation", () => {
  function cancelRequest(reference: string, payload: unknown, headers: Record<string, string> = {}) {
    return new Request(`http://localhost:3000/api/bookings/${reference}/cancellation`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000", ...headers },
      body: JSON.stringify(payload),
    });
  }
  const params = (reference: string) => ({ params: Promise.resolve({ reference }) });

  async function paidBooking() {
    context.customerId = CUSTOMER_A;
    const created = await (await createBookingRoute(postRequest(body))).json();
    const repository = context.repository as InMemoryBookingRepository;
    repository.bookings[0].status = "CONFIRMED";
    return created.booking.reference as string;
  }

  it("shows the customer the terms they accepted, and nobody else", async () => {
    const reference = await paidBooking();
    const response = await getTerms(new Request("http://localhost"), params(reference));
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.terms).toMatchObject({ status: "confirmed", canRequestCancellation: true, policy: { policyVersionId: TEST_POLICY_ID } });

    context.customerId = CUSTOMER_B;
    expect((await getTerms(new Request("http://localhost"), params(reference))).status).toBe(404);
  });

  it("records a cancellation request for the signed-in owner of the booking", async () => {
    const reference = await paidBooking();
    const response = await requestCancellationRoute(cancelRequest(reference, { reason: "Family emergency" }), params(reference));
    expect(response.status).toBe(201);
    expect((await response.json()).terms).toMatchObject({ status: "cancellation_requested", cancellation: { status: "REQUESTED" } });
  });

  it("rejects cross-site, signed-out and other customers' requests", async () => {
    const reference = await paidBooking();
    expect((await requestCancellationRoute(cancelRequest(reference, { reason: "x y z" }, { origin: "https://evil.example" }), params(reference))).status).toBe(403);
    context.customerId = null;
    expect((await requestCancellationRoute(cancelRequest(reference, { reason: "x y z" }), params(reference))).status).toBe(401);
    context.customerId = CUSTOMER_B;
    expect((await requestCancellationRoute(cancelRequest(reference, { reason: "x y z" }), params(reference))).status).toBe(404);
    expect((context.repository as InMemoryBookingRepository).cancellations.size).toBe(0);
  });
});
