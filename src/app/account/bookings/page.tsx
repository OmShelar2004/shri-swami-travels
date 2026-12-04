"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PageHero } from "@/components/page-hero";
import { SiteLayout } from "@/components/site-layout";
import { formatInr, formatIstDate, formatIstDateTime } from "@/features/bookings/format";
import { Skeleton } from "@/components/motion/skeleton";
import { useContent, useLanguage, useMessages } from "@/context/language-context";
import { accountMessages } from "@/i18n/messages/account";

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

export default function MyBookingsPage() {
  const m = useMessages(accountMessages).bookings;
  const { language } = useLanguage();
  const { packageName } = useContent();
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
      <PageHero eyebrow={m.eyebrow} title={m.title} copy={m.copy} />
      <main className="bg-slate-50 py-12">
        <div className="mx-auto max-w-4xl space-y-5 px-5">
          {state === "loading" && <Skeleton rows={3} variant="cards" label={m.loading} />}
          {state === "error" && <p role="alert" className="text-sm text-red-600">{m.error}</p>}
          {state === "signed-out" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-700 shadow-sm sm:p-8">
              <p>{m.signInPrompt}</p>
              <Link href="/login?next=/account/bookings" className="mt-4 inline-block rounded-lg bg-blue-950 px-5 py-3 font-bold text-white hover:bg-blue-900">{m.signIn}</Link>
            </div>
          )}
          {state === "ready" && (
            <>
              <div className="flex items-center justify-between">
                <Link href="/book" className="text-sm font-semibold text-blue-950 underline">{m.bookAnother}</Link>
                <button type="button" onClick={signOut} className="text-sm font-semibold text-slate-600 underline hover:text-slate-900">{m.signOut}</button>
              </div>
              {bookings.length === 0 && <p className="text-sm text-slate-600">{m.none}</p>}
              {bookings.map((booking) => (
                <article key={booking.reference} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold tracking-wider text-slate-500 uppercase">{booking.reference}</p>
                      <h2 className="mt-1 text-lg font-bold text-blue-950">{booking.packageTitle ? packageName(booking.packageTitle) : m.tourBooking}</h2>
                      <p className="text-sm text-slate-600">{m.departure(formatIstDate(booking.departureAt, language), booking.travellerCount)}</p>
                    </div>
                    <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">{m.status[booking.status] ?? booking.status}</span>
                  </div>
                  <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                    <div><dt className="text-slate-500">{m.total}</dt><dd className="font-semibold text-slate-900">{formatInr(booking.totalAmountPaise)}</dd></div>
                    <div><dt className="text-slate-500">{m.paid}</dt><dd className="font-semibold text-slate-900">{formatInr(booking.amountPaidPaise)}</dd></div>
                    <div><dt className="text-slate-500">{m.outstanding}</dt><dd className="font-semibold text-slate-900">{formatInr(booking.outstandingAmountPaise)}</dd></div>
                  </dl>
                  {booking.status === "pending_payment" && booking.holdExpiresAt && (
                    <p className="mt-3 text-xs text-slate-600">{m.heldUntil(formatIstDateTime(booking.holdExpiresAt, language), formatInr(booking.initialAmountDuePaise))}</p>
                  )}
                  {booking.paymentPlan === "advance" && booking.balanceDueAt && (
                    <p className="mt-1 text-xs text-slate-600">{m.balanceDue(formatIstDateTime(booking.balanceDueAt, language))}</p>
                  )}
                </article>
              ))}
            </>
          )}
        </div>
      </main>
    </SiteLayout>
  );
}
