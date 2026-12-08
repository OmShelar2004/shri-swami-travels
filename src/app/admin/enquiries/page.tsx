import type { Metadata } from "next";
import { listEnquiries, type EnquiryRow } from "@/features/admin/dashboard-data";
import { requireAdminPage } from "@/features/admin/admin-session";
import { formatIstDateTime } from "@/features/bookings/format";

export const metadata: Metadata = { title: "Enquiries" };

const statusLabels: Record<string, string> = { NEW: "New", IN_PROGRESS: "In progress", CLOSED: "Closed" };

function EnquiryList({ id, title, items }: { id: string; title: string; items: EnquiryRow[] }) {
  return (
    <section id={id} className="rounded-2xl border border-slate-200 bg-white shadow-xs">
      <h2 className="border-b border-slate-100 px-5 py-3 font-bold text-slate-900">{title} ({items.length})</h2>
      {items.length === 0 ? <p className="px-5 py-4 text-sm text-slate-500">None yet.</p> : (
        <ul className="divide-y divide-slate-100">
          {items.map((item) => (
            <li key={item.id} className="px-5 py-4 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold text-slate-900">
                  {item.name} ·{" "}
                  <a className="text-blue-900 hover:underline" href={`tel:${item.mobile.replace(/[^0-9+]/g, "")}`}>{item.mobile}</a>
                  {item.email ? <span className="font-normal text-slate-600"> · {item.email}</span> : null}
                </p>
                <p className="text-xs text-slate-500">
                  <span className={`mr-2 rounded-full px-2 py-0.5 font-bold ${item.status === "NEW" ? "bg-amber-100 text-amber-900" : "bg-slate-100 text-slate-700"}`}>
                    {statusLabels[item.status] ?? item.status}
                  </span>
                  {formatIstDateTime(item.createdAt)}
                </p>
              </div>
              {item.about && <p className="mt-1 text-xs text-slate-500">About: {item.about}</p>}
              <p className="mt-2 whitespace-pre-line text-slate-700">{item.message}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function AdminEnquiriesPage() {
  const session = await requireAdminPage("/admin/enquiries");
  const { tours, vehicles } = await listEnquiries(session.supabase);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-blue-950">Enquiries</h1>
        <p className="mt-1 text-sm text-slate-600">Messages sent through the website, newest first (latest 100 of each kind).</p>
      </div>
      <EnquiryList id="tours" title="Tour and booking enquiries" items={tours} />
      <EnquiryList id="vehicles" title="Vehicle rental enquiries" items={vehicles} />
    </div>
  );
}
