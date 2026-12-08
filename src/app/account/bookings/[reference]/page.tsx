"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { BookingTermsPanel } from "@/components/booking/booking-terms-panel";
import { BookingTicket, type ApiBooking } from "@/components/booking/booking-ticket";
import { Skeleton } from "@/components/motion/skeleton";
import { PageHero } from "@/components/page-hero";
import { PayButton } from "@/components/payment/pay-button";
import { SiteLayout } from "@/components/site-layout";
import { useMessages } from "@/context/language-context";
import { accountMessages } from "@/i18n/messages/account";

type State =
  | { kind: "loading" }
  | { kind: "signed-out" }
  | { kind: "not-found" }
  | { kind: "error" }
  | { kind: "ready"; booking: ApiBooking };

/** One booking as a ticket the customer can show on their phone or print. */
export default function BookingTicketPage({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = use(params);
  const messages = useMessages(accountMessages);
  const t = messages.ticket;
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/bookings/${encodeURIComponent(reference)}`, { cache: "no-store" })
      .then(async (response) => {
        if (cancelled) return;
        if (response.status === 401) return setState({ kind: "signed-out" });
        if (response.status === 404) return setState({ kind: "not-found" });
        if (!response.ok) return setState({ kind: "error" });
        setState({ kind: "ready", booking: (await response.json()).booking });
      })
      .catch(() => !cancelled && setState({ kind: "error" }));
    return () => {
      cancelled = true;
    };
  }, [reference]);

  return (
    <SiteLayout>
      <PageHero eyebrow={messages.bookings.eyebrow} title={t.pageTitle} copy={t.pageCopy} />
      <main className="bg-slate-50 py-12">
        <div className="mx-auto max-w-4xl space-y-5 px-5">
          <Link href="/account/bookings" className="no-print text-sm font-semibold text-blue-950 underline underline-offset-2">← {t.back}</Link>
          {state.kind === "loading" && <Skeleton rows={1} variant="cards" label={t.loading} />}
          {state.kind === "error" && <p role="alert" className="text-sm text-red-600">{messages.bookings.error}</p>}
          {state.kind === "not-found" && <p role="alert" className="text-sm text-slate-700">{t.notFound}</p>}
          {state.kind === "signed-out" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-700 shadow-sm sm:p-8">
              <p>{messages.bookings.signInPrompt}</p>
              <Link href={`/login?next=${encodeURIComponent(`/account/bookings/${reference}`)}`} className="mt-4 inline-block rounded-lg bg-blue-950 px-5 py-3 font-bold text-white hover:bg-blue-900">{messages.bookings.signIn}</Link>
            </div>
          )}
          {state.kind === "ready" && (
            <>
              <div className="print-area">
                <BookingTicket booking={state.booking} />
              </div>
              <div className="no-print flex flex-wrap items-center gap-4">
                {state.booking.status === "pending_payment" && state.booking.holdExpiresAt && (
                  <PayButton reference={state.booking.reference} amountPaise={state.booking.initialAmountDuePaise} kind="initial" />
                )}
                {state.booking.status === "balance_pending" && state.booking.outstandingAmountPaise > 0 && (
                  <PayButton reference={state.booking.reference} amountPaise={state.booking.outstandingAmountPaise} kind="balance" />
                )}
                <button type="button" onClick={() => window.print()} className="rounded-lg bg-blue-950 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-900">
                  {t.print}
                </button>
              </div>
              <BookingTermsPanel reference={state.booking.reference} />
            </>
          )}
        </div>
      </main>
    </SiteLayout>
  );
}
