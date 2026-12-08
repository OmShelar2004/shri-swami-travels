import type { Metadata } from "next";
import Link from "next/link";
import { CompanyCancellationForm } from "@/components/admin/cancellation-forms";
import { requireAdminPage } from "@/features/admin/admin-session";
import { formatInr, formatIstDateTime } from "@/features/bookings/format";
import { cancellationStatusLabels, listCancellationRequests } from "@/features/policies/cancellation-admin-data";
import { listScopeOptions } from "@/features/policies/policy-admin-data";

export const metadata: Metadata = { title: "Cancellations & refunds" };

export default async function CancellationsPage() {
  const session = await requireAdminPage("/admin/cancellations");
  const [requests, options] = await Promise.all([
    listCancellationRequests(session.supabase),
    session.role === "OWNER" ? listScopeOptions(session.supabase) : Promise.resolve(null),
  ]);
  const open = requests.filter((request) => !["COMPLETED", "REJECTED"].includes(request.status));
  const closed = requests.filter((request) => ["COMPLETED", "REJECTED"].includes(request.status));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-blue-950">Cancellations &amp; refunds</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          Each request is calculated from the policy the customer accepted when booking, never the latest one. An owner approves or
          rejects it; recording the refund payment is a separate step.
        </p>
      </div>
      {[["Open", open], ["Closed", closed]].map(([title, items]) => (
        <section key={title as string} className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          <h2 className="border-b border-slate-100 px-5 py-3 font-bold text-slate-900">{title as string} ({(items as typeof requests).length})</h2>
          {(items as typeof requests).length === 0 ? <p className="px-5 py-4 text-sm text-slate-500">None.</p> : (
            <ul className="divide-y divide-slate-100">
              {(items as typeof requests).map((request) => (
                <li key={request.id}>
                  <Link href={`/admin/cancellations/${request.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm hover:bg-slate-50">
                    <span>
                      <span className="font-semibold text-slate-900">{request.bookingReference ?? "Booking"} · {request.customerName ?? "Customer"}</span>
                      <span className="block text-xs text-slate-500">
                        {request.initiatedBy === "COMPANY" ? "Cancelled by us" : "Requested by customer"} · {formatIstDateTime(request.receivedAt)}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block font-semibold">{cancellationStatusLabels[request.status] ?? request.status}</span>
                      <span className="block text-xs text-slate-500">
                        {request.approvedRefundPaise !== null ? `Approved ${formatInr(request.approvedRefundPaise)}`
                          : request.requiresManualReview ? "Manual review"
                            : request.proposedRefundPaise !== null ? `Proposed ${formatInr(request.proposedRefundPaise)}` : ""}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
      {options && <CompanyCancellationForm departures={options.departures} />}
    </div>
  );
}
