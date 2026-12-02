import { NextResponse } from "next/server";
import { siteConfig } from "@/config/site";
import { safeNextPath } from "@/features/auth/safe-next-path";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Landing point of the emailed sign-in link: exchanges the one-time code for a session cookie. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeNextPath(url.searchParams.get("next"));

  if (code) {
    try {
      const supabase = await createSupabaseServerClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(new URL(next, siteConfig.siteUrl));
    } catch {
      // Fall through to the error redirect.
    }
  }
  return NextResponse.redirect(new URL(`/login?error=link&next=${encodeURIComponent(next)}`, siteConfig.siteUrl));
}
