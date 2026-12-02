import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-only. Releases seat holds whose time has run out and marks those unpaid bookings
 * EXPIRED (database function `expire_stale_bookings`).
 *
 * The database only runs this cleanup when a new booking is created, so without this call
 * an abandoned booking would keep its seats "held" and show "Awaiting payment" until the
 * next booking. Call it before showing seats left or a customer's bookings.
 *
 * Best effort: a failure here must never stop the page from loading, so errors are only logged.
 */
export async function expireStaleBookings(admin: SupabaseClient): Promise<void> {
  try {
    const { error } = await admin.rpc("expire_stale_bookings");
    if (error) console.warn("expire_stale_bookings failed; showing data without cleanup.");
  } catch {
    console.warn("expire_stale_bookings failed; showing data without cleanup.");
  }
}
