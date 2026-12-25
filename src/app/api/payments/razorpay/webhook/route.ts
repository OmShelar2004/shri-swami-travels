import { jsonResponse } from "@/features/bookings/booking-http";
import { PaymentError } from "@/features/payments/payment-errors";
import { MAX_WEBHOOK_BYTES, getWebhookContext, paymentErrorResponse } from "@/features/payments/payment-http";
import { handleRazorpayWebhook } from "@/features/payments/payment-service";

/**
 * Razorpay webhook (server to server). Trusted only after the X-Razorpay-Signature check
 * on the exact raw body. Returns 2xx once handled; any 5xx makes Razorpay retry later.
 */
export async function POST(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_WEBHOOK_BYTES) {
    return paymentErrorResponse(new PaymentError("INVALID_REQUEST"));
  }
  try {
    const rawBody = await request.text();
    if (rawBody.length > MAX_WEBHOOK_BYTES) throw new PaymentError("INVALID_REQUEST");
    const { config, gateway, repository, onPaymentRecorded } = await getWebhookContext();
    await handleRazorpayWebhook({
      config,
      gateway,
      repository,
      onPaymentRecorded,
      rawBody,
      signature: request.headers.get("x-razorpay-signature"),
      eventId: request.headers.get("x-razorpay-event-id"),
    });
    return jsonResponse({ ok: true }, 200);
  } catch (error) {
    return paymentErrorResponse(error);
  }
}
