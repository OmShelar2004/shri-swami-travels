import type { SupabaseClient } from "@supabase/supabase-js";
import { packages as builtInPackages } from "@/config/content";
import { builtInTourPlacement, builtInTourText } from "@/i18n/content";
import type { TourEditInput } from "./content-schema";
import type { TourEdit } from "./content-types";
import { tourFromRow } from "./site-edits";

/** Server-only (admin). Reads with the admin's own session, so it always sees the latest saves. */
export async function listTourEdits(supabase: SupabaseClient): Promise<TourEdit[] | null> {
  const { data, error } = await supabase
    .from("site_tours")
    .select("slug, category, image_url, poster_url, list_on_tours_page, destination_order, sort_order, is_hidden, content, updated_at");
  if (error) return null;
  return (data ?? []).map(tourFromRow);
}

export type AdminTourRow = {
  slug: string;
  name: string;
  category: string;
  image: string;
  source: "built-in" | "edited" | "added";
  hidden: boolean;
  listOnToursPage: boolean;
  destinationOrder: number | null;
  updatedAt: string | null;
};

export function adminTourRows(edits: TourEdit[]): AdminTourRow[] {
  const bySlug = new Map(edits.map((edit) => [edit.slug, edit]));
  const builtIn = builtInPackages.map((pkg): AdminTourRow => {
    const edit = bySlug.get(pkg.slug);
    if (edit) return fromEdit(edit, "edited");
    return { slug: pkg.slug, name: pkg.name, category: pkg.category, image: pkg.image, source: "built-in", hidden: false, updatedAt: null, ...builtInTourPlacement(pkg.slug) };
  });
  const builtInSlugs = new Set(builtInPackages.map((pkg) => pkg.slug));
  const added = edits
    .filter((edit) => !builtInSlugs.has(edit.slug))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.slug.localeCompare(b.slug))
    .map((edit) => fromEdit(edit, "added"));
  return [...builtIn, ...added];
}

function fromEdit(edit: TourEdit, source: "edited" | "added"): AdminTourRow {
  return {
    slug: edit.slug,
    name: edit.content.en.name,
    category: edit.category,
    image: edit.imageUrl,
    source,
    hidden: edit.isHidden,
    listOnToursPage: edit.listOnToursPage,
    destinationOrder: edit.destinationOrder,
    updatedAt: edit.updatedAt,
  };
}

const emptyText = { name: "", tag: "", summary: "", duration: "", imageAlt: "", slideName: "", highlights: [], inclusions: [], itinerary: [] };

/** What the tour form starts with: the saved edit, the built-in tour, or a blank new tour. */
export function tourForEditor(slug: string | null, edits: TourEdit[]): { tour: TourEditInput; isBuiltIn: boolean; isEdited: boolean } | null {
  if (slug === null) {
    return {
      isBuiltIn: false,
      isEdited: false,
      tour: {
        slug: "",
        category: "Hill Stations",
        imageUrl: "",
        posterUrl: null,
        listOnToursPage: true,
        destinationOrder: null,
        sortOrder: 0,
        isHidden: false,
        content: { en: { ...emptyText, itinerary: [{ day: "Day 1", title: "", desc: "" }] }, hi: emptyText, mr: emptyText },
      },
    };
  }
  const builtIn = builtInPackages.find((pkg) => pkg.slug === slug);
  const edit = edits.find((item) => item.slug === slug);
  if (edit) {
    return {
      isBuiltIn: Boolean(builtIn),
      isEdited: true,
      tour: {
        slug: edit.slug,
        category: edit.category,
        imageUrl: edit.imageUrl,
        posterUrl: edit.posterUrl,
        listOnToursPage: edit.listOnToursPage,
        destinationOrder: edit.destinationOrder,
        sortOrder: edit.sortOrder,
        isHidden: edit.isHidden,
        content: { en: edit.content.en, hi: { ...emptyText, ...edit.content.hi }, mr: { ...emptyText, ...edit.content.mr } },
      },
    };
  }
  if (!builtIn) return null;
  return {
    isBuiltIn: true,
    isEdited: false,
    tour: {
      slug: builtIn.slug,
      category: builtIn.category,
      imageUrl: builtIn.image,
      posterUrl: builtIn.poster ?? null,
      sortOrder: 0,
      isHidden: false,
      ...builtInTourPlacement(builtIn.slug),
      content: { en: builtInTourText(builtIn, "en"), hi: builtInTourText(builtIn, "hi"), mr: builtInTourText(builtIn, "mr") },
    },
  };
}

export type BookingPrice = {
  isEnabled: boolean;
  adultPriceRupees: number;
  childPriceRupees: number | null;
  minNoticeDays: number;
  maxTravellers: number;
};

/** The tour's online price, null if none is set yet, or "missing" if the table is not set up. */
export async function loadBookingPrice(supabase: SupabaseClient, slug: string): Promise<BookingPrice | null | "missing"> {
  const { data, error } = await supabase.from("tour_booking_settings")
    .select("is_enabled, adult_price_paise, child_price_paise, min_notice_days, max_travellers")
    .eq("slug", slug).maybeSingle();
  if (error) return "missing";
  if (!data) return null;
  return {
    isEnabled: data.is_enabled,
    adultPriceRupees: Math.round(Number(data.adult_price_paise) / 100),
    childPriceRupees: data.child_price_paise === null ? null : Math.round(Number(data.child_price_paise) / 100),
    minNoticeDays: data.min_notice_days,
    maxTravellers: data.max_travellers,
  };
}
