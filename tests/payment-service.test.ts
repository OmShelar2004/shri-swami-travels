import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PaymentError } from "@/features/payments/payment-errors";
import { getRazorpayConfig, type RazorpayConfig } from "@/features/payments/razorpay-config";
import type { RazorpayGateway, RazorpayOrder, RazorpayPayment } from "@/features/payments/razorpay-gateway";
import { isValidCheckoutSignature, isValidWebhookSignature } from "@/features/payments/razorpay-signature";
import {
  confirmCheckoutPayment,
  createPaymentOrder,
  handleRazorpayWebhook,
  type BookingForPayment,
  type PaymentKind,
  type PaymentRepository,
  type RecordPaymentResult,
  type StoredPayment,
} from "@/features/payments/payment-service";

const CUSTOMER = "aaaaaaaa-0000-4000-8000-000000000001";
const OTHER_CUSTOMER = "bbbbbbbb-0000-4000-8000-000000000002";
const NOW = new Date("2026-12-07T10:00:00.000Z");
const config: RazorpayConfig = { keyId: "rzp_test_fake", keySecret: "test_secret", webhookSecret: "webhook_secret" };

const sign = (secret: string, message: string) => createHmac("sha256", secret).update(message).digest("hex");

class FakeRepository implements PaymentRepository {
  bookings: (BookingForPayment & { customerId: string })[] = [];
  payments: StoredPayment[] = [];
  recorded: Parameters<PaymentRepository["recordPayment"]>[0][] = [];
  recordResult: RecordPaymentResult["code"] = "RECORDED";
  events = new Map<string, { processed: boolean; error: string | null }>();
  insertConflict = false;

  async expireStaleBookings() {}
  async findBookingForPayment(customerId: string, reference: string) {
    return this.bookings.find((b) => b.customerId === customerId && b.reference === reference) ?? null;
  }
  async findOpenPayment(bookingId: string, kind: PaymentKind) {
    return this.payments.find((p) => p.bookingId === bookingId && p.kind === kind && p.status === "CREATED") ?? null;
  }
  async insertPayment(input: { bookingId: string; kind: PaymentKind; orderId: string; amountPaise: number }) {
    if (this.insertConflict) {
      this.payments.push({ bookingId: input.bookingId, kind: input.kind, orderId: "order_Winner123", amountPaise: input.amountPaise, status: "CREATED" });
      return false;
    }
    this.payments.push({ ...input, status: "CREATED" });
    return true;
  }
  async findPaymentByOrderId(orderId: string) {
    return this.payments.find((p) => p.orderId === orderId) ?? null;
  }
  async recordPayment(input: Parameters<PaymentRepository["recordPayment"]>[0]) {
    this.recorded.push(input);
    const booking = this.bookings.find((b) => this.payments.find((p) => p.orderId === input.orderId)?.bookingId === b.id);
    return { code: this.recordResult, bookingReference: booking?.reference ?? null, status: "CONFIRMED" as const };
  }
  async saveWebhookEvent({ eventId }: { eventId: string }) {
    const existing = this.events.get(eventId);
    if (existing) return existing.processed;
    this.events.set(eventId, { processed: false, error: null });
    return false;
  }
  async markWebhookEvent(eventId: string, result: { processed: boolean; error: string | null }) {
    this.events.set(eventId, result);
  }
}

class FakeGateway implements RazorpayGateway {
  orders: RazorpayOrder[] = [];
  payments = new Map<string, RazorpayPayment>();
  captured: string[] = [];
  failFetch = false;
  async createOrder(input: { amountPaise: number }) {
    const order = { id: `order_Fake${this.orders.length + 1}abc`, amount: input.amountPaise, currency: "INR", status: "created" };
    this.orders.push(order);
    return order;
  }
  async fetchPayment(paymentId: string) {
    if (this.failFetch) throw new PaymentError("PAYMENTS_UNAVAILABLE");
    const payment = this.payments.get(paymentId);
    if (!payment) throw new PaymentError("PAYMENTS_UNAVAILABLE");
    return payment;
  }
  async capturePayment(paymentId: string) {
    this.captured.push(paymentId);
    const payment = { ...this.payments.get(paymentId)!, status: "captured" };
    this.payments.set(paymentId, payment);
    return payment;
  }
}

