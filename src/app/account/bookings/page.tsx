"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PageHero } from "@/components/page-hero";
import { SiteLayout } from "@/components/site-layout";
import { formatInr, formatIstDate, formatIstDateTime } from "@/features/bookings/format";

type ApiBooking = {
  reference: string;
  status: string;
  paymentStatus: string;
  paymentPlan: string;
  packageTitle: string | null;
  departureAt: string | null;
  travellerCount: number;
  totalAmountPaise: number;
  initialAmountDuePaise: number;
  amountPaidPaise: number;
  outstandingAmountPaise: number;
  balanceDueAt: string | null;
  holdExpiresAt: string | null;
  createdAt: string;
};

const statusLabels: Record<string, string> = {
  pending_payment: "Awaiting payment",
  confirmed: "Confirmed",
  balance_pending: "Balance due",
  completed: "Completed",
  payment_failed: "Payment failed",
  cancelled: "Cancelled",
  expired: "Expired",
  cancellation_requested: "Cancellation requested",
  refund_pending: "Refund pending",
  refunded: "Refunded",
};

export default function MyBookingsPage() {
  const [state, setState] = useState<"loading" | "signed-out" | "ready" | "error">("loading");
  const [bookings, setBookings] = useState<ApiBooking[]>([]);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/bookings", { cache: "no-store" });
      if (response.status === 401) return setState("signed-out");
      if (!response.ok) return setState("error");
      setBookings((await response.json()).bookings);
      setState("ready");
    } catch {
      setState("error");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load
    void load();
  }, [load]);

  async function signOut() {
    await fetch("/api/auth/sign-out", { method: "POST" }).catch(() => undefined);
    setBookings([]);
    setState("signed-out");
  }

  return (
    <SiteLayout>
      <PageHero eyebrow="Your account" title="My bookings" copy="Your booking references, amounts and payment due dates." />
      <main className="bg-slate-50 py-12">
        <div className="mx-auto max-w-4xl space-y-5 px-5">
          {state === "loading" && <p className="text-sm text-slate-600">Loading your bookings…</p>}
          {state === "error" && <p role="alert" className="text-sm text-red-600">Bookings could not be loaded. Please try again shortly.</p>}
          {state === "signed-out" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-700 shadow-sm sm:p-8">
              <p>Please sign in to see your bookings.</p>
              <Link href="/login?next=/account/bookings" className="mt-4 inline-block rounded-lg bg-blue-950 px-5 py-3 font-bold text-white hover:bg-blue-900">Sign in</Link>
            </div>
          )}
          {state === "ready" && (
            <>
              <div className="flex items-center justify-between">
                <Link href="/book" className="text-sm font-semibold text-blue-950 underline">Book another trip</Link>
                <button type="button" onClick={signOut} className="text-sm font-semibold text-slate-600 underline hover:text-slate-900">Sign out</button>
              </div>
              {bookings.length === 0 && <p className="text-sm text-slate-600">You have no bookings yet.</p>}
              {bookings.map((booking) => (
                <article key={booking.reference} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold tracking-wider text-slate-500 uppercase">{booking.reference}</p>
                      <h2 className="mt-1 text-lg font-bold text-blue-950">{booking.packageTitle ?? "Tour booking"}</h2>
                      <p className="text-sm text-slate-600">Departure {formatIstDate(booking.departureAt)} · {booking.travellerCount} traveller{booking.travellerCount === 1 ? "" : "s"}</p>
                    </div>
                    <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">{statusLabels[booking.status] ?? booking.status}</span>
                  </div>
                  <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                    <div><dt className="text-slate-500">Total</dt><dd className="font-semibold text-slate-900">{formatInr(booking.totalAmountPaise)}</dd></div>
                    <div><dt className="text-slate-500">Paid</dt><dd className="font-semibold text-slate-900">{formatInr(booking.amountPaidPaise)}</dd></div>
                    <div><dt className="text-slate-500">Outstanding</dt><dd className="font-semibold text-slate-900">{formatInr(booking.outstandingAmountPaise)}</dd></div>
                  </dl>
                  {booking.status === "pending_payment" && booking.holdExpiresAt && (
                    <p className="mt-3 text-xs text-slate-600">Seats held until {formatIstDateTime(booking.holdExpiresAt)}. Amount due now: {formatInr(booking.initialAmountDuePaise)}.</p>
                  )}
                  {booking.paymentPlan === "advance" && booking.balanceDueAt && (
                    <p className="mt-1 text-xs text-slate-600">Balance due by {formatIstDateTime(booking.balanceDueAt)}.</p>
                  )}
                  <Link href={`/account/bookings/${booking.reference}`} className="mt-3 inline-block text-sm font-semibold text-blue-950 underline">
                    Booking terms &amp; cancellation
                  </Link>
                </article>
              ))}
            </>
          )}
        </div>
      </main>
    </SiteLayout>
  );
}
