import {
  destinationSlideSlugs,
  hiddenFromToursPage,
  packages as builtInPackages,
  services,
  siteStats,
  vehicleDetails,
  type DestinationSlide,
  type TourPackage,
  type TravelService,
  type VehicleDetail,
} from "@/config/content";
import { EMPTY_EDITS, type SiteEdits, type TourEdit, type TourText } from "@/features/content/content-types";
import type { Language } from "../language";
import { hiContent } from "./hi";
import { mrContent } from "./mr";
import type { ContentText } from "./types";

const texts: Record<Exclude<Language, "en">, ContentText> = { hi: hiContent, mr: mrContent };

export type LocalizedContent = {
  packages: TourPackage[];
  toursPagePackages: TourPackage[];
  destinationSlides: DestinationSlide[];
  vehicleDetails: VehicleDetail[];
  services: TravelService[];
  siteStats: { value: number; label: string }[];
  /** Display name for a tour category (the English value stays the filter key). */
  categoryLabel: (category: TourPackage["category"]) => string;
  vehicleCategoryLabel: (category: VehicleDetail["category"]) => string;
  /** "Day 1" → "दिन 1" and so on. */
  dayLabel: (day: string) => string;
  /** Translated display name of a vehicle, from its English name. */
  vehicleName: (englishName: string) => string;
  /** Translated display name of a tour, from its English name. */
  packageName: (englishName: string) => string;
};

/** A built-in tour's words in one language (the starting point when an admin edits it). */
export function builtInTourText(pkg: TourPackage, language: Language): TourText {
  const t = language === "en" ? undefined : texts[language].packages[pkg.slug];
  const dayLabel = language === "en" ? (day: string) => day : texts[language].dayLabel;
  return {
    name: t?.name ?? pkg.name,
    tag: t?.tag ?? pkg.tag,
    summary: t?.summary ?? pkg.summary,
    duration: t?.duration ?? pkg.duration,
    imageAlt: t?.imageAlt ?? pkg.imageAlt,
    slideName: pkg.slug === "exotic-kashmir" ? (language === "en" ? "Kashmir" : texts[language].kashmirShort) : "",
    highlights: t?.highlights ?? pkg.highlights,
    inclusions: t?.inclusions ?? pkg.inclusions,
    itinerary: pkg.itinerary.map((day, index) => ({
      day: dayLabel(day.day),
      title: t?.itinerary[index]?.[0] ?? day.title,
      desc: t?.itinerary[index]?.[1] ?? day.desc,
    })),
  };
}

/** Where a built-in tour appears before any admin edit. */
export function builtInTourPlacement(slug: string) {
  const slideIndex = (destinationSlideSlugs as readonly string[]).indexOf(slug);
  return { listOnToursPage: !hiddenFromToursPage.has(slug), destinationOrder: slideIndex === -1 ? null : slideIndex + 1 };
}

/** An edited tour's words in one language; empty Hindi or Marathi fields show the English. */
export function editedTourText(edit: TourEdit, language: Language): TourText {
  const en = edit.content.en;
  const other = language === "en" ? undefined : edit.content[language];
  if (!other) return en;
  const pick = (value: string | undefined, fallback: string) => (value && value.trim() ? value : fallback);
  const list = (values: string[] | undefined, fallback: string[]) => {
    const filled = (values ?? []).filter((value) => value.trim());
    return filled.length > 0 ? filled : fallback;
  };
  return {
    name: pick(other.name, en.name),
    tag: pick(other.tag, en.tag),
    summary: pick(other.summary, en.summary),
    duration: pick(other.duration, en.duration),
    imageAlt: pick(other.imageAlt, en.imageAlt),
    slideName: pick(other.slideName, en.slideName),
    highlights: list(other.highlights, en.highlights),
    inclusions: list(other.inclusions, en.inclusions),
    itinerary: en.itinerary.map((day, index) => ({
      day: pick(other.itinerary?.[index]?.day, day.day),
      title: pick(other.itinerary?.[index]?.title, day.title),
      desc: pick(other.itinerary?.[index]?.desc, day.desc),
    })),
  };
}

