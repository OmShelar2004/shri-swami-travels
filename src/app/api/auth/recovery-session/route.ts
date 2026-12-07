import { authError, readAuthRequest } from "@/features/auth/auth-http";
import { recoverySessionRequestSchema } from "@/features/auth/auth-schemas";
import { jsonResponse } from "@/features/bookings/booking-http";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Turns the sign-in carried by a password-reset link into this site's session cookie.
 * Supabase checks the tokens; invalid or expired ones are refused.
 */
export async function POST(request: Request) {
  const read = await readAuthRequest(request, recoverySessionRequestSchema);
  if ("response" in read) return read.response;

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.setSession(read.data);
    if (error || !data.user) return authError("SESSION_MISSING");
  } catch {
    return authError("UNAVAILABLE");
  }
  return jsonResponse({ ok: true }, 200);
}
