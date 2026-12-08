import Link from "next/link";
import { formatIstDate } from "@/features/bookings/format";
import { PolicyTerms, type PolicySection } from "@/features/policies/policy-terms";
import { getPublishedDefaultPolicy } from "@/features/policies/public-policy";

/**
 * Public policy text generated from the published default policy. Before an owner publishes one,
 * it shows only the fallback wording: no draft or proposed terms are ever shown to the public.
 */
export async function PublishedPolicy({ sections, fallback }: { sections: readonly PolicySection[]; fallback: React.ReactNode }) {
  const policy = await getPublishedDefaultPolicy();
  if (!policy) {
    return (
      <>
        {fallback}
        <p>
          Please <Link href="/contact" className="font-semibold text-blue-950 underline">contact us</Link> to confirm the terms for your trip
          before booking.
        </p>
      </>
    );
  }
  return (
    <>
      <p className="rounded-lg bg-slate-50 px-4 py-3 text-xs text-slate-600">
        Version {policy.versionNumber}
        {policy.effectiveFrom ? `, in force since ${formatIstDate(policy.effectiveFrom)}` : ""}. Some tours or departure dates can have
        their own terms. The terms shown at checkout, which are saved with your booking, are the ones that apply to you. Later
        changes do not affect bookings already made.
      </p>
      <PolicyTerms policy={policy} sections={sections} />
    </>
  );
}
