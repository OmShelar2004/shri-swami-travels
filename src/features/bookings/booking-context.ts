import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { BookingRepository } from "./booking-service";
import { createSupabaseBookingRepository } from "./supabase-booking-repository";

/**
 * Resolves the signed-in customer from the Supabase Auth session cookie.
 * `auth.getUser()` verifies the token with Supabase rather than trusting the cookie.
 * The customer id is never taken from the request body or URL.
 */
export async function getBookingRequestContext(): Promise<{
  customerId: string | null;
  repository: BookingRepository;
}> {
  const customer = await createSupabaseServerClient();
  const { data, error } = await customer.auth.getUser();
  const customerId = error || !data.user ? null : data.user.id;

  return {
    customerId,
    repository: createSupabaseBookingRepository({ admin: createSupabaseAdminClient(), customer }),
  };
}