function booking(overrides: Partial<BookingForPayment> = {}): BookingForPayment & { customerId: string } {
  return {
    customerId: CUSTOMER,
    id: "booking-1",
    reference: "SST-ABCD1234",
    status: "PENDING_PAYMENT",
    paymentPlan: "ADVANCE",
    amountPaidPaise: 0,
    initialAmountDuePaise: 150_000,
    balanceAmountDuePaise: 350_000,
    holdExpiresAt: new Date(NOW.getTime() + 8 * 60 * 1000),
    packageTitle: "Mahabaleshwar",
    contact: { fullName: "Asha Patil", email: "asha@example.com", mobileNumber: "9323923183" },
    ...overrides,
  };
}

let repository: FakeRepository;
let gateway: FakeGateway;
beforeEach(() => {
  repository = new FakeRepository();
  gateway = new FakeGateway();
  repository.bookings.push(booking());
});

async function expectPaymentError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toMatchObject({ name: "PaymentError", code });
}

describe("Razorpay signatures", () => {
  it("accepts the checkout signature Razorpay computes and rejects anything else", () => {
    const signature = sign("secret", "order_1|pay_1");
    expect(isValidCheckoutSignature({ orderId: "order_1", paymentId: "pay_1", signature, keySecret: "secret" })).toBe(true);
    expect(isValidCheckoutSignature({ orderId: "order_1", paymentId: "pay_2", signature, keySecret: "secret" })).toBe(false);
    expect(isValidCheckoutSignature({ orderId: "order_1", paymentId: "pay_1", signature, keySecret: "other" })).toBe(false);
    expect(isValidCheckoutSignature({ orderId: "order_1", paymentId: "pay_1", signature: "not-hex", keySecret: "secret" })).toBe(false);
  });

  it("checks webhook signatures against the exact raw body", () => {
    const body = '{"event":"payment.captured"}';
    expect(isValidWebhookSignature({ rawBody: body, signature: sign("wh", body), webhookSecret: "wh" })).toBe(true);
    expect(isValidWebhookSignature({ rawBody: `${body} `, signature: sign("wh", body), webhookSecret: "wh" })).toBe(false);
  });
});

describe("Razorpay keys", () => {
  it("only accepts Test Mode keys unless Live Mode is explicitly approved", () => {
    expect(() => getRazorpayConfig({})).toThrow(PaymentError);
    expect(getRazorpayConfig({ RAZORPAY_KEY_ID: "rzp_test_x", RAZORPAY_KEY_SECRET: "s" }).keyId).toBe("rzp_test_x");
    expect(() => getRazorpayConfig({ RAZORPAY_KEY_ID: "rzp_live_x", RAZORPAY_KEY_SECRET: "s" })).toThrow(PaymentError);
    expect(getRazorpayConfig({ RAZORPAY_KEY_ID: "rzp_live_x", RAZORPAY_KEY_SECRET: "s", RAZORPAY_LIVE_MODE_APPROVED: "true" }).keyId).toBe("rzp_live_x");
    expect(getRazorpayConfig({ RAZORPAY_KEY_ID: "rzp_test_x", RAZORPAY_KEY_SECRET: "s", RAZORPAY_WEBHOOK_SECRET: "" }).webhookSecret).toBeNull();
  });
});

