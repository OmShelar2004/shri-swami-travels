import Link from "next/link";
import { SiteLayout } from "@/components/site-layout";
import { paymentMessages } from "@/i18n/messages/payment";
import { getMessages } from "@/i18n/server";

export default async function PaymentFailurePage() {
  const m = (await getMessages(paymentMessages)).failure;
  return (
    <SiteLayout>
      <main className="mx-auto max-w-2xl px-5 py-20 text-center sm:py-28">
        <p className="text-sm font-bold tracking-[.18em] text-amber-700 uppercase">{m.eyebrow}</p>
        <h1 className="mt-4 text-3xl font-semibold text-slate-950 sm:text-4xl">{m.title}</h1>
        <p className="mt-5 leading-7 text-slate-600">{m.text}</p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <Link href="/account/bookings" className="inline-flex min-h-11 items-center rounded-lg bg-blue-950 px-5 py-3 text-sm font-bold text-white hover:bg-blue-900">{m.tryAgain}</Link>
          <Link href="/contact" className="inline-flex min-h-11 items-center text-sm font-semibold text-amber-700">{m.contact}</Link>
        </div>
      </main>
    </SiteLayout>
  );
}
