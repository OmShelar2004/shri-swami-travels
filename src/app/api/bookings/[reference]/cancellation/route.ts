import { takeRateLimitToken } from "@/lib/rate-limit";
import { getBookingRequestContext } from "@/features/bookings/booking-context";
import { BookingError } from "@/features/bookings/booking-errors";
import {
  bookingErrorResponse,
  hasAllowedOrigin,
  jsonResponse,
} from "@/features/bookings/booking-http";
import { requestCustomerCancellation } from "@/features/bookings/booking-service";
import { toApiStatus } from "@/features/bookings/booking-status";

/**
 * The signed-in customer asks to cancel their own booking. This only records the request with the
 * refund worked out from the terms they accepted; an owner admin approves or rejects it later.
 */
export async function POST(request: Request, context: { params: Promise<{ reference: string }> }) {
  if (!hasAllowedOrigin(request)) return jsonResponse({ error: { code: "FORBIDDEN", message: "This request was rejected." } }, 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return bookingErrorResponse(new BookingError("INVALID_REQUEST"));
  }
  if (!(await takeRateLimitToken("booking", request)).allowed) return bookingErrorResponse(new BookingError("BOOKING_RATE_LIMITED"));

  try {
    const { reference } = await context.params;
    const { customerId, repository } = await getBookingRequestContext();
    if (!customerId) throw new BookingError("UNAUTHENTICATED");
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new BookingError("INVALID_REQUEST");
    }
    const terms = await requestCustomerCancellation({ repository, customerId, reference: reference.toUpperCase(), body });
    return jsonResponse({ terms: { ...terms, status: toApiStatus(terms.status) } }, 201);
  } catch (error) {
    return bookingErrorResponse(error);
  }
}
