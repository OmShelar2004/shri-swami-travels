import { hasAllowedOrigin, jsonResponse } from "@/features/bookings/booking-http";
import { toApiStatus } from "@/features/bookings/booking-status";
import { PaymentError } from "@/features/payments/payment-errors";
import { MAX_PAYMENT_REQUEST_BYTES, getPaymentRequestContext, paymentErrorResponse } from "@/features/payments/payment-http";
import { confirmCheckoutPayment } from "@/features/payments/payment-service";

/**
 * Confirm a payment after Razorpay Checkout reports success. The server checks the
 * signature and asks Razorpay for the payment before the booking is updated.
 */
export async function POST(request: Request, context: { params: Promise<{ reference: string }> }) {
  if (!hasAllowedOrigin(request)) return jsonResponse({ error: { code: "FORBIDDEN", message: "This request was rejected." } }, 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return paymentErrorResponse(new PaymentError("INVALID_REQUEST"));
  }
  if (Number(request.headers.get("content-length") ?? 0) > MAX_PAYMENT_REQUEST_BYTES) {
    return paymentErrorResponse(new PaymentError("INVALID_REQUEST"));
  }
  try {
    const { reference } = await context.params;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new PaymentError("INVALID_REQUEST");
    }
    const { customerId, config, gateway, repository, onPaymentRecorded } = await getPaymentRequestContext();
    const result = await confirmCheckoutPayment({ customerId, config, gateway, repository, reference: reference.toUpperCase(), body, onPaymentRecorded });
    return jsonResponse({ payment: { reference: result.reference, status: toApiStatus(result.status), needsReview: result.needsReview } }, 200);
  } catch (error) {
    return paymentErrorResponse(error);
  }
}
