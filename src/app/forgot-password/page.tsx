import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/auth/auth-forms";
import { PageHero } from "@/components/page-hero";
import { SiteLayout } from "@/components/site-layout";
import { authMessages } from "@/i18n/messages/auth";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const m = (await getMessages(authMessages)).forgot;
  return { title: m.metaTitle, description: m.metaDescription, robots: { index: false, follow: false } };
}

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const { error } = await searchParams;
  const m = await getMessages(authMessages);
  return (
    <SiteLayout>
      <PageHero eyebrow={m.eyebrow} title={m.forgot.title} copy={m.forgot.copy} />
      <main className="bg-slate-50 py-12">
        <div className="mx-auto max-w-md px-5">
          <ForgotPasswordForm linkExpired={error === "link"} />
        </div>
      </main>
    </SiteLayout>
  );
}
