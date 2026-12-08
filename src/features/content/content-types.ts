import type { TourPackage } from "@/config/content";
import type { Language } from "@/i18n/language";

/**
 * Website content edits made in the admin area. The built-in tours and page text in the code
 * are the defaults; these are layered on top. Safe to import anywhere (no server code).
 */

export const TOUR_CATEGORIES = ["Hill Stations", "Beaches", "Pilgrimage", "South India", "Daily Tours", "International"] as const satisfies readonly TourPackage["category"][];

/** The words of one tour in one language. */
export type TourText = {
  name: string;
  /** Short line above the name, e.g. "Hill getaway". */
  tag: string;
  summary: string;
  duration: string;
  imageAlt: string;
  /** Shorter name for the Destinations slider; the tour name when empty. */
  slideName: string;
  highlights: string[];
  inclusions: string[];
  itinerary: { day: string; title: string; desc: string }[];
};

/** One edited or added tour, as stored in public.site_tours. */
export type TourEdit = {
  slug: string;
  category: TourPackage["category"];
  imageUrl: string;
  posterUrl: string | null;
  listOnToursPage: boolean;
  /** Position on the Destinations slider (1 = first), or null when not shown there. */
  destinationOrder: number | null;
  sortOrder: number;
  isHidden: boolean;
  /** English is complete; Hindi and Marathi may leave fields empty to show the English. */
  content: { en: TourText } & Partial<Record<Exclude<Language, "en">, Partial<TourText>>>;
  updatedAt: string;
};

/** Replacement wording, by text key ("home.whyUs.title") and language. */
export type TextEdits = Record<string, Partial<Record<Language, string>>>;

export type SiteEdits = { tours: TourEdit[]; text: TextEdits };

export const EMPTY_EDITS: SiteEdits = { tours: [], text: {} };
