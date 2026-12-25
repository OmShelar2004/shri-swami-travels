import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookingStatusPill } from "@/components/admin/booking-status-pill";
import { getBooking } from "@/features/admin/dashboard-data";
import { bookingStatusLabels, paymentStatusLabels } from "@/features/admin/dashboard-model";
import { requireAdminPage } from "@/features/admin/admin-session";
import { BOOKING_REFERENCE_PATTERN } from "@/features/bookings/booking-service";
import { formatInr, formatIstDate, formatIstDateTime } from "@/features/bookings/format";
import { cancellationStatusLabels } from "@/features/policies/cancellation-admin-data";

export const metadata: Metadata = { title: "Booking" };

const card = "rounded-2xl border border-slate-200 bg-white p-5 text-sm shadow-xs";

export default async function AdminBookingPage({ params }: { params: Promise<{ reference: string }> }) {
  const reference = (await params).reference.toUpperCase();
  const session = await requireAdminPage(`/admin/bookings/${reference}`);
  if (!BOOKING_REFERENCE_PATTERN.test(reference)) notFound();
  const booking = await getBooking(session.supabase, reference);
  if (!booking) notFound();
  const now = new Date();

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/bookings" className="text-sm text-blue-900 hover:underline">← All bookings</Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold text-blue-950">{booking.reference}</h1>
          <BookingStatusPill status={booking.status} holdExpiresAt={booking.holdExpiresAt} now={now} />
        </div>
        <p className="text-sm text-slate-600">Booked {formatIstDateTime(booking.createdAt)}</p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className={card}>
          <h2 className="text-lg font-bold text-blue-950">Customer</h2>
          <dl className="mt-3 grid grid-cols-[8rem_1fr] gap-y-1">
            <dt className="text-slate-500">Name</dt><dd>{booking.customerName}</dd>
            <dt className="text-slate-500">Mobile</dt><dd><a className="text-blue-900 hover:underline" href={`tel:${booking.mobileNumber.replace(/[^0-9+]/g, "")}`}>{booking.mobileNumber}</a></dd>
            <dt className="text-slate-500">Email</dt><dd>{booking.email ?? "—"}</dd>
            <dt className="text-slate-500">Pickup</dt><dd>{booking.pickupLocation ?? "—"}</dd>
            <dt className="text-slate-500">Requests</dt><dd className="whitespace-pre-line">{booking.specialRequirements ?? "—"}</dd>
          </dl>
        </section>

        <section className={card}>
          <h2 className="text-lg font-bold text-blue-950">Trip</h2>
          <dl className="mt-3 grid grid-cols-[8rem_1fr] gap-y-1">
            <dt className="text-slate-500">Tour</dt><dd>{booking.packageTitle ?? "—"}</dd>
            <dt className="text-slate-500">Departure</dt><dd>{formatIstDateTime(booking.departureAt)}</dd>
            <dt className="text-slate-500">Return</dt><dd>{formatIstDate(booking.returnAt)}</dd>
            <dt className="text-slate-500">Travellers</dt><dd>{booking.adults} adult{booking.adults === 1 ? "" : "s"}{booking.children ? `, ${booking.children} child${booking.children === 1 ? "" : "ren"}` : ""}</dd>
            <dt className="text-slate-500">Seat list</dt>
            <dd><Link className="text-blue-900 hover:underline" href={`/admin/bookings?departure=${booking.departureId}`}>Other bookings on this date</Link></dd>
          </dl>
        </section>

        <section className={card}>
          <h2 className="text-lg font-bold text-blue-950">Money</h2>
          <dl className="mt-3 grid grid-cols-[8rem_1fr] gap-y-1">
            <dt className="text-slate-500">Plan</dt><dd>{booking.paymentPlan === "ADVANCE" ? "Advance, balance later" : "Full payment"}</dd>
            <dt className="text-slate-500">Total</dt><dd className="font-semibold">{formatInr(booking.totalAmountPaise)}</dd>
            <dt className="text-slate-500">Due at booking</dt><dd>{formatInr(booking.initialAmountDuePaise)}</dd>
            {booking.balanceAmountDuePaise > 0 && (<><dt className="text-slate-500">Balance</dt><dd>{formatInr(booking.balanceAmountDuePaise)} by {formatIstDateTime(booking.balanceDueAt)}</dd></>)}
            <dt className="text-slate-500">Paid</dt><dd className="font-semibold">{formatInr(booking.amountPaidPaise)}</dd>
            <dt className="text-slate-500">Payment status</dt><dd>{paymentStatusLabels[booking.paymentStatus] ?? booking.paymentStatus}</dd>
            <dt className="text-slate-500">Outstanding</dt><dd>{formatInr(booking.outstandingAmountPaise)}</dd>
            {booking.status === "PENDING_PAYMENT" && (<><dt className="text-slate-500">Seats held until</dt><dd>{formatIstDateTime(booking.holdExpiresAt)}</dd></>)}
          </dl>
          <h3 className="mt-4 font-semibold text-slate-900">Payments</h3>
          {booking.payments.length === 0 ? <p className="text-slate-500">No payments yet (online payment arrives with Milestone 4).</p> : (
            <ul className="mt-1 space-y-1">
              {booking.payments.map((payment, index) => (
                <li key={index}>{formatInr(payment.amountPaise)} · {payment.status.toLowerCase()}{payment.providerPaymentId ? ` · ${payment.providerPaymentId}` : ""} · {formatIstDateTime(payment.capturedAt ?? payment.createdAt)}</li>
              ))}
            </ul>
          )}
        </section>

        <section className={card}>
          <h2 className="text-lg font-bold text-blue-950">Terms and cancellation</h2>
          <p className="mt-3">
            {booking.policy ? (
              <>Accepted <Link className="text-blue-900 hover:underline" href={`/admin/policies/${booking.policy.versionId}`}>policy version {booking.policy.versionNumber}</Link> on {formatIstDateTime(booking.policy.acceptedAt)}.</>
            ) : "No terms saved (booking made before policy management)."}
          </p>
          {booking.cancellations.length === 0 ? <p className="mt-2 text-slate-500">No cancellation requests.</p> : (
            <ul className="mt-2 space-y-1">
              {booking.cancellations.map((request) => (
                <li key={request.id}>
                  <Link className="text-blue-900 hover:underline" href={`/admin/cancellations/${request.id}`}>
                    {cancellationStatusLabels[request.status] ?? request.status}
                  </Link>{" "}
                  · {request.initiatedBy === "COMPANY" ? "by us" : "by customer"} · {formatIstDateTime(request.receivedAt)}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className={card}>
        <h2 className="text-lg font-bold text-blue-950">Travellers</h2>
        <ol className="mt-3 list-decimal space-y-1 pl-5">
          {booking.travellers.map((traveller, index) => (
            <li key={index}>{traveller.fullName} · {traveller.type === "CHILD" ? `child${traveller.age !== null ? `, ${traveller.age}` : ""}` : "adult"}</li>
          ))}
        </ol>
      </section>

      <section className={card}>
        <h2 className="text-lg font-bold text-blue-950">History</h2>
        <ul className="mt-3 space-y-1">
          {booking.history.map((entry, index) => (
            <li key={index}>
              <span className="text-slate-500">{formatIstDateTime(entry.at)}</span> ·{" "}
              {entry.from ? `${bookingStatusLabels[entry.from] ?? entry.from} → ` : ""}{bookingStatusLabels[entry.to] ?? entry.to}
              {entry.reason ? <span className="text-slate-500"> ({entry.reason.replaceAll("_", " ").toLowerCase()})</span> : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
