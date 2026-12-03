import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";
import { PublishedPolicy } from "@/components/published-policy";

export const metadata: Metadata = { title: "Terms and Conditions", alternates: { canonical: "/terms" } };

export default function TermsPage() {
  return (
    <LegalPage title="Terms & conditions">
      <p>
        Terms for tours, vehicle rental and customer responsibilities will be published after they are reviewed and approved by
        Shri Swami Travels. Please confirm the applicable terms with the travel team before making an arrangement.
      </p>
      <h2 className="text-xl font-bold text-blue-950">Booking terms</h2>
      <PublishedPolicy
        sections={["payment", "cancellation", "refund", "company", "additional"]}
        fallback={<p>Booking, payment and cancellation terms for online booking will be published here once approved.</p>}
      />
      <p>
        These are also shown separately as our <Link href="/payment-policy" className="font-semibold text-blue-950 underline">payment policy</Link>{" "}
        and <Link href="/cancellation-policy" className="font-semibold text-blue-950 underline">cancellation &amp; refund policy</Link>.
      </p>
    </LegalPage>
  );
}
