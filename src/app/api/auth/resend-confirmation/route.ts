import { authCallbackUrl, authError, mapSupabaseError, readAuthRequest } from "@/features/auth/auth-http";
import { emailOnlyRequestSchema } from "@/features/auth/auth-schemas";
import { jsonResponse } from "@/features/bookings/booking-http";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Sends the "confirm your email" message again. Same reply whether or not the account exists. */
export async function POST(request: Request) {
  const read = await readAuthRequest(request, emailOnlyRequestSchema);
  if ("response" in read) return read.response;
  const { email, next } = read.data;

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: authCallbackUrl(next, "signup") },
    });
    const code = mapSupabaseError(error, { sendsEmail: true });
    if (code === "RATE_LIMITED" || code === "EMAIL_RATE_LIMITED" || code === "UNAVAILABLE") return authError(code);
  } catch {
    return authError("UNAVAILABLE");
  }
  return jsonResponse({ ok: true }, 200);
}
