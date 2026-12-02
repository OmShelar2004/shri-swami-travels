import { hasAllowedOrigin, jsonResponse } from "@/features/bookings/booking-http";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  if (!hasAllowedOrigin(request)) return jsonResponse({ error: { code: "FORBIDDEN", message: "This request was rejected." } }, 403);
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  } catch {
    // Signing out is best effort; the client clears its view either way.
  }
  return jsonResponse({ ok: true }, 200);
}
