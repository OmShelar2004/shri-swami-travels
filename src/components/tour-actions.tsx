import Link from "next/link";

type Labels = { readyTitle: string; readyText: string; bookNow: string; enquireNow: string };

/**
 * Shown right after a tour's details: "Book now" (online booking and payment, with this tour
 * chosen) and "Enquire now" (the separate enquiry page, with this tour filled in).
 * Book now is left out while online booking is switched off.
 */
export function TourActions({ bookHref, enquireHref, labels }: { bookHref: string | null; enquireHref: string; labels: Labels }) {
  return (
    <div className="rounded-2xl border-2 border-amber-400 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-bold text-blue-950">{labels.readyTitle}</h2>
      <p className="mt-1 text-sm text-slate-600">{labels.readyText}</p>
      <div className={`mt-5 grid gap-3 ${bookHref ? "grid-cols-2" : ""}`}>
        {bookHref && (
          <Link href={bookHref} className="rounded-xl bg-amber-400 px-4 py-3 text-center text-sm font-bold text-blue-950 shadow-sm transition hover:bg-amber-300">
            {labels.bookNow}
          </Link>
        )}
        <Link href={enquireHref} className="rounded-xl bg-blue-950 px-4 py-3 text-center text-sm font-bold text-white shadow-sm transition hover:bg-blue-900">
          {labels.enquireNow}
        </Link>
      </div>
    </div>
  );
}
