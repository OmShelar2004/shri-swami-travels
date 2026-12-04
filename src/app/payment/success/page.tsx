import Link from "next/link";
import { SiteLayout } from "@/components/site-layout";
import { accountMessages } from "@/i18n/messages/account";
import { getMessages } from "@/i18n/server";

export default async function PaymentSuccessPage() {
  const m = (await getMessages(accountMessages)).payment;
  return (
    <SiteLayout>
      <main className="mx-auto max-w-2xl px-5 py-28 text-center">
        <p className="text-sm font-bold tracking-[.18em] text-amber-700 uppercase">{m.eyebrow}</p>
        <h1 className="mt-4 text-4xl font-semibold text-slate-950">{m.successTitle}</h1>
        <p className="mt-5 leading-7 text-slate-600">{m.successText}</p>
        <Link href="/" className="mt-8 inline-block font-semibold text-amber-700">{m.home}</Link>
      </main>
    </SiteLayout>
  );
}
