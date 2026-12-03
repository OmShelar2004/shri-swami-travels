"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { PageHero } from "@/components/page-hero";
import { SiteLayout } from "@/components/site-layout";
import { formatInr, formatIstDate, formatIstDateTime } from "@/features/bookings/format";
import type { PolicyDocument } from "@/features/policies/policy-model";
import { PolicyTerms } from "@/features/policies/policy-terms";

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
type Booking = { reference: string; packageTitle: string | null; departureAt: string | null; totalAmountPaise: number; amountPaidPaise: number };

const cancellationLabels: Record<string, string> = {
  REQUESTED: "Cancellation requested. Our team is reviewing it.",
  AWAITING_CUSTOMER_DECISION: "We had to cancel this trip. Please call or WhatsApp us to choose a full refund or the other date offered.",
  APPROVED: "Cancellation approved. Your refund is being arranged.",
  PROCESSING: "Cancellation approved. Your refund is being processed.",
  COMPLETED: "Cancellation completed.",
  REJECTED: "Your cancellation request was not approved. Please contact us if you have questions.",
  FAILED: "There was a problem with your refund. Our team will contact you.",
};
const OPEN = ["REQUESTED", "AWAITING_CUSTOMER_DECISION", "APPROVED", "PROCESSING"];

export default function BookingTermsPage() {
  const { reference } = useParams<{ reference: string }>();
  const [state, setState] = useState<"loading" | "signed-out" | "not-found" | "ready" | "error">("loading");
  const [booking, setBooking] = useState<Booking | null>(null);
  const [terms, setTerms] = useState<Terms | null>(null);
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      const [bookingResponse, termsResponse] = await Promise.all([
        fetch(`/api/bookings/${encodeURIComponent(reference)}`, { cache: "no-store" }),
        fetch(`/api/bookings/${encodeURIComponent(reference)}/terms`, { cache: "no-store" }),
      ]);
      if (bookingResponse.status === 401) return setState("signed-out");
      if (bookingResponse.status === 404 || termsResponse.status === 404) return setState("not-found");
      if (!bookingResponse.ok || !termsResponse.ok) return setState("error");
      setBooking((await bookingResponse.json()).booking);
      setTerms((await termsResponse.json()).terms);
      setState("ready");
    } catch {
      setState("error");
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
      if (!response.ok) return setMessage(json.error?.message ?? "The request could not be sent. Please try again.");
      setTerms(json.terms);
      setConfirming(false);
      setReason("");
    } catch {
      setMessage("Network error. Please check your bookings page before trying again.");
    } finally {
      setSubmitting(false);
    }
  }

  const cancellation = terms?.cancellation ?? null;
  const hasOpenRequest = cancellation ? OPEN.includes(cancellation.status) : false;

  return (
    <SiteLayout>
      <PageHero eyebrow="Your booking" title={reference} copy="The booking terms you accepted, and cancellation requests." />
      <main className="bg-slate-50 py-12">
        <div className="mx-auto max-w-3xl space-y-6 px-5">
          <Link href="/account/bookings" className="text-sm font-semibold text-blue-950 underline">← My bookings</Link>
          {state === "loading" && <p className="text-sm text-slate-600">Loading…</p>}
          {state === "error" && <p role="alert" className="text-sm text-red-600">This booking could not be loaded. Please try again shortly.</p>}
          {state === "not-found" && <p className="text-sm text-slate-600">Booking not found.</p>}
          {state === "signed-out" && (
            <p className="text-sm text-slate-700">Please <Link className="font-bold underline" href={`/login?next=${encodeURIComponent(`/account/bookings/${reference}`)}`}>sign in</Link> to see this booking.</p>
          )}

          {state === "ready" && booking && terms && (
            <>
              <section className="rounded-2xl border border-slate-200 bg-white p-6 text-sm shadow-sm">
                <h2 className="text-lg font-bold text-blue-950">{booking.packageTitle ?? "Tour booking"}</h2>
                <p className="text-slate-600">Departure {formatIstDate(booking.departureAt)} · total {formatInr(booking.totalAmountPaise)} · paid {formatInr(booking.amountPaidPaise)}</p>
              </section>

              {cancellation && (
                <section role="status" className="rounded-2xl border border-blue-200 bg-blue-50 p-6 text-sm text-slate-800">
                  <h2 className="font-bold text-blue-950">{cancellationLabels[cancellation.status] ?? "Cancellation in progress."}</h2>
                  <p className="mt-1 text-xs text-slate-600">Received {formatIstDateTime(cancellation.receivedAt)}</p>
                  {cancellation.approvedRefundPaise !== null ? (
                    <p className="mt-3 font-semibold">Approved refund: {formatInr(cancellation.approvedRefundPaise)}</p>
                  ) : cancellation.explanation && (
                    <p className="mt-3">{cancellation.explanation}</p>
                  )}
                </section>
              )}

              {terms.canRequestCancellation && !hasOpenRequest && (
                <section className="rounded-2xl border border-slate-200 bg-white p-6 text-sm shadow-sm">
                  <h2 className="font-bold text-blue-950">Need to cancel?</h2>
                  <p className="mt-1 text-slate-600">
                    We work out any refund from the terms below, counting days before departure in India time from when we receive your request.
                    Our team reviews every request; nothing is cancelled until it is approved.
                  </p>
                  {!confirming ? (
                    <button type="button" onClick={() => setConfirming(true)} className="mt-4 rounded-lg border border-red-300 px-4 py-2 font-semibold text-red-700 hover:bg-red-50">
                      Request cancellation
                    </button>
                  ) : (
                    <form onSubmit={requestCancellation} className="mt-4 space-y-3">
                      <label htmlFor="reason" className="block font-semibold text-slate-800">Why do you want to cancel?</label>
                      <textarea id="reason" required minLength={3} maxLength={4000} rows={3} value={reason} onChange={(event) => setReason(event.target.value)}
                        className="block w-full rounded-lg border border-slate-300 px-3 py-2" />
                      {message && <p role="alert" className="text-red-600">{message}</p>}
                      <div className="flex gap-3">
                        <button type="submit" disabled={submitting} className="rounded-lg bg-red-700 px-4 py-2 font-bold text-white hover:bg-red-600 disabled:opacity-60">
                          {submitting ? "Sending…" : "Send cancellation request"}
                        </button>
                        <button type="button" onClick={() => setConfirming(false)} className="px-4 py-2 font-semibold text-slate-600">Keep my booking</button>
                      </div>
                    </form>
                  )}
                </section>
              )}
              {!terms.canRequestCancellation && !cancellation && (
                <p className="text-sm text-slate-600">Online cancellation is available once a booking is paid. For anything else, please call or WhatsApp us.</p>
              )}

              <section className="rounded-2xl border border-slate-200 bg-white p-6 text-sm shadow-sm">
                {terms.policy ? (
                  <>
                    <p className="mb-4 text-xs text-slate-500">
                      You accepted version {terms.policy.versionNumber} of these terms on {formatIstDateTime(terms.acceptedAt)}. Later changes to our terms do not apply to this booking.
                    </p>
                    <PolicyTerms policy={terms.policy} />
                  </>
                ) : (
                  <p className="text-slate-600">This booking was made before booking terms were saved with each booking. Please contact us for the terms that apply.</p>
                )}
              </section>
            </>
          )}
        </div>
      </main>
    </SiteLayout>
  );
}
