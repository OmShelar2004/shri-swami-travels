import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";
import { PublishedPolicy } from "@/components/published-policy";

export const metadata: Metadata = { title: "Payment Policy", alternates: { canonical: "/payment-policy" } };

export default function PaymentPolicyPage() {
  return (
    <LegalPage title="Payment policy">
      <PublishedPolicy
        sections={["payment"]}
        fallback={<p>Our payment terms for online booking are being finalised and will be published here once approved by Shri Swami Travels.</p>}
      />
      <p>See also our <Link href="/cancellation-policy" className="font-semibold text-blue-950 underline">cancellation &amp; refund policy</Link>.</p>
    </LegalPage>
  );
}
