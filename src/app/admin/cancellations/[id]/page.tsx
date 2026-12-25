import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { CreateRefundForm, CustomerDecisionForm, DecisionForm, SplitRefundForm, UpdateRefundForm } from "@/components/admin/cancellation-forms";
import { requireAdminPage } from "@/features/admin/admin-session";
import { formatInr, formatIstDateTime } from "@/features/bookings/format";
import { cancellationStatusLabels, getCancellationRequest } from "@/features/policies/cancellation-admin-data";
import { planRefundSplit, refundablePayments } from "@/features/policies/refund-split";

export const metadata: Metadata = { title: "Cancellation request" };

const refundStatusLabels: Record<string, string> = { PENDING: "Pending", REFUNDED: "Refunded", FAILED: "Failed" };

export default async function CancellationRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireAdminPage(`/admin/cancellations/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  const request = await getCancellationRequest(session.supabase, id);
  if (!request) notFound();

  const isOwner = session.role === "OWNER";
  const company = request.initiatedBy === "COMPANY";
  const refundedOrPending = request.refunds.filter((refund) => refund.status !== "FAILED").reduce((sum, refund) => sum + refund.amountPaise, 0);
  const remaining = Math.max((request.approvedRefundPaise ?? 0) - refundedOrPending, 0);
  const payments = refundablePayments(request.payments, request.refunds).map((payment) => ({
    ...payment,
    label: `${formatInr(payment.amountPaise)}${payment.providerPaymentId ? ` · ${payment.providerPaymentId}` : ""} · ${formatIstDateTime(payment.capturedAt)}`,
  }));
  const split = planRefundSplit(payments, remaining);
  const refundSource = (paymentId: string) => {
    const payment = request.payments.find((item) => item.id === paymentId);
    return payment ? ` from the ${formatInr(payment.amountPaise)} payment${payment.providerPaymentId ? ` (${payment.providerPaymentId})` : ""}` : "";
  };

  return (
    <div className="space-y-8">
      <div>
        <Link href="/admin/cancellations" className="text-sm text-blue-900 hover:underline">← All cancellations</Link>
        <h1 className="mt-2 text-2xl font-bold text-blue-950">{request.bookingReference} · {cancellationStatusLabels[request.status] ?? request.status}</h1>
        <p className="text-sm text-slate-600">{company ? "Cancelled by Shri Swami Travels" : "Requested by the customer"} · received {formatIstDateTime(request.receivedAt)}</p>
      </div>

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm shadow-xs">
          <h2 className="text-lg font-bold text-blue-950">Booking</h2>
          <dl className="mt-3 grid grid-cols-2 gap-y-1">
            <dt className="text-slate-500">Customer</dt><dd>{request.customerName}</dd>
            <dt className="text-slate-500">Trip</dt><dd>{request.packageTitle ?? "—"}</dd>
            <dt className="text-slate-500">Departure</dt><dd>{formatIstDateTime(request.departureAt)}</dd>
            <dt className="text-slate-500">Total</dt><dd>{formatInr(request.totalAmountPaise)}</dd>
            <dt className="text-slate-500">Paid</dt><dd className="font-semibold">{formatInr(request.amountPaidPaise)}</dd>
            <dt className="text-slate-500">Booking status</dt><dd>{request.bookingStatus.replaceAll("_", " ").toLowerCase()}</dd>
            <dt className="text-slate-500">Policy</dt>
            <dd>{request.policyVersionId ? <Link className="text-blue-900 hover:underline" href={`/admin/policies/${request.policyVersionId}`}>terms the customer accepted</Link> : "none saved (older booking)"}</dd>
          </dl>
          <p className="mt-3 whitespace-pre-line rounded-lg bg-slate-50 p-3"><span className="font-semibold">Reason given: </span>{request.requestReason}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm shadow-xs">
          <h2 className="text-lg font-bold text-blue-950">Calculation (cannot be changed)</h2>
          <p className="mt-3">{request.calculation.explanation ?? "No explanation recorded."}</p>
          <p className="mt-3 text-base font-bold">
            {request.requiresManualReview ? "Manual review: no amount calculated"
              : request.proposedRefundPaise !== null ? `Proposed refund: ${formatInr(request.proposedRefundPaise)}` : ""}
          </p>
          {request.reviewedAt && (
            <div className="mt-4 rounded-lg bg-slate-50 p-3">
              <p className="font-semibold">Decision {formatIstDateTime(request.reviewedAt)}{request.approvedRefundPaise !== null ? `: refund ${formatInr(request.approvedRefundPaise)}` : ""}</p>
              {request.reviewReason && <p className="mt-1 whitespace-pre-line">{request.reviewReason}</p>}
            </div>
          )}
          {request.customerDecision && (
            <p className="mt-3">Customer chose: <span className="font-semibold">{request.customerDecision === "FULL_REFUND" ? "full refund" : `alternative departure (${request.alternativeDeparture ?? ""})`}</span>
              {request.customerDecidedAt ? ` on ${formatIstDateTime(request.customerDecidedAt)}` : ""}{request.customerDecisionNote ? ` · ${request.customerDecisionNote}` : ""}</p>
          )}
          {request.customerDecision === "ACCEPT_ALTERNATIVE" && (
            <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900">Staff still need to move this booking to the new departure; that step is not automated yet.</p>
          )}
        </div>
      </section>

      {request.status === "AWAITING_CUSTOMER_DECISION" && <CustomerDecisionForm requestId={request.id} alternative={request.alternativeDeparture} />}
      {request.status === "REQUESTED" && isOwner && (
        <DecisionForm requestId={request.id} proposedPaise={request.proposedRefundPaise} maxPaise={request.amountPaidPaise}
          manualReview={request.requiresManualReview} companyInitiated={company} />
      )}
      {request.status === "REQUESTED" && !isOwner && (
        <p className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">Waiting for an owner admin to approve or reject.</p>
      )}

      {(request.status === "APPROVED" || request.status === "PROCESSING" || request.refunds.length > 0) && (
        <section className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-lg font-bold text-blue-950">Refunds</h2>
            {request.refunds.length === 0 ? <p className="mt-2 text-sm text-slate-500">No refund recorded yet.</p> : (
              <ul className="mt-3 divide-y divide-slate-100 text-sm">
                {request.refunds.map((refund) => (
                  <li key={refund.id} className="py-3">
                    <p><span className="font-semibold">{formatInr(refund.amountPaise)}</span>{refundSource(refund.paymentId)} · {refundStatusLabels[refund.status] ?? refund.status}
                      {refund.providerRefundId ? ` · ref ${refund.providerRefundId}` : ""}{refund.completedAt ? ` · ${formatIstDateTime(refund.completedAt)}` : ""}
                      {refund.failureReason ? ` · ${refund.failureReason}` : ""}</p>
                    {refund.status === "PENDING" && <UpdateRefundForm requestId={request.id} refundId={refund.id} />}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {(request.status === "APPROVED" || request.status === "PROCESSING") && remaining > 0 && (
            <>
              {split && (
                <SplitRefundForm requestId={request.id} remainingPaise={remaining}
                  parts={split.map((part) => ({ id: part.payment.id, label: part.payment.label, amountPaise: part.amountPaise }))} />
              )}
              <details open={!split}>
                <summary className="cursor-pointer text-sm font-semibold text-blue-900">Choose the payment and amount myself</summary>
                <div className="mt-3">
                  <CreateRefundForm requestId={request.id} remainingPaise={remaining}
                    payments={payments.map(({ id, label, availablePaise }) => ({ id, label, availablePaise }))} />
                </div>
              </details>
            </>
          )}
        </section>
      )}
    </div>
  );
}
