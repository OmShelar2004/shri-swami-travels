import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { BookingTable } from "@/components/admin/booking-table";
import { listBookings, listDepartures } from "@/features/admin/dashboard-data";
import {
  BOOKINGS_PAGE_SIZE,
  BOOKING_STATUS_FILTERS,
  bookingStatusLabels,
  cleanSearch,
  readPage,
  readStatusFilter,
} from "@/features/admin/dashboard-model";
import { requireAdminPage } from "@/features/admin/admin-session";
import { formatIstDate } from "@/features/bookings/format";

export const metadata: Metadata = { title: "Bookings" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const input = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";

export default async function AdminBookingsPage({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireAdminPage("/admin/bookings");
  const params = await searchParams;
  const search = cleanSearch(first(params.q));
  const status = readStatusFilter(first(params.status));
  const departure = z.uuid().safeParse(first(params.departure));
  const departureId = departure.success ? departure.data : null;
  const page = readPage(first(params.page));
  const now = new Date();

  const [{ bookings, total }, upcoming, past] = await Promise.all([
    listBookings(session.supabase, { search, status, departureId, page }),
    listDepartures(session.supabase, { now, limit: 100 }),
    listDepartures(session.supabase, { now, past: true, limit: 30 }),
  ]);
  const pages = Math.max(1, Math.ceil(total / BOOKINGS_PAGE_SIZE));
  const link = (target: number) => {
    const query = new URLSearchParams();
    if (search) query.set("q", search);
    if (status) query.set("status", status);
    if (departureId) query.set("departure", departureId);
    if (target > 1) query.set("page", String(target));
    const text = query.toString();
    return `/admin/bookings${text ? `?${text}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-blue-950">Bookings</h1>
        <p className="mt-1 text-sm text-slate-600">Newest first. Open a booking to see travellers, payments, its history and the terms accepted.</p>
      </div>

      <form method="get" className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs md:grid-cols-[2fr_1fr_2fr_auto]">
        <label className="text-sm font-semibold text-slate-800">Search
          <input name="q" defaultValue={search ?? ""} placeholder="Reference, name, phone or email" maxLength={80} className={input} />
        </label>
        <label className="text-sm font-semibold text-slate-800">Status
          <select name="status" defaultValue={status ?? ""} className={input}>
            <option value="">All</option>
            {BOOKING_STATUS_FILTERS.map((value) => <option key={value} value={value}>{bookingStatusLabels[value]}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold text-slate-800">Departure
          <select name="departure" defaultValue={departureId ?? ""} className={input}>
            <option value="">All</option>
            {departureId && !upcoming.some((item) => item.id === departureId) && !past.some((item) => item.id === departureId) && (
              <option value={departureId}>Selected departure</option>
            )}
            <optgroup label="Upcoming">
              {upcoming.map((item) => <option key={item.id} value={item.id}>{formatIstDate(item.departureAt)} · {item.packageTitle ?? "Tour"}</option>)}
            </optgroup>
            <optgroup label="Recent past">
              {past.map((item) => <option key={item.id} value={item.id}>{formatIstDate(item.departureAt)} · {item.packageTitle ?? "Tour"}</option>)}
            </optgroup>
          </select>
        </label>
        <div className="flex items-end gap-2">
          <button className="rounded-lg bg-blue-950 px-4 py-2 text-sm font-bold text-white hover:bg-blue-900">Show</button>
          <Link href="/admin/bookings" className="px-2 py-2 text-sm text-slate-600 hover:underline">Clear</Link>
        </div>
      </form>

      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <p className="border-b border-slate-100 px-5 py-3 text-sm text-slate-600">{total} booking{total === 1 ? "" : "s"}</p>
        <BookingTable bookings={bookings} now={now} />
        {pages > 1 && (
          <nav aria-label="Pages" className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm">
            {page > 1 ? <Link href={link(page - 1)} className="text-blue-900 hover:underline">← Newer</Link> : <span />}
            <span className="text-slate-500">Page {page} of {pages}</span>
            {page < pages ? <Link href={link(page + 1)} className="text-blue-900 hover:underline">Older →</Link> : <span />}
          </nav>
        )}
      </section>
    </div>
  );
}
