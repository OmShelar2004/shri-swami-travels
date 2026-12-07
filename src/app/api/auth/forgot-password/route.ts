import { authCallbackUrl, authError, mapSupabaseError, readAuthRequest } from "@/features/auth/auth-http";
import { emailOnlyRequestSchema } from "@/features/auth/auth-schemas";
import { jsonResponse } from "@/features/bookings/booking-http";
import { createSupabaseLinkClient } from "@/lib/supabase/link-client";

/**
 * Emails a link for choosing a new password. Same reply whether or not the account exists.
 * The link works in any browser (see createSupabaseLinkClient).
 */
export async function POST(request: Request) {
  const read = await readAuthRequest(request, emailOnlyRequestSchema);
  if ("response" in read) return read.response;

  try {
    const supabase = createSupabaseLinkClient();
    const { error } = await supabase.auth.resetPasswordForEmail(read.data.email, {
      redirectTo: authCallbackUrl(undefined, "recovery"),
    });
    const code = mapSupabaseError(error, { sendsEmail: true });
    if (code === "RATE_LIMITED" || code === "EMAIL_RATE_LIMITED" || code === "UNAVAILABLE") return authError(code);
  } catch {
    return authError("UNAVAILABLE");
  }
  return jsonResponse({ ok: true }, 200);
}
