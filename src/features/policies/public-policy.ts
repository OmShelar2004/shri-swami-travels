import { cache } from "react";
import { isOnlineBookingEnabled } from "@/features/bookings/online-booking";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { PolicyDocument } from "./policy-model";

/**
 * Server-only. The published default (GLOBAL) booking policy in force right now, for the public
 * policy pages. Read through `resolve_policy_version`, which visitors may call; drafts and
 * archived versions are never returned. Returns null when nothing is published yet or the
 * database cannot be reached, so the pages fall back to "terms being finalised" wording
 * instead of showing unapproved terms or an error. Also returns null while online booking is
 * off: nobody can book under these terms yet, and the site may be using a test database whose
 * published version is not the owner's final policy.
 */
export const getPublishedDefaultPolicy = cache(async (): Promise<PolicyDocument | null> => {
  if (!isOnlineBookingEnabled()) return null;
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("resolve_policy_version", { p_package_id: null, p_departure_id: null });
    if (error) return null;
    const row = (Array.isArray(data) ? data[0] : data) as { document?: PolicyDocument } | null | undefined;
    return row?.document ?? null;
  } catch {
    return null;
  }
});
