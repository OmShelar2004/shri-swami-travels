import { z } from "zod";
import { jsonResponse } from "@/features/bookings/booking-http";
import { listOpenDepartures } from "@/features/bookings/departure-availability";
import { isOnlineBookingEnabled } from "@/features/bookings/online-booking";
import { findSiteTour } from "@/features/bookings/site-tours";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const slugSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(120);

/** Public list of bookable departures, seats left, server prices and the published booking terms for one package. */
export async function GET(request: Request) {
  if (!isOnlineBookingEnabled()) return jsonResponse({ departures: [], policies: {}, ownDate: null }, 200);
  const slug = slugSchema.safeParse(new URL(request.url).searchParams.get("package"));
  if (!slug.success) return jsonResponse({ error: { code: "INVALID_REQUEST", message: "Unknown package." } }, 400);
  // Only tours that are shown on the website can be booked.
  if (!(await findSiteTour(slug.data))) return jsonResponse({ departures: [], policies: {}, ownDate: null }, 200);
  try {
    return jsonResponse(await listOpenDepartures(createSupabaseAdminClient(), slug.data), 200);
  } catch {
    return jsonResponse({ error: { code: "UNAVAILABLE", message: "Departures are temporarily unavailable." } }, 503);
  }
}
