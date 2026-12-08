import { describeWindow, type CancellationTier, type PolicyDocument } from "./policy-model";

/**
 * Customer-facing wording generated only from a policy document's values. Used for the admin
 * preview, the public policy pages and checkout. It adds no percentages, fees or promises
 * of its own.
 */
export type PolicySection = "payment" | "cancellation" | "refund" | "company" | "additional";
const ALL_SECTIONS: readonly PolicySection[] = ["payment", "cancellation", "refund", "company", "additional"];

export function PolicyTerms({ policy, headingLevel = 2, sections = ALL_SECTIONS }: {
  policy: PolicyDocument;
  headingLevel?: 2 | 3;
  /** Which parts to show (the public pages show only their own part). Defaults to everything. */
  sections?: readonly PolicySection[];
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const show = (section: PolicySection) => sections.includes(section);
  const { payment, refund } = policy;
  const tiers = [...policy.cancellation.tiers].sort((a, b) => b.minDaysBeforeDeparture - a.minDaysBeforeDeparture);
  const balancePercent = 100 - payment.advancePaymentPercent;

  return (
    <div className="space-y-8 text-sm leading-7 text-slate-700">
      {show("payment") && <section aria-labelledby="policy-payment">
        <Heading id="policy-payment" className="text-lg font-bold text-blue-950">Payment</Heading>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {payment.fullPaymentEnabled && <li>You can pay the full amount when you book.</li>}
          {payment.advancePaymentEnabled && (
            <li>
              Or pay a {payment.advancePaymentPercent}% advance when you book and the remaining {balancePercent}% at least{" "}
              {payment.balanceDueDaysBeforeDeparture} day{payment.balanceDueDaysBeforeDeparture === 1 ? "" : "s"} before departure.
            </li>
          )}
          {payment.advancePaymentEnabled && (
            <li>
              Bookings made {payment.fullPaymentRequiredWithinDays} day{payment.fullPaymentRequiredWithinDays === 1 ? "" : "s"} or
              less before departure must be paid in full.
            </li>
          )}
          <li>
            Your seats are held for {payment.holdDurationMinutes} minutes while you pay. If payment is not completed in that time,
            the seats are released and the unpaid booking expires.
          </li>
          <li>All amounts are in Indian Rupees (INR) and are calculated by us, not by your browser.</li>
        </ul>
      </section>}

      {show("cancellation") && <section aria-labelledby="policy-cancellation">
        <Heading id="policy-cancellation" className="text-lg font-bold text-blue-950">Cancellation by you</Heading>
        <p className="mt-2">
          Every cancellation request is reviewed by our team. Days are counted in India time (IST), from the day we receive your
          request to your original departure date. Refund percentages apply to the amount you have paid.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[20rem] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <th scope="col" className="py-2 pr-4 font-semibold">When you cancel</th>
                <th scope="col" className="py-2 font-semibold">Refund</th>
              </tr>
            </thead>
            <tbody>
              {tiers.map((tier) => (
                <tr key={tier.minDaysBeforeDeparture} className="border-b border-slate-100">
                  <td className="py-2 pr-4">{describeWindow(tier)}</td>
                  <td className="py-2 font-semibold text-slate-900">{describeOutcome(tier)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>}

      {show("refund") && <section aria-labelledby="policy-refund">
        <Heading id="policy-refund" className="text-lg font-bold text-blue-950">Refunds</Heading>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {refund.adminApprovalRequired && <li>Every refund is checked and approved by our team before it is paid.</li>}
          {refund.preferOriginalPaymentMethod && <li>Refunds go back to your original payment method wherever possible.</li>}
          {refund.processingTargetBusinessDays !== null && (
            <li>
              We aim to process an approved refund within {refund.processingTargetBusinessDays} business day
              {refund.processingTargetBusinessDays === 1 ? "" : "s"}. This is an estimate, not a guarantee; your bank may take longer.
            </li>
          )}
          {refund.customerNotes && <li className="whitespace-pre-line">{refund.customerNotes}</li>}
        </ul>
      </section>}

      {show("company") && <section aria-labelledby="policy-company">
        <Heading id="policy-company" className="text-lg font-bold text-blue-950">If we cancel your trip</Heading>
        <p className="mt-2">
          If Shri Swami Travels cancels your booking, the cancellation charges above do not apply. You can choose a full refund of
          everything you paid
          {refund.companyCancellationAlternativeOfferAllowed ? ", or move to an alternative departure if we offer one" : ""}. We will
          never make you accept travel credit instead of a refund.
        </p>
      </section>}

      {show("additional") && policy.additionalTerms && (
        <section aria-labelledby="policy-additional">
          <Heading id="policy-additional" className="text-lg font-bold text-blue-950">Other terms</Heading>
          <p className="mt-2 whitespace-pre-line">{policy.additionalTerms}</p>
        </section>
      )}
    </div>
  );
}

function describeOutcome(tier: CancellationTier) {
  if (tier.outcome === "MANUAL_REVIEW") return "Reviewed case by case by our team";
  return `${tier.refundPercent}% of the amount paid`;
}
