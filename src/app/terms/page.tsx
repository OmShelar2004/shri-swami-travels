import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalParagraphs, legalMetadata } from "@/components/legal-page";
import { PublishedPolicy } from "@/components/published-policy";
import { legalMessages } from "@/i18n/messages/legal";
import { getMessages } from "@/i18n/server";

export function generateMetadata(): Promise<Metadata> {
  return legalMetadata("terms", "/terms");
}

export default async function TermsPage() {
  const m = await getMessages(legalMessages);
  return (
    <LegalPage page="terms">
      <LegalParagraphs paragraphs={m.terms.paragraphs} />
      <h2 className="text-xl font-bold text-blue-950">{m.bookingTermsHeading}</h2>
      <PublishedPolicy sections={["payment", "cancellation", "refund", "company", "additional"]} fallback={<LegalParagraphs paragraphs={m.payment.paragraphs} />} />
      <p>
        {m.seeAlso} <Link href="/payment-policy" className="font-semibold text-blue-950 underline">{m.paymentLink}</Link>
        {" · "}
        <Link href="/cancellation-policy" className="font-semibold text-blue-950 underline">{m.cancellationLink}</Link>
      </p>
    </LegalPage>
  );
}
