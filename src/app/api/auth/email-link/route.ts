import { siteConfig } from "@/config/site";
import { emailLinkRequestSchema } from "@/features/auth/email-link-schema";
import { safeNextPath } from "@/features/auth/safe-next-path";
import { hasAllowedOrigin, jsonResponse, takeBookingRateLimitToken } from "@/features/bookings/booking-http";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const SENT = { ok: true, message: "If that email address is valid, a sign-in link is on its way. It expires after a short time." };

/** Emails a one-time sign-in link (Supabase Auth, PKCE flow). */
export async function POST(request: Request) {
  if (!hasAllowedOrigin(request)) return jsonResponse({ error: { code: "FORBIDDEN", message: "This request was rejected." } }, 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return jsonResponse({ error: { code: "INVALID_REQUEST", message: "Please enter a valid email address." } }, 400);
  }
  if (!takeBookingRateLimitToken(request)) {
    return jsonResponse({ error: { code: "RATE_LIMITED", message: "Too many attempts. Please wait a few minutes and try again." } }, 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const parsed = emailLinkRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse({ error: { code: "INVALID_REQUEST", message: "Please enter a valid email address." } }, 400);
  }

  const next = safeNextPath(parsed.data.next);
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithOtp({
      email: parsed.data.email,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: `${siteConfig.siteUrl}/auth/callback?next=${encodeURIComponent(next)}`,
      },
    });
    // Supabase's own email rate limit returns 429; surface it, but never reveal whether an account exists.
    if (error?.status === 429) {
      return jsonResponse({ error: { code: "RATE_LIMITED", message: "Too many sign-in emails were requested. Please wait a few minutes." } }, 429);
    }
    if (error) {
      return jsonResponse({ error: { code: "UNAVAILABLE", message: "Sign-in is temporarily unavailable. Please try again shortly." } }, 503);
    }
  } catch {
    return jsonResponse({ error: { code: "UNAVAILABLE", message: "Sign-in is temporarily unavailable. Please try again shortly." } }, 503);
  }
  return jsonResponse(SENT, 200);
}
