import Link from "next/link";
import { OnlineBookingForm } from "@/components/online-booking-form";
import { PageHero } from "@/components/page-hero";
import { SiteLayout } from "@/components/site-layout";
import { isOnlineBookingEnabled } from "@/features/bookings/online-booking";
import { accountMessages } from "@/i18n/messages/account";
import { getMessages } from "@/i18n/server";

export default async function BookOnlinePage() {
  const m = (await getMessages(accountMessages)).book;
  const enabled = isOnlineBookingEnabled();
  return (
    <SiteLayout>
      <PageHero eyebrow={m.eyebrow} title={m.title} copy={m.copy} />
      <main className="bg-slate-50 py-12">
        <div className="mx-auto max-w-3xl px-5">
          {enabled ? (
            <OnlineBookingForm />
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm leading-6 text-slate-700 shadow-sm sm:p-8">
              <h2 className="text-xl font-bold text-blue-950">{m.soonTitle}</h2>
              <p className="mt-2">{m.soonText}</p>
              <Link href="/booking" className="mt-4 inline-block rounded-lg bg-blue-950 px-5 py-3 font-bold text-white hover:bg-blue-900">{m.sendEnquiry}</Link>
            </div>
          )}
        </div>
      </main>
    </SiteLayout>
  );
}
