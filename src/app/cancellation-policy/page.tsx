import type { Metadata } from "next";
import { LegalPage, legalMetadata } from "@/components/legal-page";

export function generateMetadata(): Promise<Metadata> {
  return legalMetadata("cancellation", "/cancellation-policy");
}

export default function CancellationPolicyPage() {
  return <LegalPage page="cancellation" />;
}
