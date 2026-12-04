import { PageHero } from "@/components/page-hero";
import { SiteLayout } from "@/components/site-layout";
import { legalMessages } from "@/i18n/messages/legal";
import { getMessages } from "@/i18n/server";

interface LegalPageProps {
  page: "terms" | "privacy" | "cancellation";
}

/** A policy page, in the visitor's language. */
export async function LegalPage({ page }: LegalPageProps) {
  const m = await getMessages(legalMessages);
  return (
    <SiteLayout>
      <PageHero eyebrow={m.eyebrow} title={m[page].title} copy={m.copy} />
      <main className="bg-slate-50 py-12">
        <div className="mx-auto max-w-4xl px-5 lg:px-8">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-10 space-y-6 text-sm leading-7 text-slate-700">
            {m[page].paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </div>
      </main>
    </SiteLayout>
  );
}

export async function legalMetadata(page: LegalPageProps["page"], canonical: string) {
  const m = await getMessages(legalMessages);
  return { title: m[page].metaTitle, alternates: { canonical } };
}
