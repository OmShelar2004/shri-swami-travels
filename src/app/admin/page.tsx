import type { Metadata } from "next";
import Link from "next/link";
import { BookingTable } from "@/components/admin/booking-table";
import { DepartureTable } from "@/components/admin/departure-table";
import { getOverview } from "@/features/admin/dashboard-data";
import { requireAdminPage } from "@/features/admin/admin-session";

export const metadata: Metadata = { title: "Overview" };

export default async function AdminOverviewPage() {
  const session = await requireAdminPage("/admin");
  const now = new Date();
  const overview = await getOverview(session.supabase, now);

  const tiles: { label: string; value: number; href: string; note?: string; alert?: boolean }[] = [
    { label: "Bookings today", value: overview.bookingsToday, href: "/admin/bookings", note: "India time" },
    { label: "Bookings in the last 7 days", value: overview.bookingsThisWeek, href: "/admin/bookings" },
    { label: "Unpaid bookings on hold", value: overview.activeHolds, href: "/admin/bookings?status=PENDING_PAYMENT" },
    { label: "Confirmed bookings", value: overview.confirmed, href: "/admin/bookings?status=CONFIRMED" },
    { label: "Balance still due", value: overview.balanceDue, href: "/admin/bookings?status=BALANCE_PENDING" },
    { label: "Open cancellations", value: overview.openCancellations, href: "/admin/cancellations", alert: overview.openCancellations > 0 },
    { label: "New tour enquiries", value: overview.newEnquiries, href: "/admin/enquiries", alert: overview.newEnquiries > 0 },
    { label: "New vehicle enquiries", value: overview.newVehicleEnquiries, href: "/admin/enquiries#vehicles", alert: overview.newVehicleEnquiries > 0 },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-blue-950">Overview</h1>
        <p className="mt-1 text-sm text-slate-600">What is happening on the website. This area only shows information; nothing here changes a booking.</p>
      </div>

      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map((tile) => (
          <Link key={tile.label} href={tile.href}
            className={`rounded-2xl border bg-white p-4 shadow-xs hover:border-blue-900 ${tile.alert ? "border-amber-400" : "border-slate-200"}`}>
            <span className="block text-3xl font-bold text-blue-950">{tile.value}</span>
            <span className="mt-1 block text-sm text-slate-700">{tile.label}</span>
            {tile.note && <span className="block text-xs text-slate-500">{tile.note}</span>}
          </Link>
        ))}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h2 className="font-bold text-slate-900">Latest bookings</h2>
          <Link href="/admin/bookings" className="text-sm text-blue-900 hover:underline">All bookings →</Link>
        </div>
        <BookingTable bookings={overview.recentBookings} now={now} />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h2 className="font-bold text-slate-900">Next departures</h2>
          <Link href="/admin/departures" className="text-sm text-blue-900 hover:underline">All departures →</Link>
        </div>
        <DepartureTable departures={overview.upcomingDepartures} />
      </section>
    </div>
  );
}
