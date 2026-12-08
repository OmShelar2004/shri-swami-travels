"use client";

import { useActionState, useState } from "react";
import { saveDraftAction } from "@/app/admin/policies/actions";
import {
  cancellationTierErrors,
  describeWindow,
  idleActionState,
  type CancellationTier,
  type PaymentPolicy,
  type RefundPolicy,
} from "@/features/policies/policy-model";
import { ActionMessage } from "./action-message";

const input = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const label = "text-sm font-semibold text-slate-800";
const fieldset = "space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs";

type TierRow = { min: string; max: string; outcome: CancellationTier["outcome"]; percent: string };

function toRows(tiers: CancellationTier[]): TierRow[] {
  return tiers.map((tier) => ({
    min: String(tier.minDaysBeforeDeparture),
    max: tier.maxDaysBeforeDeparture === null ? "" : String(tier.maxDaysBeforeDeparture),
    outcome: tier.outcome,
    percent: tier.refundPercent === null ? "" : String(tier.refundPercent),
  }));
}

const toNumber = (value: string) => (/^\d{1,4}$/.test(value.trim()) ? Number(value.trim()) : Number.NaN);

function toTiers(rows: TierRow[]): CancellationTier[] {
  return rows.map((row) => ({
    minDaysBeforeDeparture: toNumber(row.min),
    maxDaysBeforeDeparture: row.max.trim() === "" ? null : toNumber(row.max),
    outcome: row.outcome,
    refundPercent: row.outcome === "MANUAL_REVIEW" ? null : toNumber(row.percent),
  }));
}

