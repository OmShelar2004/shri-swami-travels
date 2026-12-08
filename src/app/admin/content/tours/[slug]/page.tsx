import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TourEditor } from "@/components/admin/tour-editor";
import { requireAdminPage } from "@/features/admin/admin-session";
import { listTourEdits, loadBookingPrice, tourForEditor } from "@/features/content/content-admin";
import { BookingPriceEditor } from "@/components/admin/booking-price-editor";
import { ContentSetupWarning } from "@/components/admin/content-setup-warning";

export const metadata: Metadata = { title: "Edit tour" };

export default async function EditTourPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const isNew = slug === "new";
  const session = await requireAdminPage(`/admin/content/tours/${slug}`);
  const edits = await listTourEdits(session.supabase);
  const editor = tourForEditor(isNew ? null : slug, edits ?? []);
  if (!editor) notFound();
  const price = isNew ? null : await loadBookingPrice(session.supabase, slug);

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap justify-between gap-2 text-sm font-semibold text-blue-950">
          <Link href="/admin/content/tours" className="underline">← All tours</Link>
          {!isNew && <Link href={`/packages/${slug}`} target="_blank" className="underline">View on website ↗</Link>}
        </div>
        <h1 className="mt-2 text-2xl font-bold text-blue-950">{isNew ? "Add a new tour" : editor.tour.content.en.name}</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          {isNew
            ? "Go through the 4 steps and press Save. Only English is needed; Hindi and Marathi are optional."
            : editor.isBuiltIn && !editor.isEdited
              ? "Change anything below and press Save. You can always undo your changes and go back to the original."
              : "Change anything below and press Save."}
        </p>
      </div>
      {!edits && <ContentSetupWarning />}
      {isNew ? (
        <p className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
          After you save the new tour, you can set its online booking price on this page.
        </p>
      ) : (
        <BookingPriceEditor slug={slug} initial={price === "missing" ? null : price} tableMissing={price === "missing"} />
      )}
      <TourEditor key={slug} initial={editor.tour} isNew={isNew} isBuiltIn={editor.isBuiltIn} isEdited={editor.isEdited} canSave={edits !== null} />
    </div>
  );
}
