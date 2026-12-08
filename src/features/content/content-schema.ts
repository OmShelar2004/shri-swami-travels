import { z } from "zod";
import { TOUR_CATEGORIES } from "./content-types";

// ---------------------------------------------------------------------------------------------
// Validation for the admin forms. Limits keep pages readable and stop accidental huge pastes.

const line = (max: number) => z.string().trim().max(max);
const required = (max: number) => z.string().trim().min(1).max(max);

const itineraryDay = z.object({ day: line(40), title: line(160), desc: line(2000) });

export const tourTextSchema = z.object({
  name: required(120),
  tag: required(80),
  summary: required(600),
  duration: required(120),
  imageAlt: required(300),
  slideName: line(60),
  highlights: z.array(required(200)).max(20),
  inclusions: z.array(required(200)).max(30),
  itinerary: z.array(itineraryDay.extend({ title: required(160), desc: required(2000) })).max(30),
});

/** Hindi and Marathi: every field optional; empty means "show the English". */
export const optionalTourTextSchema = z.object({
  name: line(120),
  tag: line(80),
  summary: line(600),
  duration: line(120),
  imageAlt: line(300),
  slideName: line(60),
  highlights: z.array(line(200)).max(20),
  inclusions: z.array(line(200)).max(30),
  itinerary: z.array(itineraryDay).max(30),
});

/** Photos must come from this site's own images or the site-media storage bucket. */
export function isAllowedImageUrl(url: string, supabaseUrl: string | undefined) {
  if (/^\/images\/[a-z0-9/_.-]+\.(png|jpe?g|webp)$/i.test(url) && !url.includes("..")) return true;
  if (!supabaseUrl) return false;
  const prefix = `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/site-media/`;
  return url.startsWith(prefix) && /^[a-z0-9/_.-]+$/i.test(url.slice(prefix.length)) && !url.includes("..");
}

export const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single dashes, e.g. lonavala-khandala");

export const tourEditSchema = z.object({
  slug: slugSchema,
  category: z.enum(TOUR_CATEGORIES),
  imageUrl: z.string().trim().min(1).max(1000),
  posterUrl: z.string().trim().max(1000).nullable(),
  listOnToursPage: z.boolean(),
  destinationOrder: z.number().int().min(1).max(99).nullable(),
  sortOrder: z.number().int().min(-1000).max(1000),
  isHidden: z.boolean(),
  content: z.object({ en: tourTextSchema, hi: optionalTourTextSchema, mr: optionalTourTextSchema }),
});

export type TourEditInput = z.infer<typeof tourEditSchema>;

export const textEditSchema = z.object({
  key: z.string().max(200).regex(/^[a-zA-Z][a-zA-Z0-9]*(\.[a-zA-Z0-9]+)+$/),
  /** Empty for a language means "go back to the original wording". */
  values: z.object({ en: z.string().max(4000), hi: z.string().max(4000), mr: z.string().max(4000) }),
});

// ---------------------------------------------------------------------------------------------
// Plain-language save errors for the tour form.

const FIELD_NAMES: Record<string, string> = {
  slug: "Web address (under More options)",
  category: "Type of tour",
  imageUrl: "Main photo",
  posterUrl: "Poster",
  name: "Tour name",
  tag: "Small label above the name",
  summary: "Short description",
  duration: "How long",
  imageAlt: "Photo description",
  slideName: "Shorter name for the slider",
  highlights: "Highlights",
  inclusions: "What's included",
};
const LANGUAGE_NAMES: Record<string, string> = { en: "English", hi: "Hindi", mr: "Marathi" };

/** "content.en.itinerary.0.title: too small" → "English, Day 1 title: this cannot be empty or is too long." */
export function describeTourIssue(issue: { path: PropertyKey[]; code: string; message: string }) {
  const path = issue.path.map(String);
  const parts: string[] = [];
  if (path[0] === "content" && path[1]) parts.push(LANGUAGE_NAMES[path[1]] ?? path[1]);
  const field = path[0] === "content" ? path.slice(2) : path;
  if (field[0] === "itinerary") {
    const day = Number(field[1]) + 1;
    parts.push(`Day ${Number.isFinite(day) ? day : ""} ${field[2] === "desc" ? "“What happens”" : field[2] ?? ""}`.trim());
  } else if (field[0]) {
    parts.push(FIELD_NAMES[field[0]] ?? field[0]);
  }
  const problem =
    field[0] === "slug" && (issue.code === "invalid_format" || issue.code === "invalid_string") ? "use only lowercase English letters, numbers and dashes"
    : issue.code === "too_small" ? "please fill this in"
    : issue.code === "too_big" ? "this is too long"
    : "please check this";
  return `${parts.join(", ") || "Tour"}: ${problem}.`;
}

// ---------------------------------------------------------------------------------------------
// Online booking price for a tour (whole rupees in the form, paise in the database).

const rupees = (max: number) => z.number().int().min(1).max(max);

export const bookingPriceSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).min(2).max(80),
  isEnabled: z.boolean(),
  adultPriceRupees: rupees(1_000_000),
  /** Empty means children cannot be booked online for this tour. */
  childPriceRupees: z.number().int().min(0).max(1_000_000).nullable(),
  minNoticeDays: z.number().int().min(0).max(60),
  maxTravellers: z.number().int().min(1).max(40),
});
export type BookingPriceInput = z.infer<typeof bookingPriceSchema>;
