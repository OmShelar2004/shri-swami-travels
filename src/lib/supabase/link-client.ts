import { createClient } from "@supabase/supabase-js";
import { getPublicEnvironment } from "@/lib/env";

/**
 * Server-only client for emails whose link must work in any browser (password reset).
 *
 * The normal client uses the "PKCE" flow: the link only works in the browser that asked for
 * it, because that browser holds a secret key. Here the link instead carries the sign-in
 * itself (in the part of the address after "#", which is never sent to any server), so it
 * also works when the customer opens the email on another phone or browser.
 */
export function createSupabaseLinkClient() {
  const environment = getPublicEnvironment();
  return createClient(environment.NEXT_PUBLIC_SUPABASE_URL, environment.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
