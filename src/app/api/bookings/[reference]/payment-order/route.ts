import { hasAllowedOrigin, jsonResponse } from "@/features/bookings/booking-http";
import { isOnlineBookingEnabled } from "@/features/bookings/online-booking";
import { PaymentError } from "@/features/payments/payment-errors";
import { getPaymentRequestContext, paymentErrorResponse } from "@/features/payments/payment-http";
import { createPaymentOrder } from "@/features/payments/payment-service";
import { getLanguage } from "@/i18n/server";

/**
 * Start paying for the signed-in customer's booking. The amount is whatever the stored
 * booking owes now (advance/full, or the balance); nothing about price comes from the browser.
 */
export async function POST(request: Request, context: { params: Promise<{ reference: string }> }) {
  if (!isOnlineBookingEnabled()) return paymentErrorResponse(new PaymentError("PAYMENTS_UNAVAILABLE"));
  if (!hasAllowedOrigin(request)) return jsonResponse({ error: { code: "FORBIDDEN", message: "This request was rejected." } }, 403);
  try {
    const { reference } = await context.params;
    const { customerId, config, gateway, repository, rememberLanguage } = await getPaymentRequestContext();
    const order = await createPaymentOrder({ customerId, config, gateway, repository, reference: reference.toUpperCase() });
    rememberLanguage(order.reference, await getLanguage());
    return jsonResponse({ order }, 200);
  } catch (error) {
    return paymentErrorResponse(error);
  }
}
