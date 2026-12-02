import { getBookingRequestContext } from "@/features/bookings/booking-context";
import { bookingErrorResponse, jsonResponse, serializeBooking } from "@/features/bookings/booking-http";
import { getCustomerBooking } from "@/features/bookings/booking-service";

/** Fetch one booking by its customer-facing reference, only if it belongs to the signed-in customer. */
export async function GET(_request: Request, context: { params: Promise<{ reference: string }> }) {
  try {
    const { reference } = await context.params;
    const { customerId, repository } = await getBookingRequestContext();
    const booking = await getCustomerBooking({ repository, customerId, reference: reference.toUpperCase() });
    return jsonResponse({ booking: serializeBooking(booking) }, 200);
  } catch (error) {
    return bookingErrorResponse(error);
  }
}
