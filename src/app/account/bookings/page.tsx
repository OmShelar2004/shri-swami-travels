"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PageHero } from "@/components/page-hero";
import { SiteLayout } from "@/components/site-layout";
import { formatInr, formatIstDateTime } from "@/features/bookings/format";
import { BookingTicket, type ApiBooking } from "@/components/booking/booking-ticket";
import { Skeleton } from "@/components/motion/skeleton";
import { PayButton } from "@/components/payment/pay-button";
import { useLanguage, useMessages } from "@/context/language-context";
import { accountMessages } from "@/i18n/messages/account";

export default function MyBookingsPage() {
  const messages = useMessages(accountMessages);
  const m = messages.bookings;
  const { language } = useLanguage();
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
                <div key={booking.reference} className="space-y-3">
                  <BookingTicket booking={booking} />
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-1">
                    {booking.status === "pending_payment" && booking.holdExpiresAt && (
                      <p className="w-full text-xs text-slate-600">{m.heldUntil(formatIstDateTime(booking.holdExpiresAt, language), formatInr(booking.initialAmountDuePaise))}</p>
                    )}
                    {booking.status === "balance_pending" && booking.balanceDueAt && booking.outstandingAmountPaise > 0 && (
                      <p className="w-full text-xs text-slate-600">{m.balanceDue(formatIstDateTime(booking.balanceDueAt, language))}</p>
                    )}
                    {booking.status === "pending_payment" && booking.holdExpiresAt && (
                      <PayButton reference={booking.reference} amountPaise={booking.initialAmountDuePaise} kind="initial" />
                    )}
                    {booking.status === "balance_pending" && booking.outstandingAmountPaise > 0 && (
                      <PayButton reference={booking.reference} amountPaise={booking.outstandingAmountPaise} kind="balance" />
                    )}
                    <Link href={`/account/bookings/${booking.reference}`} className="text-sm font-semibold text-blue-950 underline underline-offset-2 hover:text-blue-800">{messages.ticket.view}</Link>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </main>
    </SiteLayout>
  );
}
