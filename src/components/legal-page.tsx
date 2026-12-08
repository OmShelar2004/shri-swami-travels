import { PageHero } from "@/components/page-hero";
import { SiteLayout } from "@/components/site-layout";
import { legalMessages } from "@/i18n/messages/legal";
import { getMessages } from "@/i18n/server";

export type LegalPageKey = "terms" | "privacy" | "cancellation" | "payment";

interface LegalPageProps {
  page: LegalPageKey;
  /** Replaces the page's standard paragraphs (used by pages built from the published policy). */
  children?: React.ReactNode;
}

/** A policy page, in the visitor's language. */
export async function LegalPage({ page, children }: LegalPageProps) {
  const m = await getMessages(legalMessages);
  return (
    <SiteLayout>
      <PageHero eyebrow={m.eyebrow} title={m[page].title} copy={m.copy} />
      <main className="bg-slate-50 py-12">
        <div className="mx-auto max-w-4xl px-5 lg:px-8">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-10 space-y-6 text-sm leading-7 text-slate-700">
            {children ?? <LegalParagraphs paragraphs={m[page].paragraphs} />}
          </div>
        </div>
      </main>
    </SiteLayout>
  );
}

export function LegalParagraphs({ paragraphs }: { paragraphs: string[] }) {
  return paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>);
}

export async function legalMetadata(page: LegalPageKey, canonical: string) {
  const m = await getMessages(legalMessages);
  return { title: m[page].metaTitle, alternates: { canonical } };
}
