import { siteConfig } from "@/config/site";
import { faqMessages } from "@/i18n/messages/faq";
import { getMessages } from "@/i18n/server";
import { PageHero } from "@/components/page-hero";
import { SiteLayout } from "@/components/site-layout";
import { PhoneIcon, WhatsAppIcon } from "@/components/icons";

export async function generateMetadata(): Promise<Metadata> {
  const m = await getMessages(faqMessages);
  return { title: m.metaTitle, description: m.metaDescription, alternates: { canonical: "/faq" } };
}

export default async function FaqPage() {
  const m = await getMessages(faqMessages);
  return (
    <SiteLayout>
      <PageHero
        eyebrow={m.eyebrow}
        title={m.title}
        copy={m.copy}
      />

      <main className="bg-slate-50 py-12">
        <div className="mx-auto max-w-4xl px-5 lg:px-8 space-y-10">
          <div className="space-y-4">
            {m.faqs.map(({ q, a }) => (
              <details
                key={q}
                open
                className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <summary className="flex cursor-pointer items-center justify-between font-bold text-base text-blue-950 list-none">
                  <span>{q}</span>
                  <span className="ml-4 shrink-0 text-amber-600 font-bold group-open:rotate-180 transition">
                    ↓
                  </span>
                </summary>
                <p className="mt-3 text-xs leading-6 text-slate-600 sm:text-sm">{a}</p>
              </details>
            ))}
          </div>

          {/* Still have questions card */}
          <div className="rounded-2xl bg-blue-950 p-6 text-white shadow-sm sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div>
              <h3 className="text-xl font-bold">{m.stillTitle}</h3>
              <p className="mt-1 text-xs text-slate-300">
                {m.stillText}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <a
                href={`tel:${siteConfig.primaryContactNumber}`}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-5 py-2.5 text-xs font-bold text-blue-950 shadow-xs hover:bg-amber-300"
              >
                <PhoneIcon className="h-3.5 w-3.5" /> {m.call(siteConfig.primaryContactNumber)}
              </a>
              <a
                href={`https://wa.me/91${siteConfig.primaryContactNumber}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500"
              >
                <WhatsAppIcon className="h-3.5 w-3.5" /> {m.whatsapp}
              </a>
            </div>
          </div>
        </div>
      </main>
    </SiteLayout>
  );
}
import type { Metadata } from "next";