type PlacedTour = {
  pkg: TourPackage;
  slideName: string;
  listOnToursPage: boolean;
  destinationOrder: number | null;
  englishName: string;
  /** Placed by an admin: wins a tie for a slider position, so the others move down one. */
  fromAdmin: boolean;
};

function placeTours(language: Language, edits: TourEdit[]): PlacedTour[] {
  const bySlug = new Map(edits.map((edit) => [edit.slug, edit]));
  const fromEdit = (edit: TourEdit): PlacedTour | null => {
    if (edit.isHidden) return null;
    const text = editedTourText(edit, language);
    return {
      pkg: {
        slug: edit.slug,
        category: edit.category,
        image: edit.imageUrl,
        poster: edit.posterUrl ?? undefined,
        name: text.name,
        tag: text.tag,
        summary: text.summary,
        duration: text.duration,
        imageAlt: text.imageAlt,
        highlights: text.highlights,
        inclusions: text.inclusions,
        itinerary: text.itinerary,
      },
      slideName: text.slideName || text.name,
      listOnToursPage: edit.listOnToursPage,
      destinationOrder: edit.destinationOrder,
      englishName: edit.content.en.name,
      fromAdmin: true,
    };
  };

  const builtIn = builtInPackages.map((pkg): PlacedTour | null => {
    const edit = bySlug.get(pkg.slug);
    if (edit) return fromEdit(edit);
    const { slideName, ...words } = builtInTourText(pkg, language);
    return {
      pkg: { ...pkg, ...words },
      slideName: slideName || words.name,
      englishName: pkg.name,
      fromAdmin: false,
      ...builtInTourPlacement(pkg.slug),
    };
  });
  const builtInSlugs = new Set(builtInPackages.map((pkg) => pkg.slug));
  const added = edits
    .filter((edit) => !builtInSlugs.has(edit.slug))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.slug.localeCompare(b.slug))
    .map(fromEdit);
  return [...builtIn, ...added].filter((tour): tour is PlacedTour => tour !== null);
}

function build(language: Language, edits: SiteEdits): LocalizedContent {
  const text = language === "en" ? null : texts[language];
  const tours = placeTours(language, edits.tours);
  const packages = tours.map((tour) => tour.pkg);
  const listed = packages.filter((_, index) => tours[index].listOnToursPage);
  const byEnglishPackageName = new Map(tours.map((tour) => [tour.englishName, tour.pkg.name]));
  return {
    packages,
    toursPagePackages: [...listed.filter((pkg) => pkg.poster), ...listed.filter((pkg) => !pkg.poster)],
    destinationSlides: tours
      .filter((tour) => tour.destinationOrder !== null)
      .sort((a, b) => (a.destinationOrder ?? 0) - (b.destinationOrder ?? 0) || Number(b.fromAdmin) - Number(a.fromAdmin))
      .map(({ pkg, slideName }) => ({ slug: pkg.slug, name: slideName, eyebrow: pkg.tag, summary: pkg.summary, image: pkg.image, imageAlt: pkg.imageAlt })),
    vehicleDetails: text ? vehicleDetails.map((vehicle) => ({ ...vehicle, ...(text.vehicles[vehicle.name] ?? {}) })) : vehicleDetails,
    services: text ? services.map((service) => ({ ...service, ...(text.services[service.icon] ?? {}) })) : services,
    siteStats: text ? siteStats.map((stat, index) => ({ ...stat, label: text.statLabels[index] ?? stat.label })) : siteStats,
    categoryLabel: (category) => text?.categories[category] ?? category,
    vehicleCategoryLabel: (category) => text?.vehicleCategories[category] ?? category,
    dayLabel: text ? text.dayLabel : (day) => day,
    vehicleName: (name) => text?.vehicles[name]?.name ?? name,
    packageName: (name) => byEnglishPackageName.get(name) ?? name,
  };
}

const cache = new WeakMap<SiteEdits, Partial<Record<Language, LocalizedContent>>>();

/**
 * Tours, vehicles and services with every visible text in the given language, including the
 * tours admins have edited or added. Without edits, the built-in content.
 */
export function getContent(language: Language, edits: SiteEdits = EMPTY_EDITS): LocalizedContent {
  let byLanguage = cache.get(edits);
  if (!byLanguage) cache.set(edits, (byLanguage = {}));
  return (byLanguage[language] ??= build(language, edits));
}
