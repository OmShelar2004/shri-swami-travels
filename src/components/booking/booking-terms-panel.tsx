"use client";

import { useCallback, useEffect, useState } from "react";
import { useLanguage, useMessages } from "@/context/language-context";
import { formatInr, formatIstDateTime } from "@/features/bookings/format";
import type { PolicyDocument } from "@/features/policies/policy-model";
import { PolicyTerms } from "@/features/policies/policy-terms";
import { bookingTermsMessages } from "@/i18n/messages/policy";

type Terms = {
  reference: string;
  status: string;
  policy: PolicyDocument | null;
  acceptedAt: string | null;
  canRequestCancellation: boolean;
  cancellation: {
    status: string;
    initiatedBy: "CUSTOMER" | "COMPANY";
    receivedAt: string;
    explanation: string | null;
    requiresManualReview: boolean;
    proposedRefundPaise: number | null;
    approvedRefundPaise: number | null;
  } | null;
};

const OPEN = ["REQUESTED", "AWAITING_CUSTOMER_DECISION", "APPROVED", "PROCESSING"];

/** Below the ticket: the terms the customer accepted, and cancellation requests. Not printed. */
export function BookingTermsPanel({ reference }: { reference: string }) {
  const m = useMessages(bookingTermsMessages);
  const { language } = useLanguage();
  const [terms, setTerms] = useState<Terms | null>(null);
  const [failed, setFailed] = useState(false);
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/bookings/${encodeURIComponent(reference)}/terms`, { cache: "no-store" });
      if (!response.ok) return setFailed(true);
      setTerms((await response.json()).terms);
    } catch {
      setFailed(true);
    }
  }, [reference]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load
    void load();
  }, [load]);

  async function requestCancellation(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setMessage("");
    try {
      const response = await fetch(`/api/bookings/${encodeURIComponent(reference)}/cancellation`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const json = await response.json();
      if (!response.ok) return setMessage(json.error?.message ?? m.requestFailed);
      setTerms(json.terms);
      setConfirming(false);
      setReason("");
    } catch {
      setMessage(m.network);
    } finally {
      setSubmitting(false);
    }
  }

  if (failed) return <p role="alert" className="no-print text-sm text-red-600">{m.loadFailed}</p>;
  if (!terms) return null;

  const cancellation = terms.cancellation;
  const hasOpenRequest = cancellation ? OPEN.includes(cancellation.status) : false;

  return (
    <div className="no-print space-y-5">
      {cancellation && (
        <section role="status" className="rounded-2xl border border-blue-200 bg-blue-50 p-6 text-sm text-slate-800">
          <h2 className="font-bold text-blue-950">{m.status[cancellation.status] ?? m.inProgress}</h2>
          <p className="mt-1 text-xs text-slate-600">{m.received(formatIstDateTime(cancellation.receivedAt, language))}</p>
          {cancellation.approvedRefundPaise !== null ? (
            <p className="mt-3 font-semibold">{m.approvedRefund(formatInr(cancellation.approvedRefundPaise))}</p>
          ) : cancellation.explanation && (
            <p className="mt-3">{cancellation.explanation}</p>
          )}
        </section>
      )}

      {terms.canRequestCancellation && !hasOpenRequest && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 text-sm shadow-sm">
          <h2 className="font-bold text-blue-950">{m.needToCancel}</h2>
          <p className="mt-1 text-slate-600">{m.cancelIntro}</p>
          {!confirming ? (
            <button type="button" onClick={() => setConfirming(true)} className="mt-4 rounded-lg border border-red-300 px-4 py-2 font-semibold text-red-700 hover:bg-red-50">
              {m.requestCancellation}
            </button>
          ) : (
            <form onSubmit={requestCancellation} className="mt-4 space-y-3">
              <label htmlFor="reason" className="block font-semibold text-slate-800">{m.whyCancel}</label>
              <textarea id="reason" required minLength={3} maxLength={4000} rows={3} value={reason} onChange={(event) => setReason(event.target.value)}
                className="block w-full rounded-lg border border-slate-300 px-3 py-2" />
              {message && <p role="alert" className="text-red-600">{message}</p>}
              <div className="flex gap-3">
                <button type="submit" disabled={submitting} className="rounded-lg bg-red-700 px-4 py-2 font-bold text-white hover:bg-red-600 disabled:opacity-60">
                  {submitting ? m.sending : m.sendRequest}
                </button>
                <button type="button" onClick={() => setConfirming(false)} className="px-4 py-2 font-semibold text-slate-600">{m.keepBooking}</button>
              </div>
            </form>
          )}
        </section>
      )}
      {!terms.canRequestCancellation && !cancellation && <p className="text-sm text-slate-600">{m.cancelAfterPayment}</p>}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 text-sm shadow-sm">
        <h2 className="mb-3 text-lg font-bold text-blue-950">{m.termsHeading}</h2>
        {terms.policy ? (
          <>
            <p className="mb-4 text-xs text-slate-500">{m.acceptedNote(terms.policy.versionNumber, formatIstDateTime(terms.acceptedAt, language))}</p>
            <PolicyTerms policy={terms.policy} headingLevel={3} language={language} />
          </>
        ) : (
          <p className="text-slate-600">{m.noSavedTerms}</p>
        )}
      </section>
    </div>
  );
}
