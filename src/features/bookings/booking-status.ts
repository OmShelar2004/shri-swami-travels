/**
 * Booking lifecycle. Values mirror the `public.booking_status` enum; the API
 * exposes them in lower case. Payment status is a separate field
 * (`public.booking_payment_status`) and never implies a booking status by itself.
 */
export const BOOKING_STATUSES = [
  "PENDING_PAYMENT",
  "CONFIRMED",
  "BALANCE_PENDING",
  "COMPLETED",
  "PAYMENT_FAILED",
  "CANCELLED",
  "EXPIRED",
  "CANCELLATION_REQUESTED",
  "REFUND_PENDING",
  "REFUNDED",
] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export type BookingPaymentStatus = "UNPAID" | "PARTIALLY_PAID" | "PAID" | "PARTIALLY_REFUNDED" | "REFUNDED";

/**
 * Allowed transitions. Only creation (→ PENDING_PAYMENT) and hold expiry
 * (PENDING_PAYMENT → EXPIRED) are performed in Milestone 3; the rest document
 * the contract for the payment, cancellation and refund milestones.
 *
 * - Full plan: PENDING_PAYMENT → CONFIRMED once the full amount is verified.
 * - Advance plan: PENDING_PAYMENT → BALANCE_PENDING once the 30% is verified,
 *   then BALANCE_PENDING → CONFIRMED once the balance is verified.
 * - EXPIRED → CONFIRMED / BALANCE_PENDING only for a verified late payment whose
 *   seats could be reallocated.
 */
export const BOOKING_TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  PENDING_PAYMENT: ["CONFIRMED", "BALANCE_PENDING", "PAYMENT_FAILED", "EXPIRED", "CANCELLED"],
  PAYMENT_FAILED: ["PENDING_PAYMENT", "EXPIRED", "CANCELLED"],
  EXPIRED: ["CONFIRMED", "BALANCE_PENDING"],
  BALANCE_PENDING: ["CONFIRMED", "CANCELLATION_REQUESTED", "CANCELLED"],
  CONFIRMED: ["COMPLETED", "CANCELLATION_REQUESTED"],
  CANCELLATION_REQUESTED: ["CONFIRMED", "BALANCE_PENDING", "CANCELLED", "REFUND_PENDING"],
  CANCELLED: ["REFUND_PENDING"],
  REFUND_PENDING: ["REFUNDED"],
  REFUNDED: [],
  COMPLETED: [],
};

export function canTransitionBooking(from: BookingStatus, to: BookingStatus) {
  return BOOKING_TRANSITIONS[from].includes(to);
}

export function toApiStatus(status: BookingStatus | BookingPaymentStatus) {
  return status.toLowerCase();
}
