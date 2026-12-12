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
