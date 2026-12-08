import { PaymentError } from "./payment-errors";

export type RazorpayConfig = { keyId: string; keySecret: string; webhookSecret: string | null };

/**
 * Server-only. Reads the Razorpay keys from the environment.
 *
 * Only Test Mode keys (`rzp_test_…`) are accepted unless RAZORPAY_LIVE_MODE_APPROVED is
 * exactly "true". That switch is set only after merchant onboarding and owner approval,
 * so a Live key pasted by mistake can never take real money.
 */
export function getRazorpayConfig(env: Record<string, string | undefined> = process.env): RazorpayConfig {
  const keyId = env.RAZORPAY_KEY_ID?.trim() ?? "";
  const keySecret = env.RAZORPAY_KEY_SECRET?.trim() ?? "";
  if (!keyId || !keySecret) throw new PaymentError("PAYMENTS_UNAVAILABLE");

  const liveApproved = env.RAZORPAY_LIVE_MODE_APPROVED === "true";
  if (!keyId.startsWith("rzp_test_") && !(liveApproved && keyId.startsWith("rzp_live_"))) {
    throw new PaymentError("PAYMENTS_UNAVAILABLE");
  }

  return { keyId, keySecret, webhookSecret: env.RAZORPAY_WEBHOOK_SECRET?.trim() || null };
}

export function isRazorpayConfigured(env: Record<string, string | undefined> = process.env) {
  try {
    getRazorpayConfig(env);
    return true;
  } catch {
    return false;
  }
}
