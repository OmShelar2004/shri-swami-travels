import type { Metadata } from "next";
import Link from "next/link";
import { AddDepartureForm } from "@/components/admin/departure-forms";
import { DepartureTable } from "@/components/admin/departure-table";
import { listDepartures } from "@/features/admin/dashboard-data";
import { requireAdminPage } from "@/features/admin/admin-session";
import { getSiteContent } from "@/i18n/server";

export const metadata: Metadata = { title: "Departures" };

export default async function AdminDeparturesPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const session = await requireAdminPage("/admin/departures");
  const past = (await searchParams).show === "past";
  const [departures, content] = await Promise.all([
    listDepartures(session.supabase, { past, limit: 100 }),
    getSiteContent("en"),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-blue-950">Departures</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          Seats for each date. &ldquo;Held&rdquo; seats belong to unpaid bookings and are released when their hold runs out.
          Closing a date stops new bookings and keeps the ones already made.
        </p>
      </div>
      {!past && <AddDepartureForm tours={content.packages.map((tour) => ({ slug: tour.slug, name: tour.name }))} />}
      <nav aria-label="Which departures" className="flex gap-4 text-sm">
        <Link href="/admin/departures" aria-current={past ? undefined : "page"} className={past ? "text-blue-900 hover:underline" : "font-bold text-slate-900"}>Upcoming</Link>
        <Link href="/admin/departures?show=past" aria-current={past ? "page" : undefined} className={past ? "font-bold text-slate-900" : "text-blue-900 hover:underline"}>Past</Link>
      </nav>
      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <DepartureTable departures={departures} manage={!past} />
      </section>
    </div>
  );
}
