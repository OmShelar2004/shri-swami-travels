import { beforeEach, describe, expect, it, vi } from "vitest";
import { InMemoryBookingRepository } from "./support/in-memory-booking-repository";

const context = vi.hoisted(() => ({ customerId: null as string | null, repository: null as unknown }));
vi.mock("@/features/bookings/booking-context", () => ({
  getBookingRequestContext: async () => ({ customerId: context.customerId, repository: context.repository }),
}));

import { GET as getBooking } from "@/app/api/bookings/[reference]/route";
import { GET as listBookings, POST as createBookingRoute } from "@/app/api/bookings/route";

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
    pricingRule: { id: "rule-1", adultPricePaise: 500_000, childPricePaise: null, advancePaymentPercent: 30, fullPaymentWindowDays: 7, holdDurationMinutes: 10, updatedAt: "2026-11-30T00:00:00.000Z" },
  });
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
