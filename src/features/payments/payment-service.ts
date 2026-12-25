import { createHash } from "node:crypto";
import { z } from "zod";
import type { BookingStatus } from "@/features/bookings/booking-status";
import { BOOKING_REFERENCE_PATTERN } from "@/features/bookings/booking-service";
import type { PaymentPlan } from "@/features/bookings/pricing";
import { PaymentError } from "./payment-errors";
import type { RazorpayConfig } from "./razorpay-config";
import type { RazorpayGateway, RazorpayPayment } from "./razorpay-gateway";
import { isValidCheckoutSignature, isValidWebhookSignature } from "./razorpay-signature";

export type PaymentKind = "INITIAL" | "BALANCE";

/** Seconds of seat hold a customer must have left to start paying. */
const MIN_HOLD_SECONDS_TO_PAY = 30;

export type BookingForPayment = {
  id: string;
  reference: string;
  status: BookingStatus;
  paymentPlan: PaymentPlan;
  amountPaidPaise: number;
  initialAmountDuePaise: number;
  balanceAmountDuePaise: number;
  holdExpiresAt: Date | null;
  packageTitle: string | null;
  contact: { fullName: string; email: string; mobileNumber: string };
};

export type StoredPayment = { bookingId: string; kind: PaymentKind; orderId: string; amountPaise: number; status: string };

export type RecordPaymentResult = {
  code: "RECORDED" | "ALREADY_RECORDED" | "NEEDS_REVIEW" | "DUPLICATE_PAYMENT" | "AMOUNT_MISMATCH" | "UNKNOWN_ORDER";
  bookingReference: string | null;
  status: BookingStatus | null;
};

export interface PaymentRepository {
  expireStaleBookings(): Promise<void>;
  /** Only returns the booking if it belongs to this customer. */
  findBookingForPayment(customerId: string, reference: string): Promise<BookingForPayment | null>;
  findOpenPayment(bookingId: string, kind: PaymentKind): Promise<StoredPayment | null>;
  /** Returns false if another open order for this booking instalment was stored first. */
  insertPayment(input: { bookingId: string; kind: PaymentKind; orderId: string; amountPaise: number }): Promise<boolean>;
  findPaymentByOrderId(orderId: string): Promise<StoredPayment | null>;
  recordPayment(input: {
    orderId: string;
    paymentId: string;
    amountPaise: number;
    currency: string;
    payload: object;
    source: "CHECKOUT" | "WEBHOOK";
  }): Promise<RecordPaymentResult>;
  /** Stores a webhook event once. Returns true if it was already fully processed. */
  saveWebhookEvent(input: { eventId: string; eventType: string; payload: object }): Promise<boolean>;
  /** processed=false leaves the event open, so Razorpay's retry processes it again. */
  markWebhookEvent(eventId: string, result: { processed: boolean; error: string | null }): Promise<void>;
}

/** Told about each booking whose payment is safely recorded, e.g. to email the customer. */
export type OnPaymentRecorded = (bookingReference: string) => void;

type Deps = { repository: PaymentRepository; gateway: RazorpayGateway; config: RazorpayConfig };

/**
 * Also runs for a payment that was already recorded, so a repeat report can finish a
 * confirmation email that failed the first time. Never lets a problem there fail the payment.
 */
function reportRecordedPayment(result: RecordPaymentResult, onPaymentRecorded: OnPaymentRecorded | undefined) {
  if (!onPaymentRecorded || !result.bookingReference) return;
  if (result.code !== "RECORDED" && result.code !== "ALREADY_RECORDED") return;
  try {
    onPaymentRecorded(result.bookingReference);
  } catch (error) {
    console.error("Payment follow-up failed", error instanceof Error ? error.name : "unknown error");
  }
}

function requireCustomer(customerId: string | null) {
  if (!customerId) throw new PaymentError("UNAUTHENTICATED");
  return customerId;
}

async function findCustomerBooking(repository: PaymentRepository, customerId: string, reference: string) {
  if (!BOOKING_REFERENCE_PATTERN.test(reference)) throw new PaymentError("BOOKING_NOT_FOUND");
  const booking = await repository.findBookingForPayment(customerId, reference);
  if (!booking) throw new PaymentError("BOOKING_NOT_FOUND");
  return booking;
}

/** Which instalment is due now, and how much. Amounts always come from the stored booking. */
export function paymentDue(booking: BookingForPayment, now: Date): { kind: PaymentKind; amountPaise: number } {
  if (booking.status === "PENDING_PAYMENT" && booking.amountPaidPaise === 0 && booking.initialAmountDuePaise > 0) {
    const holdLeft = booking.holdExpiresAt ? booking.holdExpiresAt.getTime() - now.getTime() : 0;
    if (holdLeft < MIN_HOLD_SECONDS_TO_PAY * 1000) throw new PaymentError("SEAT_HOLD_EXPIRED");
    return { kind: "INITIAL", amountPaise: booking.initialAmountDuePaise };
  }
  if (booking.status === "BALANCE_PENDING" && booking.balanceAmountDuePaise > 0) {
    return { kind: "BALANCE", amountPaise: booking.balanceAmountDuePaise };
  }
  throw new PaymentError("PAYMENT_NOT_DUE");
}

