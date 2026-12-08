import type { Metadata } from "next";
import Link from "next/link";
import { ContentSetupWarning } from "@/components/admin/content-setup-warning";
import { TextEditor, type TextRow } from "@/components/admin/text-editor";
import { requireAdminPage } from "@/features/admin/admin-session";
import { groupEntries, TEXT_GROUPS } from "@/features/content/text-registry";
import type { Language } from "@/i18n/language";

export const metadata: Metadata = { title: "Page text" };

export default async function PageTextAdminPage({ searchParams }: { searchParams: Promise<{ group?: string; q?: string }> }) {
  const session = await requireAdminPage("/admin/content/text");
  const { group: groupParam, q } = await searchParams;
  const query = (q ?? "").trim().slice(0, 100);
  const group = TEXT_GROUPS.find((item) => item.id === groupParam) ?? (query ? null : TEXT_GROUPS[0]);

  const { data, error } = await session.supabase.from("site_text").select("key, language, value");
  const saved = new Map<string, Partial<Record<Language, string>>>();
  for (const row of (data ?? []) as { key: string; language: Language; value: string }[]) {
    saved.set(row.key, { ...saved.get(row.key), [row.language]: row.value });
  }

  const source = group ? [group] : TEXT_GROUPS;
  const needle = query.toLowerCase();
  const rows: TextRow[] = source.flatMap((item) =>
    groupEntries(item.id).map((entry) => ({ ...entry, groupLabel: item.label, saved: saved.get(entry.key) ?? {} })),
  ).filter((row) =>
    !needle ||
    [...Object.values(row.original), ...Object.values(row.saved)].some((value) => value?.toLowerCase().includes(needle)),
  );
  const editedCount = (id: string) => [...saved.keys()].filter((key) => key.startsWith(`${id}.`)).length;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/content" className="text-sm font-semibold text-blue-950 underline">← Website content</Link>
        <h1 className="mt-2 text-2xl font-bold text-blue-950">Page text</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          Choose a page, or search for the words you want to change. Type the new wording and press Save. Tours are changed under{" "}
          <Link href="/admin/content/tours" className="font-semibold text-blue-950 underline">Tours &amp; destinations</Link>.
        </p>
      </div>
      {error && <ContentSetupWarning />}

      <form className="flex max-w-xl gap-2" action="/admin/content/text">
        <label htmlFor="q" className="sr-only">Search all page text</label>
        <input id="q" name="q" defaultValue={query} placeholder="Search the words, e.g. WhatsApp" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
        <button className="rounded-lg bg-blue-950 px-4 py-2 text-sm font-bold text-white">Search</button>
      </form>

      <div className="grid gap-6 lg:grid-cols-[16rem_1fr]">
        <nav aria-label="Pages" className="-mx-1 flex gap-1 self-start overflow-x-auto px-1 pb-1 lg:mx-0 lg:block lg:space-y-1 lg:rounded-2xl lg:border lg:border-slate-200 lg:bg-white lg:p-2 lg:shadow-xs">
          {TEXT_GROUPS.map((item) => {
            const count = editedCount(item.id);
            const current = group?.id === item.id;
            return (
              <Link key={item.id} href={`/admin/content/text?group=${item.id}`} aria-current={current ? "page" : undefined}
                className={`block shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-sm lg:whitespace-normal ${current ? "bg-blue-950 font-semibold text-white" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 lg:border-0"}`}>
                {item.label}
                {count > 0 && <span className={`ml-1 text-xs ${current ? "text-amber-300" : "text-green-700"}`}>({count} changed)</span>}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            {group ? group.description : `Search results for “${query}”`} · {rows.length} {rows.length === 1 ? "item" : "items"}
          </p>
          <TextEditor key={`${group?.id ?? "search"}:${query}`} rows={rows} showGroup={!group} />
        </div>
      </div>
    </div>
  );
}
