import { authError, mapSupabaseError, readAuthRequest } from "@/features/auth/auth-http";
import { newPasswordRequestSchema, validationCode } from "@/features/auth/auth-schemas";
import { jsonResponse } from "@/features/bookings/booking-http";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Saves a new password for the signed-in customer (reached from the emailed reset link). */
export async function POST(request: Request) {
  const read = await readAuthRequest(request, newPasswordRequestSchema, validationCode);
  if ("response" in read) return read.response;

  try {
    const supabase = await createSupabaseServerClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) return authError("SESSION_MISSING");
    const { error } = await supabase.auth.updateUser({ password: read.data.password });
    const code = mapSupabaseError(error);
    if (code) return authError(code);
  } catch {
    return authError("UNAVAILABLE");
  }
  return jsonResponse({ ok: true }, 200);
}