export type CheckoutOrder = {
  keyId: string;
  orderId: string;
  amountPaise: number;
  currency: "INR";
  reference: string;
  paymentKind: PaymentKind;
  description: string;
  prefill: { name: string; email: string; contact: string };
  /** Seconds the checkout may stay open (the remaining seat hold); null for balance payments. */
  timeoutSeconds: number | null;
};

/** Creates (or reuses) the Razorpay order for whatever this booking owes right now. */
export async function createPaymentOrder(
  input: Deps & { customerId: string | null; reference: string; now?: Date },
): Promise<CheckoutOrder> {
  const customerId = requireCustomer(input.customerId);
  const now = input.now ?? new Date();
  await input.repository.expireStaleBookings();
  const booking = await findCustomerBooking(input.repository, customerId, input.reference);
  const due = paymentDue(booking, now);

  let orderId: string | null = null;
  const existing = await input.repository.findOpenPayment(booking.id, due.kind);
  if (existing && existing.amountPaise === due.amountPaise) orderId = existing.orderId;
  else if (existing) throw new PaymentError("PAYMENTS_UNAVAILABLE");

  if (!orderId) {
    const order = await input.gateway.createOrder({
      amountPaise: due.amountPaise,
      receipt: `${booking.reference}-${due.kind === "INITIAL" ? "I" : "B"}`,
      notes: { booking_reference: booking.reference, payment_kind: due.kind },
    });
    if (order.amount !== due.amountPaise || order.currency !== "INR") throw new PaymentError("PAYMENTS_UNAVAILABLE");
    const stored = await input.repository.insertPayment({ bookingId: booking.id, kind: due.kind, orderId: order.id, amountPaise: due.amountPaise });
    if (stored) orderId = order.id;
    else {
      // Two tabs asked at once; use the order the other request stored.
      const winner = await input.repository.findOpenPayment(booking.id, due.kind);
      if (!winner || winner.amountPaise !== due.amountPaise) throw new PaymentError("PAYMENTS_UNAVAILABLE");
      orderId = winner.orderId;
    }
  }

  return {
    keyId: input.config.keyId,
    orderId,
    amountPaise: due.amountPaise,
    currency: "INR",
    reference: booking.reference,
    paymentKind: due.kind,
    description: booking.packageTitle ?? booking.reference,
    prefill: { name: booking.contact.fullName, email: booking.contact.email, contact: booking.contact.mobileNumber },
    timeoutSeconds:
      due.kind === "INITIAL" && booking.holdExpiresAt
        ? Math.max(MIN_HOLD_SECONDS_TO_PAY, Math.floor((booking.holdExpiresAt.getTime() - now.getTime()) / 1000))
        : null,
  };
}

const checkoutResultSchema = z.object({
  orderId: z.string().regex(/^order_[A-Za-z0-9]{6,40}$/),
  paymentId: z.string().regex(/^pay_[A-Za-z0-9]{6,40}$/),
  signature: z.string().regex(/^[a-fA-F0-9]{64}$/),
});

/** Payment details Razorpay reports must match the order we created, exactly. */
function assertMatchesOrder(payment: RazorpayPayment, stored: StoredPayment) {
  if (payment.order_id !== stored.orderId || payment.amount !== stored.amountPaise || payment.currency !== "INR") {
    throw new PaymentError("PAYMENT_NOT_VERIFIED");
  }
}

/**
 * Captures an authorised payment (for accounts without automatic capture). Razorpay refuses the
 * capture if the payment was captured in the meantime (automatic capture, or a webhook that
 * still says "authorized"), so on failure its current state decides.
 */
async function ensureCaptured(gateway: RazorpayGateway, payment: RazorpayPayment, stored: StoredPayment) {
  if (payment.status !== "authorized") return payment;
  let latest: RazorpayPayment;
  try {
    latest = await gateway.capturePayment(payment.id, stored.amountPaise);
  } catch (error) {
    latest = await gateway.fetchPayment(payment.id);
    if (latest.status === "authorized") throw error;
  }
  assertMatchesOrder(latest, stored);
  return latest;
}

export type ConfirmedPayment = { reference: string; status: BookingStatus; needsReview: boolean };

/**
 * Called by the browser after Razorpay Checkout succeeds. Never trusts the browser:
 * checks the signature, then asks Razorpay for the payment and checks order and amount.
 */
