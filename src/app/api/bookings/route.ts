import { takeRateLimitToken } from "@/lib/rate-limit";
import { getBookingRequestContext } from "@/features/bookings/booking-context";
import { BookingError } from "@/features/bookings/booking-errors";
import {
  MAX_BOOKING_REQUEST_BYTES,
  bookingErrorResponse,
  hasAllowedOrigin,
  jsonResponse,
  serializeBooking,
} from "@/features/bookings/booking-http";
import { createBooking, listCustomerBookings } from "@/features/bookings/booking-service";
import { isOnlineBookingEnabled } from "@/features/bookings/online-booking";
import { findSiteTour } from "@/features/bookings/site-tours";

/** Create a booking for the signed-in customer and hold seats for the time set in the published policy. */
export async function POST(request: Request) {
  if (!isOnlineBookingEnabled()) return bookingErrorResponse(new BookingError("ONLINE_BOOKING_DISABLED"));
  if (!hasAllowedOrigin(request)) return jsonResponse({ error: { code: "FORBIDDEN", message: "This request was rejected." } }, 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return bookingErrorResponse(new BookingError("INVALID_REQUEST"));
  }
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BOOKING_REQUEST_BYTES) {
    return bookingErrorResponse(new BookingError("INVALID_REQUEST"));
  }
  if (!(await takeRateLimitToken("booking", request)).allowed) {
    return bookingErrorResponse(new BookingError("BOOKING_RATE_LIMITED"));
  }

  try {
    const { customerId, repository } = await getBookingRequestContext();
    if (!customerId) throw new BookingError("UNAUTHENTICATED");

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new BookingError("INVALID_REQUEST");
    }

    const { booking, replayed } = await createBooking({ repository, customerId, body, findTour: findSiteTour });
    return jsonResponse({ booking: serializeBooking(booking), replayed }, replayed ? 200 : 201);
  } catch (error) {
    return bookingErrorResponse(error);
  }
}

/** List the signed-in customer's own bookings. */
export async function GET() {
  try {
    const { customerId, repository } = await getBookingRequestContext();
    const bookings = await listCustomerBookings({ repository, customerId });
    return jsonResponse({ bookings: bookings.map(serializeBooking) }, 200);
  } catch (error) {
    return bookingErrorResponse(error);
  }
}
