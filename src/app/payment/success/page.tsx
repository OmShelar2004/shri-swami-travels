import Link from "next/link";
import { SiteLayout } from "@/components/site-layout";
import { getBookingRequestContext } from "@/features/bookings/booking-context";
import { getCustomerBooking, type CustomerBooking } from "@/features/bookings/booking-service";
import { formatInr, formatIstDateTime } from "@/features/bookings/format";
import { accountMessages } from "@/i18n/messages/account";
import { paymentMessages } from "@/i18n/messages/payment";
import { getLanguage, getMessages } from "@/i18n/server";

/** Reads the booking again from the database, so this page only shows what the server recorded. */
async function loadBooking(reference: string | undefined): Promise<CustomerBooking | null> {
  if (!reference) return null;
  try {
    const { customerId, repository } = await getBookingRequestContext();
    return await getCustomerBooking({ repository, customerId, reference: reference.toUpperCase() });
  } catch {
    return null;
  }
}

export default async function PaymentSuccessPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const { booking: bookingParam } = await searchParams;
  const language = await getLanguage();
  const m = (await getMessages(paymentMessages)).success;
  const ticketText = (await getMessages(accountMessages)).ticket;
  const booking = await loadBooking(typeof bookingParam === "string" ? bookingParam : undefined);

  let title = m.genericTitle;
  let text = m.genericText;
  if (booking?.status === "CONFIRMED") {
    title = m.confirmedTitle;
    text = m.confirmedText;
  } else if (booking?.status === "BALANCE_PENDING") {
    title = m.advanceTitle;
    text = m.advanceText(formatInr(booking.outstandingAmountPaise), formatIstDateTime(booking.balanceDueAt, language));
  } else if (booking && booking.amountPaidPaise > 0) {
    title = m.reviewTitle;
    text = m.reviewText;
  } else if (booking?.status === "PENDING_PAYMENT") {
    title = m.processingTitle;
    text = m.processingText;
  }

  return (
    <SiteLayout>
      <main className="mx-auto max-w-2xl px-5 py-20 text-center sm:py-28">
        <p className="text-sm font-bold tracking-[.18em] text-amber-700 uppercase">{m.eyebrow}</p>
        <h1 className="mt-4 text-3xl font-semibold text-slate-950 sm:text-4xl">{title}</h1>
        <p className="mt-5 leading-7 text-slate-600">{text}</p>
        {booking && (
          <dl className="mx-auto mt-8 grid max-w-sm grid-cols-2 gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left text-sm shadow-sm">
            <div><dt className="text-slate-500">{m.reference}</dt><dd className="font-bold text-blue-950">{booking.reference}</dd></div>
            <div><dt className="text-slate-500">{m.paid}</dt><dd className="font-bold text-blue-950">{formatInr(booking.amountPaidPaise)}</dd></div>
          </dl>
        )}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          {booking && (booking.status === "CONFIRMED" || booking.status === "BALANCE_PENDING") ? (
            <>
              <Link href={`/account/bookings/${booking.reference}`} className="inline-flex min-h-11 items-center rounded-lg bg-blue-950 px-5 py-3 text-sm font-bold text-white hover:bg-blue-900">{ticketText.view}</Link>
              <Link href="/account/bookings" className="inline-flex min-h-11 items-center text-sm font-semibold text-blue-950 underline underline-offset-2">{m.viewBookings}</Link>
            </>
          ) : (
            <Link href="/account/bookings" className="inline-flex min-h-11 items-center rounded-lg bg-blue-950 px-5 py-3 text-sm font-bold text-white hover:bg-blue-900">{m.viewBookings}</Link>
          )}
          <Link href="/" className="inline-flex min-h-11 items-center text-sm font-semibold text-amber-700">{m.home}</Link>
        </div>
      </main>
    </SiteLayout>
  );
}
