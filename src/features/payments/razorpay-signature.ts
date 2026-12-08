import { createHmac, timingSafeEqual } from "node:crypto";

function hmacHex(secret: string, message: string) {
  return createHmac("sha256", secret).update(message).digest("hex");
}

/** Constant-time comparison of two hex signatures. */
function signaturesMatch(expectedHex: string, receivedHex: string) {
  if (!/^[a-f0-9]{64}$/i.test(receivedHex)) return false;
  const expected = Buffer.from(expectedHex, "hex");
  const received = Buffer.from(receivedHex.toLowerCase(), "hex");
  return expected.length === received.length && timingSafeEqual(expected, received);
}

/**
 * Checkout callback: Razorpay signs `order_id|payment_id` with the API key secret.
 * A match proves the payment id was issued by Razorpay for this order.
 */
export function isValidCheckoutSignature(input: { orderId: string; paymentId: string; signature: string; keySecret: string }) {
  return signaturesMatch(hmacHex(input.keySecret, `${input.orderId}|${input.paymentId}`), input.signature);
}

/** Webhook: Razorpay signs the raw request body with the webhook secret (X-Razorpay-Signature). */
export function isValidWebhookSignature(input: { rawBody: string; signature: string; webhookSecret: string }) {
  return signaturesMatch(hmacHex(input.webhookSecret, input.rawBody), input.signature);
}
