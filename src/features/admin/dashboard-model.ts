import type { BookingStatus } from "@/features/bookings/booking-status";

/** Pure helpers for the read-only admin dashboard (no database access here). */

export const paymentStatusLabels: Record<string, string> = {
  UNPAID: "Unpaid",
  PARTIALLY_PAID: "Partly paid",
  PAID: "Paid",
  PARTIALLY_REFUNDED: "Partly refunded",
  REFUNDED: "Refunded",
};

export const bookingStatusLabels: Record<string, string> = {
  PENDING_PAYMENT: "Awaiting payment",
  HOLD_LAPSED: "Hold lapsed (unpaid)",
  CONFIRMED: "Confirmed",
  BALANCE_PENDING: "Balance due",
  COMPLETED: "Completed",
  PAYMENT_FAILED: "Payment failed",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
  CANCELLATION_REQUESTED: "Cancellation requested",
  REFUND_PENDING: "Refund pending",
  REFUNDED: "Refunded",
};

export const BOOKING_STATUS_FILTERS = [
  "PENDING_PAYMENT", "CONFIRMED", "BALANCE_PENDING", "CANCELLATION_REQUESTED", "REFUND_PENDING",
  "REFUNDED", "CANCELLED", "EXPIRED", "PAYMENT_FAILED", "COMPLETED",
] as const satisfies readonly BookingStatus[];

export type BookingStatusFilter = (typeof BOOKING_STATUS_FILTERS)[number];

export const OPEN_CANCELLATION_STATUSES = ["REQUESTED", "AWAITING_CUSTOMER_DECISION", "APPROVED", "PROCESSING"] as const;

/**
 * An unpaid booking whose 10-minute hold has passed is still stored as PENDING_PAYMENT until the
 * expiry clean-up runs. Show it honestly instead of as "Awaiting payment".
 */
export function displayBookingStatus(status: string, holdExpiresAt: string | null, now: Date): string {
  if (status === "PENDING_PAYMENT" && holdExpiresAt && new Date(holdExpiresAt).getTime() <= now.getTime()) return "HOLD_LAPSED";
  return status;
}

/**
 * Keeps only characters that can appear in a name, phone, email or booking reference, so the
 * search text can be placed safely inside a database filter. Returns null when nothing is left.
 */
export function cleanSearch(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.normalize("NFKC").replace(/[^\p{L}\p{M}\p{N} @.+_-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return cleaned.length >= 2 ? cleaned : null;
}

/** PostgREST `or` filter matching the search in reference, name, email or phone (case-insensitive). */
export function bookingSearchFilter(search: string): string {
  const value = `"%${search}%"`;
  return ["booking_code", "full_name", "email", "mobile_number"].map((column) => `${column}.ilike.${value}`).join(",");
}

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Midnight in India time at the start of the day containing `now`, `daysBack` days earlier. */
export function istDayStart(now: Date, daysBack = 0): Date {
  const istMidnight = Math.floor((now.getTime() + IST_OFFSET_MS) / DAY_MS) * DAY_MS;
  return new Date(istMidnight - IST_OFFSET_MS - daysBack * DAY_MS);
}

export function readStatusFilter(raw: unknown): BookingStatusFilter | null {
  return typeof raw === "string" && (BOOKING_STATUS_FILTERS as readonly string[]).includes(raw) ? (raw as BookingStatusFilter) : null;
}

export function readPage(raw: unknown): number {
  const page = typeof raw === "string" ? Number.parseInt(raw, 10) : 1;
  return Number.isSafeInteger(page) && page >= 1 && page <= 1000 ? page : 1;
}

export const BOOKINGS_PAGE_SIZE = 50;
