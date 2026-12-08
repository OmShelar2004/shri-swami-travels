import type { TourInfo } from "./booking-service";
import { getSiteContent } from "@/i18n/server";

/**
 * Server-only. A tour as shown on the website right now (built-in or added in the admin editor),
 * in English, or null if there is no such tour or it is hidden. Used so that only visible tours
 * can be booked, and to name the tour in the booking system's records.
 */
export async function findSiteTour(slug: string): Promise<TourInfo | null> {
  const tour = (await getSiteContent("en")).packages.find((item) => item.slug === slug);
  if (!tour) return null;
  return { slug: tour.slug, title: tour.name.slice(0, 160), destination: tour.name.slice(0, 160), summary: tour.summary.slice(0, 500) };
}
