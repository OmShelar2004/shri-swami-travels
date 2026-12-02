import Link from "next/link";
import { OnlineBookingForm } from "@/components/online-booking-form";
import { PageHero } from "@/components/page-hero";
import { SiteLayout } from "@/components/site-layout";
import { isOnlineBookingEnabled } from "@/features/bookings/online-booking";

export default function BookOnlinePage() {
  const enabled = isOnlineBookingEnabled();
  return (
    <SiteLayout>
      <PageHero eyebrow="Book online" title="Reserve your seats" copy="Pick a departure, add your travellers and see the price before you book." />
      <main className="bg-slate-50 py-12">
        <div className="mx-auto max-w-3xl px-5">
          {enabled ? (
            <OnlineBookingForm />
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm leading-6 text-slate-700 shadow-sm sm:p-8">
              <h2 className="text-xl font-bold text-blue-950">Online booking is coming soon</h2>
              <p className="mt-2">Until then, our team will book your seats for you by phone or WhatsApp.</p>
              <Link href="/booking" className="mt-4 inline-block rounded-lg bg-blue-950 px-5 py-3 font-bold text-white hover:bg-blue-900">Send an enquiry</Link>
            </div>
          )}
        </div>
      </main>
    </SiteLayout>
  );
}
