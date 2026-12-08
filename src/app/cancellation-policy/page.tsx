import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalParagraphs, legalMetadata } from "@/components/legal-page";
import { PublishedPolicy } from "@/components/published-policy";
import { legalMessages } from "@/i18n/messages/legal";
import { getMessages } from "@/i18n/server";

export function generateMetadata(): Promise<Metadata> {
  return legalMetadata("cancellation", "/cancellation-policy");
}

export default async function CancellationPolicyPage() {
  const m = await getMessages(legalMessages);
  return (
    <LegalPage page="cancellation">
      <PublishedPolicy sections={["cancellation", "refund", "company"]} fallback={<LegalParagraphs paragraphs={m.cancellation.paragraphs} />} />
      <p>{m.seeAlso} <Link href="/payment-policy" className="font-semibold text-blue-950 underline">{m.paymentLink}</Link></p>
    </LegalPage>
  );
}
