import type { Metadata } from "next";
import { ResetPasswordGate } from "@/components/auth/auth-forms";
import { PageHero } from "@/components/page-hero";
import { SiteLayout } from "@/components/site-layout";
import { authMessages } from "@/i18n/messages/auth";
import { getMessages } from "@/i18n/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const m = (await getMessages(authMessages)).reset;
  return { title: m.metaTitle, description: m.metaDescription, robots: { index: false, follow: false } };
}

/** True when the customer already has a session (for example from an older-style reset link). */
async function isSignedIn() {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.getUser();
    return !error && Boolean(data.user);
  } catch {
    return false;
  }
}

export default async function ResetPasswordPage() {
  const m = await getMessages(authMessages);
  const signedIn = await isSignedIn();
  return (
    <SiteLayout>
      <PageHero eyebrow={m.eyebrow} title={m.reset.title} copy={m.reset.copy} />
      <main className="bg-slate-50 py-12">
        <div className="mx-auto max-w-md px-5">
          <ResetPasswordGate signedIn={signedIn} />
        </div>
      </main>
    </SiteLayout>
  );
}
