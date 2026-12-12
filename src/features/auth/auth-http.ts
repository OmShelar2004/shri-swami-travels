import { takeRateLimitToken } from "@/lib/rate-limit";
import type { z } from "zod";
import { siteConfig } from "@/config/site";
import { hasAllowedOrigin, jsonResponse } from "@/features/bookings/booking-http";
import { safeNextPath } from "./safe-next-path";

export type AuthErrorCode =
  | "FORBIDDEN"
  | "INVALID_REQUEST"
  | "PASSWORD_TOO_SHORT"
  | "PASSWORD_TOO_LONG"
  | "INVALID_CREDENTIALS"
  | "EMAIL_NOT_CONFIRMED"
  | "WEAK_PASSWORD"
  | "SAME_PASSWORD"
  | "SESSION_MISSING"
  | "RATE_LIMITED"
  | "EMAIL_RATE_LIMITED"
  | "UNAVAILABLE";

const STATUS: Record<AuthErrorCode, number> = {
  FORBIDDEN: 403,
  INVALID_REQUEST: 400,
  PASSWORD_TOO_SHORT: 400,
  PASSWORD_TOO_LONG: 400,
  INVALID_CREDENTIALS: 400,
  EMAIL_NOT_CONFIRMED: 403,
  WEAK_PASSWORD: 400,
  SAME_PASSWORD: 400,
  SESSION_MISSING: 401,
  RATE_LIMITED: 429,
  EMAIL_RATE_LIMITED: 429,
  UNAVAILABLE: 503,
};

/** Error body with a stable code; the page shows the matching text in the visitor's language. */
export function authError(code: AuthErrorCode) {
  return jsonResponse({ error: { code } }, STATUS[code]);
}

/** The parts of a Supabase AuthError this site looks at. */
type SupabaseAuthError = { status?: number; code?: string } | null | undefined;

/** Turns a Supabase Auth error into one of this site's codes, or null when there is no error. */
export function mapSupabaseError(error: SupabaseAuthError, { sendsEmail = false } = {}): AuthErrorCode | null {
  if (!error) return null;
  if (error.code === "over_email_send_rate_limit") return "EMAIL_RATE_LIMITED";
  if (error.status === 429 || error.code === "over_request_rate_limit") return sendsEmail ? "EMAIL_RATE_LIMITED" : "RATE_LIMITED";
  if (error.code === "invalid_credentials") return "INVALID_CREDENTIALS";
  if (error.code === "email_not_confirmed") return "EMAIL_NOT_CONFIRMED";
  if (error.code === "weak_password") return "WEAK_PASSWORD";
  if (error.code === "same_password") return "SAME_PASSWORD";
  if (error.code === "session_not_found" || error.code === "session_expired" || error.status === 401) return "SESSION_MISSING";
  if (error.code === "validation_failed" || error.code === "email_address_invalid") return "INVALID_REQUEST";
  return "UNAVAILABLE";
}

const MAX_AUTH_REQUEST_BYTES = 8_000;

/**
 * Shared checks for the sign-in form endpoints: same-site origin, JSON body, size, rate limit
 * and schema. Returns the parsed data, or a ready error response.
 */
export async function readAuthRequest<S extends z.ZodType>(
  request: Request,
  schema: S,
  toCode: (error: z.ZodError) => AuthErrorCode = () => "INVALID_REQUEST",
): Promise<{ data: z.infer<S> } | { response: Response }> {
  if (!hasAllowedOrigin(request)) return { response: authError("FORBIDDEN") };
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return { response: authError("INVALID_REQUEST") };
  }
  if (!(await takeRateLimitToken("auth", request)).allowed) return { response: authError("RATE_LIMITED") };

  const text = await request.text();
  if (text.length > MAX_AUTH_REQUEST_BYTES) return { response: authError("INVALID_REQUEST") };
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return { response: authError(toCode(parsed.error)) };
  return { data: parsed.data };
}

/** Where emailed links land. `flow` lets the callback show the right message if the link fails. */
export function authCallbackUrl(next: string | undefined, flow: "signup" | "recovery") {
  const target = flow === "recovery" ? "/reset-password" : safeNextPath(next);
  return `${siteConfig.siteUrl}/auth/callback?next=${encodeURIComponent(target)}&flow=${flow}`;
}
