import { authCallbackUrl, authError, mapSupabaseError, readAuthRequest } from "@/features/auth/auth-http";
import { signUpRequestSchema, validationCode } from "@/features/auth/auth-schemas";
import { safeNextPath } from "@/features/auth/safe-next-path";
import { jsonResponse } from "@/features/bookings/booking-http";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Creates an account with a password and emails a confirmation link. The reply is the same
 * whether or not the email already has an account, so this cannot be used to look up customers.
 */
export async function POST(request: Request) {
  const read = await readAuthRequest(request, signUpRequestSchema, validationCode);
  if ("response" in read) return read.response;
  const { email, password, next } = read.data;

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: authCallbackUrl(next, "signup") },
    });
    // Only shown when email confirmation is switched off in Supabase.
    if (error?.code === "user_already_exists" || error?.code === "email_exists") {
      return jsonResponse({ ok: true, confirmationSent: true }, 200);
    }
    const code = mapSupabaseError(error, { sendsEmail: true });
    if (code) return authError(code);
    // With email confirmation switched off, Supabase signs the customer in straight away.
    if (data.session) return jsonResponse({ ok: true, signedIn: true, next: safeNextPath(next) }, 200);
  } catch {
    return authError("UNAVAILABLE");
  }
  return jsonResponse({ ok: true, confirmationSent: true }, 200);
}
