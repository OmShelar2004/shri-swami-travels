import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { TwoStepForm } from "@/components/admin/two-step-form";
import { getAdminTwoStepState } from "@/features/admin/admin-session";
import { safeNextPath } from "@/features/auth/safe-next-path";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Two-step login | Admin | Shri Swami Travels", robots: { index: false, follow: false } };

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

/**
 * The second step of admin sign-in: set up an authenticator app once, then enter its 6-digit
 * code at every sign-in. It lives outside /admin because every /admin page requires this step.
 */
export default async function AdminVerifyPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const requested = safeNextPath(typeof params.next === "string" ? params.next : null, "/admin");
  const next = requested === "/admin" || requested.startsWith("/admin/") ? requested : "/admin";

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect(`/login?next=${encodeURIComponent(`/admin-verify?next=${next}`)}`);
  const state = await getAdminTwoStepState();
  if (!state) notFound();
  if (state.twoStep === "verified") redirect(next);

  return (
    <main data-no-reveal className="grid min-h-screen place-items-center bg-slate-50 px-5 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-600">SST Admin</p>
        <h1 className="mt-2 text-2xl font-bold text-blue-950">
          {state.twoStep === "setup" ? "Set up two-step login" : "Enter your 6-digit code"}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          {state.twoStep === "setup"
            ? "The admin area now needs a code from an authenticator app on your phone as well as your password. You set this up once."
            : "Open your authenticator app and type the code shown for Shri Swami Travels."}
        </p>
        {state.email ? <p className="mt-1 text-xs text-slate-500">Signed in as {state.email}</p> : null}
        <TwoStepForm mode={state.twoStep} next={next} />
      </div>
    </main>
  );
}
