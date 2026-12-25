import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { jsonResponse } from "@/features/bookings/booking-http";
import { queueBookingEmail, rememberBookingLanguage } from "@/features/emails/queue-booking-email";
import type { Language } from "@/i18n/language";
import { PaymentError } from "./payment-errors";
import { getRazorpayConfig } from "./razorpay-config";
import { createRazorpayGateway } from "./razorpay-gateway";
import { createSupabasePaymentRepository } from "./supabase-payment-repository";

export const MAX_PAYMENT_REQUEST_BYTES = 4_000;
export const MAX_WEBHOOK_BYTES = 256_000;

/** Server-only. Signed-in customer (verified with Supabase) plus the payment services. */
export async function getPaymentRequestContext() {
  const config = getRazorpayConfig();
  const customer = await createSupabaseServerClient();
  const { data, error } = await customer.auth.getUser();
  const admin = createSupabaseAdminClient();
  return {
    customerId: error || !data.user ? null : data.user.id,
    config,
    gateway: createRazorpayGateway(config),
    repository: createSupabasePaymentRepository({ admin, customer }),
    onPaymentRecorded: (reference: string) => queueBookingEmail(admin, reference),
    rememberLanguage: (reference: string, language: Language) => rememberBookingLanguage(admin, reference, language),
  };
}

/** Server-only. The webhook has no customer session; it only uses the service-role client. */
export async function getWebhookContext() {
  const config = getRazorpayConfig();
  const admin = createSupabaseAdminClient();
  return {
    config,
    gateway: createRazorpayGateway(config),
    repository: createSupabasePaymentRepository({ admin, customer: admin }),
    onPaymentRecorded: (reference: string) => queueBookingEmail(admin, reference),
  };
}

export function paymentErrorResponse(error: unknown) {
  if (!(error instanceof PaymentError)) console.error("Payment request failed", error instanceof Error ? error.name : "unknown error");
  const paymentError = error instanceof PaymentError ? error : new PaymentError("PAYMENTS_UNAVAILABLE");
  return jsonResponse({ error: { code: paymentError.code, message: paymentError.message } }, paymentError.status);
}
