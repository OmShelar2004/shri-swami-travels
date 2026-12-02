import { NextResponse } from "next/server";
import { siteConfig } from "@/config/site";
import { BookingError } from "./booking-errors";
import type { CustomerBooking } from "./booking-service";
import { toApiStatus } from "./booking-status";

export const MAX_BOOKING_REQUEST_BYTES = 24_000;

export function jsonResponse(body: object, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export function hasAllowedOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  return origin === new URL(request.url).origin || origin === siteConfig.siteUrl;
}

const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 20;
const attemptsByClient = new Map<string, { count: number; resetAt: number }>();

/**
 * Best-effort per-IP limit for booking attempts on this server instance. The durable
 * per-customer limits live in the database (enforce_customer_booking_limits).
 */
export function takeBookingRateLimitToken(request: Request, now = Date.now()) {
  const clientId = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    ?? request.headers.get("x-real-ip")
    ?? "unknown";
  if (attemptsByClient.size > 10_000) {
    for (const [key, entry] of attemptsByClient) if (entry.resetAt <= now) attemptsByClient.delete(key);
  }
  const current = attemptsByClient.get(clientId);
  if (!current || current.resetAt <= now) {
    attemptsByClient.set(clientId, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (current.count >= RATE_LIMIT_MAX_REQUESTS) return false;
  current.count += 1;
  return true;
}

export function bookingErrorResponse(error: unknown) {
  const bookingError = error instanceof BookingError ? error : new BookingError("UNAVAILABLE");
  return jsonResponse({ error: { code: bookingError.code, message: bookingError.message } }, bookingError.status);
}

/** Customer-facing JSON. Internal ids, idempotency keys and fingerprints are never returned. */
export function serializeBooking(booking: CustomerBooking) {
  return {
    ...booking,
    status: toApiStatus(booking.status),
    paymentStatus: toApiStatus(booking.paymentStatus),
    paymentPlan: booking.paymentPlan.toLowerCase(),
  };
}
