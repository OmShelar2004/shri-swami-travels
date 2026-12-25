"use client";

import { useActionState } from "react";
import {
  createRefundAction,
  createSplitRefundAction,
  decideCancellationAction,
  recordCustomerDecisionAction,
  startCompanyCancellationAction,
  updateRefundAction,
} from "@/app/admin/cancellations/actions";
import { idleActionState } from "@/features/policies/policy-model";
import { ActionMessage } from "./action-message";

const input = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const label = "block text-sm font-semibold text-slate-800";
const card = "space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs";
const primary = "rounded-lg bg-blue-950 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-60";

const toRupees = (paise: number) => (paise / 100).toFixed(2).replace(/\.00$/, "");

export function DecisionForm({ requestId, proposedPaise, maxPaise, manualReview, companyInitiated }: {
  requestId: string; proposedPaise: number | null; maxPaise: number; manualReview: boolean; companyInitiated: boolean;
}) {
  const [state, action, pending] = useActionState(decideCancellationAction, idleActionState);
  return (
    <form action={action} className={`${card} border-blue-200`}>
      <input type="hidden" name="requestId" value={requestId} />
      <h2 className="text-lg font-bold text-blue-950">Decision (owner only)</h2>
      <p className="text-sm text-slate-600">
        {companyInitiated
          ? "Company cancellation: the refund must be the full amount paid."
          : manualReview
            ? "Manual review: the system has not calculated an amount. Decide one yourself and explain it."
            : "The proposed amount comes from the policy the customer accepted. You may change it, but explain why."}
        {" "}Approving cancels the booking and frees its seats. Paying the refund is a separate step below.
      </p>
      <fieldset className="flex flex-wrap gap-6 text-sm">
        <legend className="sr-only">Decision</legend>
        <label className="flex items-center gap-2"><input type="radio" name="decision" value="approve" defaultChecked /> Approve cancellation</label>
        {!companyInitiated && <label className="flex items-center gap-2"><input type="radio" name="decision" value="reject" /> Reject (keep the booking)</label>}
      </fieldset>
      <label className={label}>Approved refund (₹, up to {toRupees(maxPaise)} paid)
        <input name="refundRupees" inputMode="decimal" defaultValue={proposedPaise === null ? "" : toRupees(proposedPaise)}
          readOnly={companyInitiated} className={input} placeholder={manualReview ? "Enter the amount you decided" : undefined} />
      </label>
      <label className={label}>Reason (kept in the audit history)
        <textarea name="reason" required minLength={3} maxLength={2000} rows={2} className={input} />
      </label>
      <ActionMessage state={state} />
      <button disabled={pending} className={primary}>{pending ? "Saving…" : "Record decision"}</button>
    </form>
  );
}

export function CustomerDecisionForm({ requestId, alternative }: { requestId: string; alternative: string | null }) {
  const [state, action, pending] = useActionState(recordCustomerDecisionAction, idleActionState);
  return (
    <form action={action} className={card}>
      <input type="hidden" name="requestId" value={requestId} />
      <h2 className="text-lg font-bold text-blue-950">Record the customer&rsquo;s choice</h2>
      <p className="text-sm text-slate-600">Use this when the customer tells you their choice by phone or email.</p>
      <fieldset className="space-y-2 text-sm">
        <legend className="sr-only">Customer choice</legend>
        <label className="flex items-center gap-2"><input type="radio" name="decision" value="FULL_REFUND" defaultChecked /> Full refund of everything paid</label>
        {alternative && <label className="flex items-center gap-2"><input type="radio" name="decision" value="ACCEPT_ALTERNATIVE" /> Move to the alternative: {alternative}</label>}
      </fieldset>
      <label className={label}>Note (how and when the customer told you)
        <input name="note" maxLength={2000} className={input} />
      </label>
      <ActionMessage state={state} />
      <button disabled={pending} className={primary}>{pending ? "Saving…" : "Record choice"}</button>
    </form>
  );
}

