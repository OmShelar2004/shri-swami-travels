"use client";

import { useState, ViewTransition } from "react";
import Link from "next/link";
import Image from "next/image";
import { TiltCard } from "@/components/motion/tilt-card";
import { PageHero } from "@/components/page-hero";
import { SiteLayout } from "@/components/site-layout";
import { useContent, useLanguage, useMessages } from "@/context/language-context";
import { isOnlineBookingEnabled } from "@/features/bookings/online-booking";
import { packagesMessages } from "@/i18n/messages/packages";

const filters = [
  "All",
  "Hill Stations",
  "Beaches",
  "Pilgrimage",
  "South India",
  "Daily Tours",
  "International",
] as const;

type FilterType = (typeof filters)[number];

export default function PackagesPage() {
  const { t } = useLanguage();
  const m = useMessages(packagesMessages);
  const { toursPagePackages, categoryLabel } = useContent();
  const bookingOpen = isOnlineBookingEnabled();
  const [activeFilter, setActiveFilter] = useState<FilterType>("All");

  const filteredPackages =
    activeFilter === "All"
      ? toursPagePackages
      : toursPagePackages.filter((pkg) => pkg.category === activeFilter);

  return (
    <SiteLayout>
      <PageHero
        eyebrow={m.eyebrow}
        title={m.title}
        copy={m.copy}
      />

      <main className="bg-slate-50 py-12">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          {/* Interactive Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-2" aria-label={t.common.packageCategories}>
            {filters.map((filter) => {
              const isActive = activeFilter === filter;
              return (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setActiveFilter(filter)}
                  className={`rounded-full px-4 py-2 text-xs font-bold transition shadow-2xs ${
                    isActive
                      ? "bg-blue-950 text-white shadow-xs"
                      : "bg-white text-slate-700 hover:bg-slate-100 hover:text-blue-950 border border-slate-200"
                  }`}
                >
                  {filter === "All" ? t.common.all : categoryLabel(filter)}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
            <span>
              {t.common.showingPackages(filteredPackages.length, activeFilter === "All" ? undefined : categoryLabel(activeFilter))}
            </span>
            {activeFilter !== "All" && (
              <button
                type="button"
                onClick={() => setActiveFilter("All")}
                className="font-semibold text-blue-950 hover:underline"
              >
                {t.common.resetFilter}
              </button>
            )}
          </div>

          {/* Package Cards Grid */}
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredPackages.map((tour) => (
              <TiltCard key={tour.slug}>
              <article
                className="group flex h-full flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition duration-200 hover:-translate-y-1 hover:border-amber-400 hover:shadow-md"
              >
                {/* Poster (wide, shown whole) or photo. Badges sit below so they never cover the poster text. */}
                <Link href={`/packages/${tour.slug}`} className="block relative aspect-video overflow-hidden bg-blue-950">
                  {/* Same name as the poster on the tour page, so it grows into place on click. */}
                  <ViewTransition name={`tour-poster-${tour.slug}`} share="morph" default="none">
                    <div className="absolute inset-0">
                      <Image
                        src={tour.poster ?? tour.image}
                        alt={tour.poster ? m.posterAlt(tour.name) : tour.imageAlt}
                        fill
                        className="object-cover transition duration-500 group-hover:scale-105"
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      />
                    </div>
                  </ViewTransition>
                </Link>

                {/* Details */}
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-amber-700">
                      <span>{categoryLabel(tour.category)} · {tour.tag}</span>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-slate-600">
                        {tour.duration}
                      </span>
                    </div>

                    <h2 className="mt-2 text-lg font-bold text-blue-950 group-hover:text-amber-700 transition">
                      <Link href={`/packages/${tour.slug}`}>{tour.name}</Link>
                    </h2>

                    <p className="mt-2 text-xs leading-5 text-slate-600 line-clamp-2">
                      {tour.summary}
                    </p>

                    {tour.highlights && (
                      <ul className="mt-3 space-y-1 text-[11px] text-slate-500">
                        {tour.highlights.slice(0, 2).map((h) => (
                          <li key={h} className="flex items-center gap-1.5">
                            <span className="text-amber-500">•</span> {h}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* View, Enquire and Book actions (Book only while online booking is on) */}
                  <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <Link
                      href={`/packages/${tour.slug}`}
                      className="inline-flex min-h-10 items-center text-xs font-bold text-blue-950 hover:text-amber-700"
                    >
                      {t.common.viewDetails} →
                    </Link>
                    <div className="flex flex-wrap justify-end gap-2">
                      <Link
                        href={`/booking?tour=${tour.slug}`}
                        className={`inline-flex min-h-10 items-center rounded-lg px-3 text-xs font-bold text-blue-950 transition ${
                          bookingOpen ? "border border-slate-300 bg-white hover:bg-slate-50" : "bg-amber-400 shadow-2xs hover:bg-amber-300"
                        }`}
                      >
                        {t.common.enquire}
                      </Link>
                      {bookingOpen && (
                        <Link
                          href={`/book?package=${encodeURIComponent(tour.slug)}`}
                          className="inline-flex min-h-10 items-center rounded-lg bg-amber-400 px-3 text-xs font-bold text-blue-950 shadow-2xs transition hover:bg-amber-300"
                        >
                          {m.bookNow}
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              </article>
              </TiltCard>
            ))}
          </div>
        </div>
      </main>
    </SiteLayout>
  );
}
