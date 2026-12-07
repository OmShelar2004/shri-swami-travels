import type { Metadata } from "next";
import { SignUpForm } from "@/components/auth/auth-forms";
import { PageHero } from "@/components/page-hero";
import { SiteLayout } from "@/components/site-layout";
import { safeNextPath } from "@/features/auth/safe-next-path";
import { authMessages } from "@/i18n/messages/auth";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const m = (await getMessages(authMessages)).signup;
  return { title: m.metaTitle, description: m.metaDescription, robots: { index: false, follow: false } };
}

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const params = await searchParams;
  const m = await getMessages(authMessages);
  const next = safeNextPath(typeof params.next === "string" ? params.next : null);
  return (
    <SiteLayout>
      <PageHero eyebrow={m.eyebrow} title={m.signup.title} copy={m.signup.copy} />
      <main className="bg-slate-50 py-12">
        <div className="mx-auto max-w-md px-5">
          <SignUpForm next={next} />
        </div>
      </main>
    </SiteLayout>
  );
}