export async function confirmCheckoutPayment(
  input: Deps & { customerId: string | null; reference: string; body: unknown; onPaymentRecorded?: OnPaymentRecorded },
): Promise<ConfirmedPayment> {
  const customerId = requireCustomer(input.customerId);
  const parsed = checkoutResultSchema.safeParse(input.body);
  if (!parsed.success) throw new PaymentError("INVALID_REQUEST");
  const { orderId, paymentId, signature } = parsed.data;

  const booking = await findCustomerBooking(input.repository, customerId, input.reference);
  const stored = await input.repository.findPaymentByOrderId(orderId);
  if (!stored || stored.bookingId !== booking.id) throw new PaymentError("PAYMENT_NOT_VERIFIED");
  if (!isValidCheckoutSignature({ orderId, paymentId, signature, keySecret: input.config.keySecret })) {
    throw new PaymentError("PAYMENT_NOT_VERIFIED");
  }

  let payment = await input.gateway.fetchPayment(paymentId);
  assertMatchesOrder(payment, stored);
  payment = await ensureCaptured(input.gateway, payment, stored);
  if (payment.status !== "captured") throw new PaymentError("PAYMENT_NOT_COMPLETED");

  const result = await input.repository.recordPayment({
    orderId,
    paymentId,
    amountPaise: payment.amount,
    currency: payment.currency,
    payload: payment,
    source: "CHECKOUT",
  });
  if (result.code === "AMOUNT_MISMATCH" || result.code === "UNKNOWN_ORDER" || !result.status) {
    throw new PaymentError("PAYMENT_NOT_VERIFIED");
  }
  reportRecordedPayment(result, input.onPaymentRecorded);
  return {
    reference: booking.reference,
    status: result.status,
    needsReview: result.code === "NEEDS_REVIEW" || result.code === "DUPLICATE_PAYMENT",
  };
}

type WebhookPayment = { id?: unknown; order_id?: unknown; amount?: unknown; currency?: unknown; status?: unknown };

/**
 * Razorpay webhook: the durable backup if the customer closes the browser before the
 * checkout callback reaches us. Each event is stored once and applied idempotently.
 */
export async function handleRazorpayWebhook(
  input: Deps & { rawBody: string; signature: string | null; eventId: string | null; onPaymentRecorded?: OnPaymentRecorded },
): Promise<{ handled: boolean }> {
  const webhookSecret = input.config.webhookSecret;
  if (!webhookSecret) throw new PaymentError("PAYMENTS_UNAVAILABLE");
  if (!input.signature || !isValidWebhookSignature({ rawBody: input.rawBody, signature: input.signature, webhookSecret })) {
    throw new PaymentError("INVALID_REQUEST");
  }

  let event: { event?: unknown; payload?: { payment?: { entity?: WebhookPayment } } };
  try {
    event = JSON.parse(input.rawBody);
  } catch {
    throw new PaymentError("INVALID_REQUEST");
  }
  const eventType = typeof event.event === "string" ? event.event : "unknown";
  const eventId = input.eventId?.slice(0, 200) || createHash("sha256").update(input.rawBody).digest("hex");

  const alreadyProcessed = await input.repository.saveWebhookEvent({ eventId, eventType, payload: event });
  if (alreadyProcessed) return { handled: true };

  try {
    const entity = event.payload?.payment?.entity;
    const isPaymentEvent = ["payment.captured", "payment.authorized", "order.paid"].includes(eventType);
    if (isPaymentEvent && entity && typeof entity.id === "string" && typeof entity.order_id === "string") {
      const stored = await input.repository.findPaymentByOrderId(entity.order_id);
      // Orders created elsewhere in the Razorpay account are not ours to apply.
      if (stored) {
        let payment: RazorpayPayment = {
          id: entity.id,
          order_id: entity.order_id,
          amount: Number(entity.amount),
          currency: String(entity.currency),
          status: String(entity.status),
        };
        assertMatchesOrder(payment, stored);
        payment = await ensureCaptured(input.gateway, payment, stored);
        if (payment.status === "captured") {
          const result = await input.repository.recordPayment({
            orderId: payment.order_id!,
            paymentId: payment.id,
            amountPaise: payment.amount,
            currency: payment.currency,
            payload: entity,
            source: "WEBHOOK",
          });
          reportRecordedPayment(result, input.onPaymentRecorded);
        }
      }
    }
    await input.repository.markWebhookEvent(eventId, { processed: true, error: null });
    return { handled: true };
  } catch (error) {
    // A payment that does not match its order will never match: log it and stop.
    if (error instanceof PaymentError && error.code === "PAYMENT_NOT_VERIFIED") {
      await input.repository.markWebhookEvent(eventId, { processed: true, error: error.code });
      return { handled: false };
    }
    // Anything else (Razorpay or database briefly down): leave it open so Razorpay retries.
    const code = error instanceof PaymentError ? error.code : "PROCESSING_FAILED";
    await input.repository.markWebhookEvent(eventId, { processed: false, error: code });
    throw error;
  }
}
