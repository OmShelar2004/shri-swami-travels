import Link from "next/link";
import { SiteLayout } from "@/components/site-layout";
import { metaMessages } from "@/i18n/messages/meta";
import { getMessages } from "@/i18n/server";

export default async function NotFound() {
  const m = await getMessages(metaMessages);
  return (
    <SiteLayout>
      <main className="mx-auto max-w-2xl px-5 py-28 text-center">
        <p className="text-sm font-bold tracking-[.18em] text-amber-700 uppercase">404</p>
        <h1 className="mt-4 text-4xl font-semibold text-slate-950">{m.notFoundTitle}</h1>
        <p className="mt-5 leading-7 text-slate-600">{m.notFoundText}</p>
        <Link href="/" className="mt-8 inline-block font-semibold text-amber-700">{m.notFoundHome}</Link>
      </main>
    </SiteLayout>
  );
}
