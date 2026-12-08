import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { requireAdminPage } from "@/features/admin/admin-session";
import { formatIstDateTime } from "@/features/bookings/format";
import { adminTourRows, listTourEdits } from "@/features/content/content-admin";
import { ContentSetupWarning } from "@/components/admin/content-setup-warning";

export const metadata: Metadata = { title: "Tours & destinations" };

const sourceLabel = { "built-in": "Original", edited: "Changed by you", added: "Added by you" } as const;

export default async function ToursAdminPage() {
  const session = await requireAdminPage("/admin/content/tours");
  const edits = await listTourEdits(session.supabase);
  const rows = adminTourRows(edits ?? []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/admin/content" className="text-sm font-semibold text-blue-950 underline">← Website content</Link>
          <h1 className="mt-2 text-2xl font-bold text-blue-950">Tours &amp; destinations</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">
            Tap a tour to change it, or add a new one. Destinations are tours shown on the Destinations page slider.
          </p>
        </div>
        <Link href="/admin/content/tours/new" className="rounded-lg bg-amber-400 px-5 py-2.5 text-sm font-bold text-blue-950 shadow-sm hover:bg-amber-300">+ Add a new tour</Link>
      </div>
      {!edits && <ContentSetupWarning />}

      <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white shadow-xs">
        {rows.map((row) => (
          <li key={row.slug}>
            <Link href={`/admin/content/tours/${row.slug}`} className="flex items-center gap-4 px-4 py-3 hover:bg-slate-50">
              <span className="relative h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                <Image src={row.image} alt="" fill unoptimized className={`object-cover ${row.hidden ? "grayscale" : ""}`} sizes="80px" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-slate-900">{row.name}</span>
                <span className="mt-1 flex flex-wrap gap-1.5 text-xs font-semibold">
                  {row.hidden && <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-slate-700">Hidden</span>}
                  {!row.hidden && row.listOnToursPage && <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-blue-900">Tours page</span>}
                  {!row.hidden && row.destinationOrder !== null && <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-900">Destinations slider #{row.destinationOrder}</span>}
                  {row.source !== "built-in" && <span className="rounded-full bg-green-50 px-2.5 py-0.5 text-green-800">{sourceLabel[row.source]}</span>}
                </span>
              </span>
              {row.updatedAt && <span className="hidden w-36 text-right text-xs text-slate-500 lg:block">{formatIstDateTime(row.updatedAt)}</span>}
              <span aria-hidden className="text-lg text-slate-400">›</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
