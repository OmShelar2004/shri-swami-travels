import { jsonResponse } from "@/features/bookings/booking-http";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Minimal session status for client pages. Runs in a route handler so refreshed tokens are saved. */
export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return jsonResponse({ signedIn: false }, 200);
    return jsonResponse({ signedIn: true, email: data.user.email ?? null }, 200);
  } catch {
    return jsonResponse({ signedIn: false }, 200);
  }
}
