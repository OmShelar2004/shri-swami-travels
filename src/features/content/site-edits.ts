import { createClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { EMPTY_EDITS, type SiteEdits, type TextEdits, type TourEdit } from "./content-types";

/** Cache tag for everything admins can edit; saving in the admin area refreshes it. */
export const SITE_CONTENT_TAG = "site-content";

type TourRow = {
  slug: string;
  category: TourEdit["category"];
  image_url: string;
  poster_url: string | null;
  list_on_tours_page: boolean;
  destination_order: number | null;
  sort_order: number;
  is_hidden: boolean;
  content: TourEdit["content"];
  updated_at: string;
};
type TextRow = { key: string; language: "en" | "hi" | "mr"; value: string };

export function tourFromRow(row: TourRow): TourEdit {
  return {
    slug: row.slug,
    category: row.category,
    imageUrl: row.image_url,
    posterUrl: row.poster_url,
    listOnToursPage: row.list_on_tours_page,
    destinationOrder: row.destination_order,
    sortOrder: row.sort_order,
    isHidden: row.is_hidden,
    content: row.content,
    updatedAt: row.updated_at,
  };
}

async function loadSiteEdits(): Promise<SiteEdits> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  // Without a database (for example the public preview link) the site uses its built-in content.
  if (!url || !anonKey) return EMPTY_EDITS;
  // Public read with the anon key and no visitor cookies, so the result can be shared and cached.
  const supabase = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const [tours, text] = await Promise.all([
    supabase.from("site_tours").select("slug, category, image_url, poster_url, list_on_tours_page, destination_order, sort_order, is_hidden, content, updated_at"),
    supabase.from("site_text").select("key, language, value"),
  ]);
  // A failed read must not be cached as "no edits": throwing keeps the last good copy.
  if (tours.error || text.error) throw new Error("Could not load site content edits");
  const textEdits: TextEdits = {};
  for (const row of (text.data ?? []) as TextRow[]) (textEdits[row.key] ??= {})[row.language] = row.value;
  return { tours: ((tours.data ?? []) as TourRow[]).map(tourFromRow), text: textEdits };
}

const cachedSiteEdits = unstable_cache(loadSiteEdits, ["site-content-edits"], { tags: [SITE_CONTENT_TAG], revalidate: 600 });

/**
 * Server-only. Admin edits to tours and page text, cached and shared by all visitors. Saving in
 * the admin area refreshes the cache at once; otherwise it is re-read every 10 minutes. If the
 * database cannot be reached, the website shows its built-in content rather than an error.
 */
export const getSiteEdits = cache(async (): Promise<SiteEdits> => {
  try {
    return await cachedSiteEdits();
  } catch {
    return EMPTY_EDITS;
  }
});
