import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";
import { PublishedPolicy } from "@/components/published-policy";

export const metadata: Metadata = { title: "Cancellation and Refund Policy", alternates: { canonical: "/cancellation-policy" } };

export default function CancellationPolicyPage() {
  return (
    <LegalPage title="Cancellation & refund policy">
      <PublishedPolicy
        sections={["cancellation", "refund", "company"]}
        fallback={
          <p>
            A business-approved cancellation and refund policy is required before online booking can be enabled. Policies may vary by
            package, departure date, supplier commitments and payment status.
          </p>
        }
      />
      <p>See also our <Link href="/payment-policy" className="font-semibold text-blue-950 underline">payment policy</Link>.</p>
    </LegalPage>
  );
}
