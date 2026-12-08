import { authError, mapSupabaseError, readAuthRequest } from "@/features/auth/auth-http";
import { signInRequestSchema } from "@/features/auth/auth-schemas";
import { safeNextPath } from "@/features/auth/safe-next-path";
import { jsonResponse } from "@/features/bookings/booking-http";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Email + password sign-in. The session is saved as a cookie by the Supabase server client. */
export async function POST(request: Request) {
  const read = await readAuthRequest(request, signInRequestSchema);
  if ("response" in read) return read.response;
  const { email, password, next } = read.data;

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    const code = mapSupabaseError(error);
    if (code) return authError(code);
  } catch {
    return authError("UNAVAILABLE");
  }
  return jsonResponse({ ok: true, next: safeNextPath(next) }, 200);
}
