import type { Metadata } from "next";
import Link from "next/link";
import { ContentSetupWarning } from "@/components/admin/content-setup-warning";
import { requireAdminPage } from "@/features/admin/admin-session";
import { formatIstDateTime } from "@/features/bookings/format";
import { readableTextPath } from "@/features/content/text-labels";
import { textGroup } from "@/features/content/text-registry";

export const metadata: Metadata = { title: "Website content" };

type Change = { id: number; table_name: string; record_key: string; action: string; changed_at: string };

function describeChange(change: Change) {
  const verb = change.action === "INSERT" ? "changed" : change.action === "UPDATE" ? "changed again" : "put back to the original";
  if (change.table_name === "site_tours") {
    const tourVerb = change.action === "INSERT" ? "saved" : change.action === "UPDATE" ? "changed" : "reset or deleted";
    return { what: `Tour: ${change.record_key.replace(/-/g, " ")}`, verb: tourVerb };
  }
  const [key, language] = change.record_key.split(":");
  const [groupId, ...rest] = key.split(".");
  const where = `${textGroup(groupId)?.label ?? "Page text"} › ${readableTextPath(rest.join("."))}`;
  const languageName = { en: "English", hi: "Hindi", mr: "Marathi" }[language ?? ""];
  return { what: languageName ? `${where} (${languageName})` : where, verb };
}

export default async function ContentHomePage() {
  const session = await requireAdminPage("/admin/content");
  const { data, error } = await session.supabase
    .from("site_content_changes")
    .select("id, table_name, record_key, action, changed_at")
    .order("changed_at", { ascending: false })
    .limit(15);
  const changes = (data ?? []) as Change[];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-blue-950">Website content</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          Change what visitors see on the website. What would you like to do?
        </p>
      </div>
      {error && <ContentSetupWarning />}

      <div className="grid gap-5 md:grid-cols-2">
        <Link href="/admin/content/tours" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:border-blue-950">
          <h2 className="text-lg font-bold text-blue-950">Add or change a tour →</h2>
          <p className="mt-2 text-sm text-slate-600">Tours and destinations: photos, prices, day-by-day plans, and where each one shows. You can also hide a tour.</p>
        </Link>
        <Link href="/admin/content/text" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:border-blue-950">
          <h2 className="text-lg font-bold text-blue-950">Change words on a page →</h2>
          <p className="mt-2 text-sm text-slate-600">Any heading, sentence or button on the website, in English, Hindi and Marathi. You can always go back to the original.</p>
        </Link>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <h2 className="border-b border-slate-100 px-5 py-3 font-bold text-slate-900">Recent changes</h2>
        {changes.length === 0 ? (
          <p className="px-5 py-4 text-sm text-slate-600">No changes yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {changes.map((change) => (
              <li key={change.id} className="flex flex-wrap justify-between gap-2 px-5 py-2.5">
                <span>
                  <span className="font-semibold text-slate-900">{describeChange(change).what}</span>{" "}
                  <span className="text-slate-500">{describeChange(change).verb}</span>
                </span>
                <span className="text-slate-500">{formatIstDateTime(change.changed_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
