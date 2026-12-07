import { NextResponse } from "next/server";
import { siteConfig } from "@/config/site";
import { safeNextPath } from "@/features/auth/safe-next-path";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const TOKEN_HASH_TYPES = new Set(["signup", "email", "recovery", "email_change", "invite", "magiclink"]);

/**
 * Landing point of the emailed links (confirm email, reset password).
 *
 * - `?code=…` (Supabase's default emails): swaps the one-time code for a session. This only
 *   works in the browser that asked for the email, because that browser holds the matching key.
 * - `?token_hash=…&type=…` (optional custom email templates): works in any browser or device.
 * - Nothing in the query (password reset links): the sign-in is after "#"; see /reset-password.
 *
 * When the link cannot sign the customer in, they go to a page that explains what to do next.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const flowParam = url.searchParams.get("flow");
  const flow = flowParam === "signup" || flowParam === "recovery" ? flowParam : type === "recovery" ? "recovery" : type === "signup" || type === "email" ? "signup" : null;
  const next = flow === "recovery" ? "/reset-password" : safeNextPath(url.searchParams.get("next"));

  try {
    const supabase = await createSupabaseServerClient();
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return redirectTo(next);
    } else if (tokenHash && type && TOKEN_HASH_TYPES.has(type)) {
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: type as "signup" });
      if (!error) return redirectTo(next);
    }
  } catch {
    // Fall through to the explanation pages below.
  }

  if (flow === "recovery") {
    // Reset links that work in any browser arrive with the sign-in after "#", which only the
    // browser can read. The browser keeps that part through this redirect, so the reset page
    // can finish the sign-in. Old-style links that failed above get the "expired" message.
    return redirectTo(code || tokenHash ? "/forgot-password?error=link" : "/reset-password");
  }
  if (flow === "signup") {
    // Supabase confirms the email before sending the customer here, so a link that arrives with a
    // code but cannot be swapped (different browser) still means the email is confirmed.
    return redirectTo(`/login?notice=${code ? "confirmed" : "confirm-failed"}&next=${encodeURIComponent(next)}`);
  }
  return redirectTo(`/login?error=link&next=${encodeURIComponent(next)}`);
}

function redirectTo(path: string) {
  return NextResponse.redirect(new URL(path, siteConfig.siteUrl));
}
