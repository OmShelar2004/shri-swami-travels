import type { SupabaseClient } from "@supabase/supabase-js";
import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Server-only. Never import into client components.
 *
 * Admin access is decided on the server from the verified Supabase session and the
 * `admin_users` table (active row, role STAFF or OWNER). The returned client carries the
 * admin's own JWT, so every read goes through Row Level Security and every write goes through
 * database functions that check the role again. The service-role key is never used here.
 */
export type AdminRole = "OWNER" | "STAFF";
export type AdminSession = { userId: string; email: string | null; role: AdminRole; supabase: SupabaseClient };

/**
 * Where an admin is with two-step login in this sign-in:
 * - "verified": entered the 6-digit code from their authenticator app (token level aal2);
 * - "code": has an authenticator set up but has not entered the code yet;
 * - "setup": has never set one up.
 * The database applies the same rule (is_admin() needs aal2), so this check is not the only lock.
 */
export type TwoStepState = "verified" | "code" | "setup";

type AdminIdentity = AdminSession & { twoStep: TwoStepState };

async function getAdminIdentity(): Promise<AdminIdentity | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  // Readable before the second step through "admins can read their own admin row".
  const { data: admin, error: adminError } = await supabase
    .from("admin_users")
    .select("role, is_active")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (adminError || !admin?.is_active || (admin.role !== "OWNER" && admin.role !== "STAFF")) return null;
  const { data: level } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const twoStep: TwoStepState = level?.currentLevel === "aal2" ? "verified" : level?.nextLevel === "aal2" ? "code" : "setup";
  return { userId: data.user.id, email: data.user.email ?? null, role: admin.role, supabase, twoStep };
}

/** An admin who has completed two-step login in this sign-in, or null. */
export async function getAdminSession(): Promise<AdminSession | null> {
  const identity = await getAdminIdentity();
  if (!identity || identity.twoStep !== "verified") return null;
  const { twoStep: _twoStep, ...session } = identity;
  void _twoStep;
  return session;
}

/** For the two-step screen: the signed-in admin and their two-step state (null if not an admin). */
export async function getAdminTwoStepState(): Promise<{ email: string | null; twoStep: TwoStepState } | null> {
  const identity = await getAdminIdentity();
  return identity ? { email: identity.email, twoStep: identity.twoStep } : null;
}

/**
 * For admin pages: signed-out visitors go to sign-in; signed-in non-admins see a 404; admins who
 * have not entered their 6-digit code yet go to the two-step screen first.
 */
export async function requireAdminPage(nextPath: string): Promise<AdminSession> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  const identity = await getAdminIdentity();
  if (!identity) notFound();
  if (identity.twoStep !== "verified") redirect(`/admin-verify?next=${encodeURIComponent(nextPath)}`);
  const { twoStep: _twoStep, ...session } = identity;
  void _twoStep;
  return session;
}

export class AdminActionError extends Error {}

/** For server actions: a request without a valid, two-step-verified admin session is refused. */
export async function requireAdminAction(role: AdminRole = "STAFF"): Promise<AdminSession> {
  const session = await getAdminSession();
  if (!session) throw new AdminActionError("SST_FORBIDDEN");
  if (role === "OWNER" && session.role !== "OWNER") throw new AdminActionError("SST_FORBIDDEN");
  return session;
}