describe("createPaymentOrder", () => {
  const deps = () => ({ repository, gateway, config, now: NOW });

  it("requires a signed-in customer and hides other customers' bookings", async () => {
    await expectPaymentError(createPaymentOrder({ ...deps(), customerId: null, reference: "SST-ABCD1234" }), "UNAUTHENTICATED");
    await expectPaymentError(createPaymentOrder({ ...deps(), customerId: OTHER_CUSTOMER, reference: "SST-ABCD1234" }), "BOOKING_NOT_FOUND");
    await expectPaymentError(createPaymentOrder({ ...deps(), customerId: CUSTOMER, reference: "bad" }), "BOOKING_NOT_FOUND");
  });

  it("charges the amount stored on the booking and reuses the open order", async () => {
    const first = await createPaymentOrder({ ...deps(), customerId: CUSTOMER, reference: "SST-ABCD1234" });
    expect(first).toMatchObject({ amountPaise: 150_000, paymentKind: "INITIAL", keyId: "rzp_test_fake", timeoutSeconds: 480 });
    const second = await createPaymentOrder({ ...deps(), customerId: CUSTOMER, reference: "SST-ABCD1234" });
    expect(second.orderId).toBe(first.orderId);
    expect(gateway.orders).toHaveLength(1);
  });

  it("uses the order another request stored first", async () => {
    repository.insertConflict = true;
    const order = await createPaymentOrder({ ...deps(), customerId: CUSTOMER, reference: "SST-ABCD1234" });
    expect(order.orderId).toBe("order_Winner123");
  });

  it("refuses to start paying when the seat hold has run out", async () => {
    repository.bookings[0].holdExpiresAt = new Date(NOW.getTime() + 10_000);
    await expectPaymentError(createPaymentOrder({ ...deps(), customerId: CUSTOMER, reference: "SST-ABCD1234" }), "SEAT_HOLD_EXPIRED");
  });

  it("asks for the balance once the advance is paid, and nothing once fully paid", async () => {
    Object.assign(repository.bookings[0], { status: "BALANCE_PENDING", amountPaidPaise: 150_000, holdExpiresAt: null });
    const order = await createPaymentOrder({ ...deps(), customerId: CUSTOMER, reference: "SST-ABCD1234" });
    expect(order).toMatchObject({ amountPaise: 350_000, paymentKind: "BALANCE", timeoutSeconds: null });
    Object.assign(repository.bookings[0], { status: "CONFIRMED", amountPaidPaise: 500_000 });
    await expectPaymentError(createPaymentOrder({ ...deps(), customerId: CUSTOMER, reference: "SST-ABCD1234" }), "PAYMENT_NOT_DUE");
  });
});

describe("confirmCheckoutPayment", () => {
  const ORDER = "order_Fake1abc";
  const PAYMENT = "pay_TestPayment1";
  const validBody = () => ({ orderId: ORDER, paymentId: PAYMENT, signature: sign(config.keySecret, `${ORDER}|${PAYMENT}`) });
  const confirmDeps = (body: unknown = validBody()) => ({ repository, gateway, config, customerId: CUSTOMER, reference: "SST-ABCD1234", body });

  beforeEach(() => {
    repository.payments.push({ bookingId: "booking-1", kind: "INITIAL", orderId: ORDER, amountPaise: 150_000, status: "CREATED" });
    gateway.payments.set(PAYMENT, { id: PAYMENT, order_id: ORDER, amount: 150_000, currency: "INR", status: "captured" });
  });

  it("records a verified, captured payment", async () => {
    const result = await confirmCheckoutPayment(confirmDeps());
    expect(result).toEqual({ reference: "SST-ABCD1234", status: "CONFIRMED", needsReview: false });
    expect(repository.recorded).toEqual([expect.objectContaining({ orderId: ORDER, paymentId: PAYMENT, amountPaise: 150_000, source: "CHECKOUT" })]);
  });

  it("reports a recorded payment for the confirmation email, but not one that needs review", async () => {
    const reported: string[] = [];
    const onPaymentRecorded = (reference: string) => void reported.push(reference);
    await confirmCheckoutPayment({ ...confirmDeps(), onPaymentRecorded });
    repository.recordResult = "ALREADY_RECORDED";
    await confirmCheckoutPayment({ ...confirmDeps(), onPaymentRecorded });
    expect(reported).toEqual(["SST-ABCD1234", "SST-ABCD1234"]);
    for (const code of ["NEEDS_REVIEW", "DUPLICATE_PAYMENT"] as const) {
      repository.recordResult = code;
      await confirmCheckoutPayment({ ...confirmDeps(), onPaymentRecorded });
    }
    expect(reported).toHaveLength(2);
  });

  it("still confirms the payment if the follow-up fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await confirmCheckoutPayment({ ...confirmDeps(), onPaymentRecorded: () => { throw new Error("no email"); } });
    expect(result.status).toBe("CONFIRMED");
    log.mockRestore();
  });

  it("rejects a forged signature without recording anything", async () => {
    await expectPaymentError(confirmCheckoutPayment(confirmDeps({ ...validBody(), signature: sign("wrong", `${ORDER}|${PAYMENT}`) })), "PAYMENT_NOT_VERIFIED");
    expect(repository.recorded).toHaveLength(0);
  });

  it("rejects an order that belongs to a different booking", async () => {
    repository.payments[0].bookingId = "booking-2";
    await expectPaymentError(confirmCheckoutPayment(confirmDeps()), "PAYMENT_NOT_VERIFIED");
  });

  it("rejects a payment whose amount or order differs from the stored order", async () => {
    gateway.payments.set(PAYMENT, { id: PAYMENT, order_id: ORDER, amount: 100, currency: "INR", status: "captured" });
    await expectPaymentError(confirmCheckoutPayment(confirmDeps()), "PAYMENT_NOT_VERIFIED");
    expect(repository.recorded).toHaveLength(0);
  });

  it("captures an authorised payment, and refuses one that failed", async () => {
    gateway.payments.set(PAYMENT, { id: PAYMENT, order_id: ORDER, amount: 150_000, currency: "INR", status: "authorized" });
    await confirmCheckoutPayment(confirmDeps());
    expect(gateway.captured).toEqual([PAYMENT]);

    repository.recorded = [];
    gateway.payments.set(PAYMENT, { id: PAYMENT, order_id: ORDER, amount: 150_000, currency: "INR", status: "failed" });
    await expectPaymentError(confirmCheckoutPayment(confirmDeps()), "PAYMENT_NOT_COMPLETED");
    expect(repository.recorded).toHaveLength(0);
  });

  it("flags payments the office must review", async () => {
    repository.recordResult = "NEEDS_REVIEW";
    expect((await confirmCheckoutPayment(confirmDeps())).needsReview).toBe(true);
  });

  it("rejects malformed input", async () => {
    await expectPaymentError(confirmCheckoutPayment(confirmDeps({ orderId: "x", paymentId: "y", signature: "z" })), "INVALID_REQUEST");
  });
});

