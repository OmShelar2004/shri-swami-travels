import { getBookingRequestContext } from "@/features/bookings/booking-context";
import { bookingErrorResponse, jsonResponse } from "@/features/bookings/booking-http";
import { getCustomerBookingTerms } from "@/features/bookings/booking-service";
import { toApiStatus } from "@/features/bookings/booking-status";

/** The booking terms the signed-in customer accepted for their own booking, and any cancellation in progress. */
export async function GET(_request: Request, context: { params: Promise<{ reference: string }> }) {
  try {
    const { reference } = await context.params;
    const { customerId, repository } = await getBookingRequestContext();
    const terms = await getCustomerBookingTerms({ repository, customerId, reference: reference.toUpperCase() });
    return jsonResponse({ terms: { ...terms, status: toApiStatus(terms.status) } }, 200);
  } catch (error) {
    return bookingErrorResponse(error);
  }
}
