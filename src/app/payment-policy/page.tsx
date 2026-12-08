import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalParagraphs, legalMetadata } from "@/components/legal-page";
import { PublishedPolicy } from "@/components/published-policy";
import { legalMessages } from "@/i18n/messages/legal";
import { getMessages } from "@/i18n/server";

export function generateMetadata(): Promise<Metadata> {
  return legalMetadata("payment", "/payment-policy");
}

export default async function PaymentPolicyPage() {
  const m = await getMessages(legalMessages);
  return (
    <LegalPage page="payment">
      <PublishedPolicy sections={["payment"]} fallback={<LegalParagraphs paragraphs={m.payment.paragraphs} />} />
      <p>{m.seeAlso} <Link href="/cancellation-policy" className="font-semibold text-blue-950 underline">{m.cancellationLink}</Link></p>
    </LegalPage>
  );
}
