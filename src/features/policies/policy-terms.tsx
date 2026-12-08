import type { Language } from "@/i18n/language";
import { policyTermsMessages } from "@/i18n/messages/policy";
import type { CancellationTier, PolicyDocument } from "./policy-model";

/**
 * Customer-facing wording generated only from a policy document's values. Used for the admin
 * preview, the public policy pages and checkout. It adds no percentages, fees or promises
 * of its own.
 */
export type PolicySection = "payment" | "cancellation" | "refund" | "company" | "additional";
const ALL_SECTIONS: readonly PolicySection[] = ["payment", "cancellation", "refund", "company", "additional"];

export function PolicyTerms({ policy, headingLevel = 2, sections = ALL_SECTIONS, language = "en" }: {
  policy: PolicyDocument;
  /** The visitor's language; admin screens use English. */
  language?: Language;
  headingLevel?: 2 | 3;
  /** Which parts to show (the public pages show only their own part). Defaults to everything. */
  sections?: readonly PolicySection[];
}) {
  const m = policyTermsMessages[language];
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const show = (section: PolicySection) => sections.includes(section);
  const { payment, refund } = policy;
  const tiers = [...policy.cancellation.tiers].sort((a, b) => b.minDaysBeforeDeparture - a.minDaysBeforeDeparture);
  const balancePercent = 100 - payment.advancePaymentPercent;

  return (
    <div className="space-y-8 text-sm leading-7 text-slate-700">
      {show("payment") && <section aria-labelledby="policy-payment">
        <Heading id="policy-payment" className="text-lg font-bold text-blue-950">{m.paymentHeading}</Heading>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {payment.fullPaymentEnabled && <li>{m.payFullOk}</li>}
          {payment.advancePaymentEnabled && (
            <li>{m.payAdvance(payment.advancePaymentPercent, balancePercent, payment.balanceDueDaysBeforeDeparture)}</li>
          )}
          {payment.advancePaymentEnabled && <li>{m.fullWithin(payment.fullPaymentRequiredWithinDays)}</li>}
          <li>{m.holdNote(payment.holdDurationMinutes)}</li>
          <li>{m.inrNote}</li>
        </ul>
      </section>}

      {show("cancellation") && <section aria-labelledby="policy-cancellation">
        <Heading id="policy-cancellation" className="text-lg font-bold text-blue-950">{m.cancellationHeading}</Heading>
        <p className="mt-2">{m.cancellationIntro}</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[20rem] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <th scope="col" className="py-2 pr-4 font-semibold">{m.whenYouCancel}</th>
                <th scope="col" className="py-2 font-semibold">{m.refundColumn}</th>
              </tr>
            </thead>
            <tbody>
              {tiers.map((tier) => (
                <tr key={tier.minDaysBeforeDeparture} className="border-b border-slate-100">
                  <td className="py-2 pr-4">{describeWindowIn(m, tier)}</td>
                  <td className="py-2 font-semibold text-slate-900">
                    {tier.outcome === "MANUAL_REVIEW" ? m.outcomeManual : m.outcomePercent(tier.refundPercent ?? 0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>}

      {show("refund") && <section aria-labelledby="policy-refund">
        <Heading id="policy-refund" className="text-lg font-bold text-blue-950">{m.refundsHeading}</Heading>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {refund.adminApprovalRequired && <li>{m.refundApproval}</li>}
          {refund.preferOriginalPaymentMethod && <li>{m.refundOriginal}</li>}
          {refund.processingTargetBusinessDays !== null && <li>{m.refundTarget(refund.processingTargetBusinessDays)}</li>}
          {refund.customerNotes && <li className="whitespace-pre-line">{refund.customerNotes}</li>}
        </ul>
      </section>}

      {show("company") && <section aria-labelledby="policy-company">
        <Heading id="policy-company" className="text-lg font-bold text-blue-950">{m.companyHeading}</Heading>
        <p className="mt-2">{m.companyText(refund.companyCancellationAlternativeOfferAllowed)}</p>
      </section>}

      {show("additional") && policy.additionalTerms && (
        <section aria-labelledby="policy-additional">
          <Heading id="policy-additional" className="text-lg font-bold text-blue-950">{m.otherHeading}</Heading>
          <p className="mt-2 whitespace-pre-line">{policy.additionalTerms}</p>
        </section>
      )}
    </div>
  );
}

type TermsText = (typeof policyTermsMessages)["en"];

/** Mirrors describeWindow in policy-model.ts, in the visitor's language. */
function describeWindowIn(m: TermsText, tier: Pick<CancellationTier, "minDaysBeforeDeparture" | "maxDaysBeforeDeparture">) {
  const { minDaysBeforeDeparture: min, maxDaysBeforeDeparture: max } = tier;
  if (max === null) return m.windowOrMore(min);
  if (min === max) return min === 0 ? m.windowDepartureDay : m.windowExact(min);
  return m.windowRange(min, max);
}
