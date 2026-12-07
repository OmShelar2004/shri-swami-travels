"use client";

import Image from "next/image";
import { siteConfig } from "@/config/site";
import { useContent, useLanguage, useMessages } from "@/context/language-context";
import { formatInr, formatIstDate, formatIstTime } from "@/features/bookings/format";
import { accountMessages } from "@/i18n/messages/account";

/** A booking as returned by GET /api/bookings (statuses in lowercase). */
export type ApiBooking = {
  reference: string;
  status: string;
  paymentStatus: string;
  paymentPlan: string;
  packageTitle: string | null;
  packageSlug: string | null;
  departureAt: string | null;
  travellerCount: number;
  pickupLocation: string | null;
  travellers: { type: "ADULT" | "CHILD"; fullName: string; age: number | null }[];
  totalAmountPaise: number;
  initialAmountDuePaise: number;
  balanceAmountDuePaise: number;
  amountPaidPaise: number;
  outstandingAmountPaise: number;
  balanceDueAt: string | null;
  holdExpiresAt: string | null;
  createdAt: string;
};

/** Seats are secured once the first payment is in; only then does it read as a valid ticket. */
const VALID_STATUSES = new Set(["confirmed", "balance_pending", "completed"]);

const STAMP_STYLES: Record<string, string> = {
  confirmed: "border-emerald-600 text-emerald-700",
  completed: "border-emerald-600 text-emerald-700",
  balance_pending: "border-amber-500 text-amber-700",
  pending_payment: "border-amber-500 text-amber-700",
};

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[0.65rem] font-bold tracking-widest text-slate-500 uppercase">{label}</dt>
      <dd className="mt-0.5 text-sm font-bold text-slate-900">{value}</dd>
    </div>
  );
}

/**
 * A booking drawn as a travel ticket: the main part with the tour, date and passengers, and a
 * tear-off stub with the booking reference, status stamp and amounts.
 */
export function BookingTicket({ booking }: { booking: ApiBooking }) {
  const m = useMessages(accountMessages);
  const t = m.ticket;
  const { language } = useLanguage();
  const { packages, packageName } = useContent();
  const tour = booking.packageSlug ? packages.find((pkg) => pkg.slug === booking.packageSlug) : undefined;
  const title = tour?.name ?? (booking.packageTitle ? packageName(booking.packageTitle) : m.bookings.tourBooking);
  const valid = VALID_STATUSES.has(booking.status);
  const awaitingPayment = booking.status === "pending_payment";
  // Expired, cancelled or refunded bookings stay visible but faded, and ask for no money.
  const inactive = !valid && !awaitingPayment;
  const statusLabel = m.bookings.status[booking.status] ?? booking.status;

  return (
    <article
      aria-label={`${t.brand} ${booking.reference}`}
      className={`ticket relative flex flex-col overflow-hidden rounded-2xl bg-white shadow-md ring-1 ring-slate-200 sm:flex-row ${inactive ? "opacity-70 grayscale" : ""}`}
    >
      <div className="min-w-0 flex-1">
        <header className="flex items-center justify-between gap-3 bg-blue-950 px-5 py-3 text-white">
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-400 text-sm text-blue-950">✦</span>
            {/* The wordmark is the brand logo, so it stays in English in every language. */}
            <span className="text-sm leading-none font-extrabold tracking-wide">
              SHRI SWAMI <span className="block text-[0.6rem] font-bold tracking-[0.3em] text-amber-300">TRAVELS</span>
            </span>
          </span>
          <span className="text-[0.65rem] font-bold tracking-[0.25em] text-amber-300 uppercase">{t.brand}</span>
        </header>

        <div className="flex gap-4 p-5">
          {tour?.poster && (
            <Image src={tour.poster} alt="" width={96} height={128} className="hidden h-32 w-24 shrink-0 rounded-lg object-cover sm:block" />
          )}
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-extrabold text-blue-950">{title}</h2>
            {tour?.duration && <p className="text-xs text-slate-500">{tour.duration}</p>}
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
              <Field label={t.departureDate} value={formatIstDate(booking.departureAt, language)} />
              <Field label={t.departureTime} value={formatIstTime(booking.departureAt, language)} />
              <Field label={t.travellers} value={String(booking.travellerCount)} />
              <Field label={t.payment} value={booking.paymentPlan === "advance" ? t.planAdvance : t.planFull} />
            </dl>
          </div>
        </div>

        <div className="border-t border-slate-100 px-5 py-4">
          <p className="text-[0.65rem] font-bold tracking-widest text-slate-500 uppercase">{t.passengers}</p>
          <ol className="mt-2 grid gap-1.5 text-sm sm:grid-cols-2">
            {booking.travellers.map((traveller, index) => (
              <li key={`${traveller.fullName}-${index}`} className="flex items-baseline gap-2">
                <span className="w-5 shrink-0 text-xs font-bold text-slate-400">{index + 1}.</span>
                <span className="truncate font-semibold text-slate-900">{traveller.fullName}</span>
                <span className="shrink-0 text-xs text-slate-500">
                  {traveller.type === "CHILD" ? t.child : t.adult}
                  {traveller.age !== null ? ` · ${t.age(traveller.age)}` : ""}
                </span>
              </li>
            ))}
          </ol>
          {booking.pickupLocation && (
            <p className="mt-3 text-sm text-slate-700">
              <span className="font-bold text-slate-500">{t.pickup}: </span>
              {booking.pickupLocation}
            </p>
          )}
        </div>

        {(valid || awaitingPayment) && (
          <p className={`px-5 pb-4 text-xs ${valid ? "text-slate-500" : "font-semibold text-amber-800"}`}>
            {valid ? t.help(siteConfig.primaryContactNumber) : t.notConfirmed}
          </p>
        )}
      </div>

      {/* Tear-off stub. The two circles are the notches of the perforation. */}
      <aside className="relative flex flex-col items-center justify-center gap-3 border-t-2 border-dashed border-slate-300 bg-amber-50 px-5 py-6 text-center sm:w-56 sm:border-t-0 sm:border-l-2">
        <span aria-hidden="true" className="ticket-notch absolute -top-3 -left-3 h-6 w-6 rounded-full bg-slate-50 sm:-top-3 sm:-left-3" />
        <span aria-hidden="true" className="ticket-notch absolute -top-3 -right-3 h-6 w-6 rounded-full bg-slate-50 sm:top-auto sm:right-auto sm:-bottom-3 sm:-left-3" />

        <div>
          <p className="text-[0.65rem] font-bold tracking-widest text-slate-500 uppercase">{t.reference}</p>
          <p className="mt-1 font-mono text-lg font-extrabold tracking-wider text-blue-950">{booking.reference}</p>
        </div>

        <p className={`-rotate-6 rounded-md border-2 px-3 py-1 text-sm font-extrabold tracking-widest uppercase ${STAMP_STYLES[booking.status] ?? "border-slate-400 text-slate-500"}`}>
          {statusLabel}
        </p>

        <dl className="space-y-2">
          <Field label={t.amountPaid} value={formatInr(booking.amountPaidPaise)} />
          {(valid || awaitingPayment) && booking.outstandingAmountPaise > 0 && <Field label={t.balanceDue} value={formatInr(booking.outstandingAmountPaise)} />}
        </dl>

        <p className="text-[0.65rem] text-slate-500">{t.bookedOn(formatIstDate(booking.createdAt, language))}</p>
      </aside>
    </article>
  );
}