export function DraftEditor({ versionId, title, changeSummary, additionalTerms, payment, refund, tiers }: {
  versionId: string;
  title: string;
  changeSummary: string;
  additionalTerms: string | null;
  payment: PaymentPolicy;
  refund: RefundPolicy;
  tiers: CancellationTier[];
}) {
  const [state, action, pending] = useActionState(saveDraftAction, idleActionState);
  const [rows, setRows] = useState<TierRow[]>(() => toRows(tiers));
  const [advanceEnabled, setAdvanceEnabled] = useState(payment.advancePaymentEnabled);
  const parsedTiers = toTiers(rows);
  const rowsAreNumbers = parsedTiers.every((tier) => Number.isInteger(tier.minDaysBeforeDeparture)
    && (tier.maxDaysBeforeDeparture === null || Number.isInteger(tier.maxDaysBeforeDeparture))
    && (tier.refundPercent === null || Number.isInteger(tier.refundPercent)));
  const tierProblems = rowsAreNumbers ? cancellationTierErrors(parsedTiers) : ["Use whole numbers for days and percentages."];

  const update = (index: number, patch: Partial<TierRow>) =>
    setRows((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)));

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="versionId" value={versionId} />
      <input type="hidden" name="cancellationTiers" value={JSON.stringify(parsedTiers)} />

      <fieldset className={fieldset}>
        <legend className="px-1 text-lg font-bold text-blue-950">About this version</legend>
        <label className={`block ${label}`}>Title<input name="title" defaultValue={title} required minLength={3} maxLength={160} className={input} /></label>
        <label className={`block ${label}`}>What changes and why (internal)
          <textarea name="changeSummary" defaultValue={changeSummary} rows={3} maxLength={4000} className={input} />
        </label>
      </fieldset>

      <fieldset className={fieldset}>
        <legend className="px-1 text-lg font-bold text-blue-950">A. Payment</legend>
        <div className="flex flex-wrap gap-6 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" name="fullPaymentEnabled" defaultChecked={payment.fullPaymentEnabled} /> Allow full payment</label>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="advancePaymentEnabled" checked={advanceEnabled} onChange={(event) => setAdvanceEnabled(event.target.checked)} /> Allow advance payment
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className={label}>Advance (% of total)
            <input name="advancePaymentPercent" type="number" min={1} max={99} required defaultValue={payment.advancePaymentPercent} className={input} />
          </label>
          <label className={label}>Balance due (days before departure)
            <input name="balanceDueDaysBeforeDeparture" type="number" min={0} max={365} required defaultValue={payment.balanceDueDaysBeforeDeparture} className={input} />
          </label>
          <label className={label}>Full payment required within (days of departure)
            <input name="fullPaymentRequiredWithinDays" type="number" min={0} max={365} required defaultValue={payment.fullPaymentRequiredWithinDays} className={input} />
          </label>
        </div>
        <p className="text-xs text-slate-500">Currency is fixed to INR and dates use India time (Asia/Kolkata). The advance is rounded up to the paisa; the balance is the rest.</p>
      </fieldset>

      <fieldset className={fieldset}>
        <legend className="px-1 text-lg font-bold text-blue-950">B. Seat reservation</legend>
        <label className={`block max-w-xs ${label}`}>Seat hold while paying (minutes)
          <input name="holdDurationMinutes" type="number" min={1} max={60} required defaultValue={payment.holdDurationMinutes} className={input} />
        </label>
        <p className="text-xs text-slate-500">When the hold runs out, the seats are released and the unpaid booking expires. Those are the only behaviours the system supports, so they are not editable.</p>
      </fieldset>

      <fieldset className={fieldset}>
        <legend className="px-1 text-lg font-bold text-blue-950">C. Cancellation by the customer</legend>
        <p className="text-sm text-slate-600">
          Days are India calendar days from the request to the original departure. The refund percentage applies to the amount paid.
          &ldquo;Manual review&rdquo; means an admin decides the amount; the system never calculates one. Leave &ldquo;To day&rdquo; empty for &ldquo;or more&rdquo;.
          Package or departure terms are set by creating a version for that package or departure.
        </p>
        <div className="space-y-3">
          {rows.map((row, index) => (
            <div key={index} className="grid items-end gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-[1fr_1fr_1.4fr_1fr_auto]">
              <label className={label}>From day<input aria-label={`Window ${index + 1} from day`} value={row.min} onChange={(event) => update(index, { min: event.target.value })} inputMode="numeric" className={input} /></label>
              <label className={label}>To day<input aria-label={`Window ${index + 1} to day`} value={row.max} onChange={(event) => update(index, { max: event.target.value })} inputMode="numeric" placeholder="or more" className={input} /></label>
              <label className={label}>Outcome
                <select value={row.outcome} onChange={(event) => update(index, { outcome: event.target.value as TierRow["outcome"] })} className={input}>
                  <option value="REFUND_PERCENT">Refund a percentage</option>
                  <option value="MANUAL_REVIEW">Manual review by admin</option>
                </select>
              </label>
              <label className={label}>Refund %
                <input value={row.outcome === "MANUAL_REVIEW" ? "" : row.percent} disabled={row.outcome === "MANUAL_REVIEW"}
                  onChange={(event) => update(index, { percent: event.target.value })} inputMode="numeric" className={input} />
              </label>
              <button type="button" onClick={() => setRows((current) => current.filter((_, rowIndex) => rowIndex !== index))}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm hover:bg-white">Remove</button>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => setRows((current) => [...current, { min: "", max: "", outcome: "REFUND_PERCENT", percent: "" }])}
          className="rounded-lg border border-blue-950 px-4 py-2 text-sm font-semibold text-blue-950 hover:bg-blue-50">Add window</button>
        {tierProblems.length > 0 ? (
          <p className="text-sm text-amber-800">{tierProblems[0]} You can still save; publishing needs this fixed.</p>
        ) : (
          <p className="text-sm text-green-800">Windows look complete: {[...parsedTiers].sort((a, b) => b.minDaysBeforeDeparture - a.minDaysBeforeDeparture).map(describeWindow).join(" · ")}.</p>
        )}
      </fieldset>

      <fieldset className={fieldset}>
        <legend className="px-1 text-lg font-bold text-blue-950">D. Refunds</legend>
        <ul className="list-disc pl-5 text-sm text-slate-600">
          <li>Every refund needs explicit admin approval (always on).</li>
          <li>Refunds go back to the original payment method where supported (always on).</li>
          <li>If the company cancels, the customer can always choose a full refund; travel credit is never forced (always on).</li>
        </ul>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>Refund processing estimate (business days, optional)
            <input name="processingTargetBusinessDays" type="number" min={1} max={90} defaultValue={refund.processingTargetBusinessDays ?? ""} className={input} />
          </label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input type="checkbox" name="companyCancellationAlternativeOfferAllowed" defaultChecked={refund.companyCancellationAlternativeOfferAllowed} />
            When we cancel, we may also offer an alternative departure
          </label>
        </div>
        <label className={`block ${label}`}>Extra refund notes shown to customers (optional)
          <textarea name="customerNotes" defaultValue={refund.customerNotes ?? ""} rows={2} maxLength={4000} className={input} />
        </label>
      </fieldset>

      <fieldset className={fieldset}>
        <legend className="px-1 text-lg font-bold text-blue-950">Other terms shown to customers (optional)</legend>
        <textarea name="additionalTerms" defaultValue={additionalTerms ?? ""} rows={5} maxLength={20000} className={input}
          placeholder="Only terms the owner has approved. Leave empty if none." />
      </fieldset>

      <ActionMessage state={state} />
      <button disabled={pending} className="rounded-lg bg-blue-950 px-6 py-3 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-60">
        {pending ? "Saving…" : "Save draft"}
      </button>
    </form>
  );
}
