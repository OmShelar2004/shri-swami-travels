import type { Metadata } from "next";
import { LoginForm, type LoginNotice } from "@/components/auth/auth-forms";
import { PageHero } from "@/components/page-hero";
import { SiteLayout } from "@/components/site-layout";
import { safeNextPath } from "@/features/auth/safe-next-path";
import { authMessages } from "@/i18n/messages/auth";
import { getMessages } from "@/i18n/server";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export async function generateMetadata(): Promise<Metadata> {
  const m = (await getMessages(authMessages)).login;
  return { title: m.metaTitle, description: m.metaDescription, robots: { index: false, follow: false } };
}

function noticeFrom(params: { [key: string]: string | string[] | undefined }): LoginNotice {
  if (params.notice === "confirmed") return "confirmed";
  if (params.notice === "confirm-failed") return "confirm-failed";
  if (params.error === "link") return "link-expired";
  return null;
}

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const m = await getMessages(authMessages);
  const next = safeNextPath(typeof params.next === "string" ? params.next : null);
  return (
    <SiteLayout>
      <PageHero eyebrow={m.eyebrow} title={m.login.title} copy={m.login.copy} />
      <main className="bg-slate-50 py-12">
        <div className="mx-auto max-w-md px-5">
          <LoginForm next={next} notice={noticeFrom(params)} />
        </div>
      </main>
    </SiteLayout>
  );
}
