"use server";

import { updateTag } from "next/cache";
import { packages as builtInPackages } from "@/config/content";
import { requireAdminAction, type AdminSession } from "@/features/admin/admin-session";
import { bookingPriceSchema, describeTourIssue, isAllowedImageUrl, textEditSchema, tourEditSchema } from "@/features/content/content-schema";
import { SITE_CONTENT_TAG } from "@/features/content/site-edits";
import { findTextEntry } from "@/features/content/text-registry";
import { LANGUAGES } from "@/i18n/language";

/**
 * Admin website-content mutations. Each action re-checks the admin session on the server,
 * validates every field, then writes with the admin's own JWT so Row Level Security checks
 * the admin again. Saving refreshes the cached site content at once.
 */

export type ContentActionState = { status: "idle" | "saved" | "error"; message?: string; errors?: string[] };

const forbidden: ContentActionState = { status: "error", message: "Your admin session has ended. Please sign in again." };

async function adminOrNull(): Promise<AdminSession | null> {
  try {
    return await requireAdminAction("STAFF");
  } catch {
    return null;
  }
}

function readJson(formData: FormData): unknown {
  const raw = formData.get("payload");
  if (typeof raw !== "string" || raw.length > 200_000) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

const builtInSlugs = new Set(builtInPackages.map((pkg) => pkg.slug));

export async function saveTourAction(_previous: ContentActionState, formData: FormData): Promise<ContentActionState> {
  const session = await adminOrNull();
  if (!session) return forbidden;

  const payload = readJson(formData) as { isNew?: unknown; tour?: unknown } | null;
  const parsed = tourEditSchema.safeParse(payload?.tour);
  if (!parsed.success) {
    return {
      status: "error",
      message: "Some details need fixing before the tour can be saved:",
      errors: [...new Set(parsed.error.issues.slice(0, 8).map(describeTourIssue))],
    };
  }
  const tour = parsed.data;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!isAllowedImageUrl(tour.imageUrl, supabaseUrl)) return { status: "error", message: "Please upload the main photo again." };
  if (tour.posterUrl && !isAllowedImageUrl(tour.posterUrl, supabaseUrl)) return { status: "error", message: "Please upload the poster again." };

  if (payload?.isNew === true) {
    if (builtInSlugs.has(tour.slug)) return { status: "error", message: "A tour with this web address already exists. Choose another." };
    const existing = await session.supabase.from("site_tours").select("slug").eq("slug", tour.slug).maybeSingle();
    if (existing.error) return { status: "error", message: "The tour could not be saved. Please try again." };
    if (existing.data) return { status: "error", message: "A tour with this web address already exists. Choose another." };
  }

  const { error } = await session.supabase.from("site_tours").upsert({
    slug: tour.slug,
    category: tour.category,
    image_url: tour.imageUrl,
    poster_url: tour.posterUrl || null,
    list_on_tours_page: tour.listOnToursPage,
    destination_order: tour.destinationOrder,
    sort_order: tour.sortOrder,
    is_hidden: tour.isHidden,
    content: tour.content,
    updated_by: session.userId,
  });
  if (error) return { status: "error", message: "The tour could not be saved. Please try again." };

  updateTag(SITE_CONTENT_TAG);
  return { status: "saved", message: "Saved. The website now shows this tour." };
}

/** Built-in tour: back to its original content. Added tour: removed from the website. */
export async function resetTourAction(_previous: ContentActionState, formData: FormData): Promise<ContentActionState> {
  const session = await adminOrNull();
  if (!session) return forbidden;
  const slug = formData.get("slug");
  if (typeof slug !== "string" || !/^[a-z0-9-]{2,80}$/.test(slug)) return { status: "error", message: "This tour could not be identified." };

  const { error } = await session.supabase.from("site_tours").delete().eq("slug", slug);
  if (error) return { status: "error", message: "The change could not be made. Please try again." };

  updateTag(SITE_CONTENT_TAG);
  return { status: "saved", message: builtInSlugs.has(slug) ? "Back to the original tour." : "The tour was deleted." };
}

export async function saveTextAction(_previous: ContentActionState, formData: FormData): Promise<ContentActionState> {
  const session = await adminOrNull();
  if (!session) return forbidden;

  const parsed = textEditSchema.safeParse(readJson(formData));
  if (!parsed.success) return { status: "error", message: "This text could not be saved. Please reload the page." };
  const { key, values } = parsed.data;
  const entry = findTextEntry(key);
  if (!entry) return { status: "error", message: "This text can no longer be edited. Please reload the page." };

  for (const language of LANGUAGES) {
    const value = values[language].trim();
    // Empty, or the same as the original wording, means "use the original".
    const result = value === "" || value === entry.original[language].trim()
      ? await session.supabase.from("site_text").delete().eq("key", key).eq("language", language)
      : await session.supabase.from("site_text").upsert({ key, language, value, updated_by: session.userId });
    if (result.error) return { status: "error", message: "The text could not be saved. Please try again." };
  }

  updateTag(SITE_CONTENT_TAG);
  return { status: "saved", message: "Saved." };
}

/** The price customers pay when they book this tour online on a date they choose. */
export async function saveBookingPriceAction(_previous: ContentActionState, formData: FormData): Promise<ContentActionState> {
  const session = await adminOrNull();
  if (!session) return forbidden;

  const parsed = bookingPriceSchema.safeParse(readJson(formData));
  if (!parsed.success) return { status: "error", message: "Please enter whole rupees (no paise), notice from 0 to 60 days and 1 to 40 travellers." };
  const price = parsed.data;

  // Only tours that exist on the website: built-in, or added in the editor.
  if (!builtInSlugs.has(price.slug)) {
    const { data, error } = await session.supabase.from("site_tours").select("slug").eq("slug", price.slug).maybeSingle();
    if (error || !data) return { status: "error", message: "Save the tour first, then set its online price." };
  }

  const { error } = await session.supabase.from("tour_booking_settings").upsert({
    slug: price.slug,
    is_enabled: price.isEnabled,
    adult_price_paise: price.adultPriceRupees * 100,
    child_price_paise: price.childPriceRupees === null ? null : price.childPriceRupees * 100,
    min_notice_days: price.minNoticeDays,
    max_travellers: price.maxTravellers,
    updated_by: session.userId,
  });
  if (error) return { status: "error", message: "The price could not be saved. Please try again." };
  return { status: "saved", message: price.isEnabled ? "Saved. Customers can now book this tour online." : "Saved. Online booking for this tour is switched off." };
}
