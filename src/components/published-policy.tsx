import Link from "next/link";
import { formatIstDate } from "@/features/bookings/format";
import { PolicyTerms, type PolicySection } from "@/features/policies/policy-terms";
import { getPublishedDefaultPolicy } from "@/features/policies/public-policy";
import { policyTermsMessages } from "@/i18n/messages/policy";
import { getLanguage } from "@/i18n/server";

/**
 * Public policy text generated from the published default policy, in the visitor's language.
 * Before an owner publishes one, it shows only the fallback wording: no draft or proposed terms
 * are ever shown to the public.
 */
export async function PublishedPolicy({ sections, fallback }: { sections: readonly PolicySection[]; fallback: React.ReactNode }) {
  const [policy, language] = await Promise.all([getPublishedDefaultPolicy(), getLanguage()]);
  const m = policyTermsMessages[language];
  if (!policy) {
    return (
      <>
        {fallback}
        <p>
          {m.contactBefore}{" "}
          <Link href="/contact" className="font-semibold text-blue-950 underline">{m.contactLink}</Link>
        </p>
      </>
    );
  }
  return (
    <>
      <p className="rounded-lg bg-slate-50 px-4 py-3 text-xs text-slate-600">
        {m.versionNote(policy.versionNumber, policy.effectiveFrom ? formatIstDate(policy.effectiveFrom, language) : null)}
      </p>
      <PolicyTerms policy={policy} sections={sections} language={language} />
    </>
  );
}