export function CompanyCancellationForm({ departures }: { departures: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState(startCompanyCancellationAction, idleActionState);
  return (
    <form action={action} className={card}>
      <h2 className="text-lg font-bold text-blue-950">Cancel a booking on the company&rsquo;s behalf (owner only)</h2>
      <p className="text-sm text-slate-600">
        For example when a departure cannot run. Customer cancellation charges do not apply: the customer is offered a full refund
        and, optionally, an alternative departure. Travel credit is never forced.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>Booking reference
          <input name="bookingReference" required placeholder="SST-AB12CD34" className={input} />
        </label>
        <label className={label}>Alternative departure (optional)
          <select name="alternativeDepartureId" defaultValue="" className={input}>
            <option value="">None: full refund only</option>
            {departures.map((departure) => <option key={departure.id} value={departure.id}>{departure.label}</option>)}
          </select>
        </label>
      </div>
      <label className={label}>Reason (shared with the customer)
        <textarea name="reason" required minLength={3} maxLength={2000} rows={2} className={input} />
      </label>
      <ActionMessage state={state} />
      <button disabled={pending} className={primary}>{pending ? "Starting…" : "Start company cancellation"}</button>
    </form>
  );
}

/** One click for the whole refund; `parts` previews how it is divided over the customer's payments. */
export function SplitRefundForm({ requestId, parts, remainingPaise }: {
  requestId: string; parts: { id: string; label: string; amountPaise: number }[]; remainingPaise: number;
}) {
  const [state, action, pending] = useActionState(createSplitRefundAction, idleActionState);
  return (
    <form action={action} className={card}>
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="amountPaise" value={remainingPaise} />
      <h2 className="text-lg font-bold text-blue-950">Record the refund: ₹{toRupees(remainingPaise)}</h2>
      <p className="text-sm text-slate-600">
        {parts.length > 1
          ? "The customer paid in more than one payment, so the refund is split. In Razorpay, refund these amounts on these payments:"
          : "In Razorpay, refund this amount on this payment:"}
      </p>
      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
        {parts.map((part) => (
          <li key={part.id} className="px-4 py-2"><span className="font-semibold">₹{toRupees(part.amountPaise)}</span> from the payment of {part.label}</li>
        ))}
      </ul>
      <p className="text-sm text-slate-600">Recording does not send any money. A second click cannot refund twice.</p>
      <ActionMessage state={state} />
      <button disabled={pending} className={primary}>{pending ? "Saving…" : "Record refund"}</button>
    </form>
  );
}

/** Manual alternative: choose the payment and the amount. */
export function CreateRefundForm({ requestId, payments, remainingPaise }: {
  requestId: string; payments: { id: string; label: string; availablePaise: number }[]; remainingPaise: number;
}) {
  const [state, action, pending] = useActionState(createRefundAction, idleActionState);
  return (
    <form action={action} className={card}>
      <input type="hidden" name="requestId" value={requestId} />
      <h2 className="text-lg font-bold text-blue-950">Record a refund on one payment</h2>
      <p className="text-sm text-slate-600">
        Refund to the original payment wherever possible. Still to refund: ₹{toRupees(remainingPaise)}. The system refuses anything
        above the approved amount, so a second click cannot refund twice.
      </p>
      {payments.length === 0 ? (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          This booking has no captured payment with money left to refund.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>Original payment
            <select name="paymentId" required className={input}>
              {payments.map((payment) => <option key={payment.id} value={payment.id}>{payment.label}</option>)}
            </select>
          </label>
          <label className={label}>Amount (₹)
            <input name="amountRupees" inputMode="decimal" required defaultValue={toRupees(Math.min(remainingPaise, payments[0].availablePaise))} className={input} />
          </label>
        </div>
      )}
      <ActionMessage state={state} />
      <button disabled={pending || payments.length === 0} className={primary}>{pending ? "Saving…" : "Record refund"}</button>
    </form>
  );
}

export function UpdateRefundForm({ requestId, refundId }: { requestId: string; refundId: string }) {
  const [state, action, pending] = useActionState(updateRefundAction, idleActionState);
  return (
    <form action={action} className="mt-3 space-y-3 rounded-lg bg-slate-50 p-4">
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="refundId" value={refundId} />
      <fieldset className="flex flex-wrap gap-6 text-sm">
        <legend className="sr-only">Refund result</legend>
        <label className="flex items-center gap-2"><input type="radio" name="status" value="REFUNDED" defaultChecked /> Refunded</label>
        <label className="flex items-center gap-2"><input type="radio" name="status" value="FAILED" /> Failed</label>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={label}>Provider refund reference<input name="providerRefundId" maxLength={200} className={input} /></label>
        <label className={label}>Failure reason (if failed)<input name="failureReason" maxLength={2000} className={input} /></label>
      </div>
      <ActionMessage state={state} />
      <button disabled={pending} className={primary}>{pending ? "Saving…" : "Update refund"}</button>
    </form>
  );
}
