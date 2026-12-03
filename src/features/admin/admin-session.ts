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

export async function getAdminSession(): Promise<AdminSession | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const { data: admin, error: adminError } = await supabase
    .from("admin_users")
    .select("role, is_active")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (adminError || !admin?.is_active || (admin.role !== "OWNER" && admin.role !== "STAFF")) return null;
  return { userId: data.user.id, email: data.user.email ?? null, role: admin.role, supabase };
}

/** For admin pages: signed-out visitors go to sign-in; signed-in non-admins see a 404. */
export async function requireAdminPage(nextPath: string): Promise<AdminSession> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  const session = await getAdminSession();
  if (!session) notFound();
  return session;
}

export class AdminActionError extends Error {}

/** For server actions: a request without a valid admin session is refused. */
export async function requireAdminAction(role: AdminRole = "STAFF"): Promise<AdminSession> {
  const session = await getAdminSession();
  if (!session) throw new AdminActionError("SST_FORBIDDEN");
  if (role === "OWNER" && session.role !== "OWNER") throw new AdminActionError("SST_FORBIDDEN");
  return session;
}