describe("handleRazorpayWebhook", () => {
  const ORDER = "order_Fake1abc";
  const event = (overrides: object = {}) =>
    JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_Webhook1", order_id: ORDER, amount: 150_000, currency: "INR", status: "captured", ...overrides } } },
    });
  const deliver = (rawBody: string, eventId = "evt_1", signature = sign(config.webhookSecret!, rawBody)) =>
    handleRazorpayWebhook({ repository, gateway, config, rawBody, signature, eventId });

  beforeEach(() => {
    repository.payments.push({ bookingId: "booking-1", kind: "INITIAL", orderId: ORDER, amountPaise: 150_000, status: "CREATED" });
  });

  it("is switched off until a webhook secret is configured", async () => {
    await expectPaymentError(
      handleRazorpayWebhook({ repository, gateway, config: { ...config, webhookSecret: null }, rawBody: event(), signature: "x", eventId: "evt_1" }),
      "PAYMENTS_UNAVAILABLE",
    );
  });

  it("rejects an unsigned or tampered event", async () => {
    await expectPaymentError(deliver(event(), "evt_1", sign("wrong", event())), "INVALID_REQUEST");
    expect(repository.recorded).toHaveLength(0);
  });

  it("records a captured payment once, however many times Razorpay sends it", async () => {
    await deliver(event());
    await deliver(event());
    expect(repository.recorded).toEqual([expect.objectContaining({ paymentId: "pay_Webhook1", source: "WEBHOOK" })]);
    expect(repository.events.get("evt_1")).toEqual({ processed: true, error: null });
  });

  it("ignores orders this site did not create", async () => {
    await deliver(event({ order_id: "order_Elsewhere1" }));
    expect(repository.recorded).toHaveLength(0);
  });

  it("logs a payment whose amount does not match, without applying it or asking for a retry", async () => {
    await expect(deliver(event({ amount: 1 }))).resolves.toEqual({ handled: false });
    expect(repository.recorded).toHaveLength(0);
    expect(repository.events.get("evt_1")).toEqual({ processed: true, error: "PAYMENT_NOT_VERIFIED" });
  });

  it("leaves the event open for Razorpay to retry when capture fails", async () => {
    gateway.failFetch = true;
    gateway.capturePayment = async () => {
      throw new PaymentError("PAYMENTS_UNAVAILABLE");
    };
    await expectPaymentError(deliver(event({ status: "authorized" })), "PAYMENTS_UNAVAILABLE");
    expect(repository.events.get("evt_1")).toEqual({ processed: false, error: "PAYMENTS_UNAVAILABLE" });
  });

  it("accepts an authorized event when Razorpay has already captured the payment", async () => {
    gateway.capturePayment = async (paymentId) => {
      gateway.payments.set(paymentId, { id: paymentId, order_id: ORDER, amount: 150_000, currency: "INR", status: "captured" });
      throw new PaymentError("PAYMENTS_UNAVAILABLE");
    };
    await deliver(event({ status: "authorized" }));
    expect(repository.recorded).toHaveLength(1);
    expect(repository.events.get("evt_1")).toEqual({ processed: true, error: null });
  });
});
