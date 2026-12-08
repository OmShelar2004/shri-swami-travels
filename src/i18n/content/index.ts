import {
  destinationSlides,
  packages,
  services,
  siteStats,
  toursPagePackages,
  vehicleDetails,
  type DestinationSlide,
  type TourPackage,
  type TravelService,
  type VehicleDetail,
} from "@/config/content";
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

function translatePackage(pkg: TourPackage, text: ContentText): TourPackage {
  const t = text.packages[pkg.slug];
  if (!t) return pkg;
  return {
    ...pkg,
    name: t.name,
    tag: t.tag,
    summary: t.summary,
    duration: t.duration,
    imageAlt: t.imageAlt,
    highlights: t.highlights,
    inclusions: t.inclusions,
    itinerary: pkg.itinerary.map((day, index) => ({
      day: text.dayLabel(day.day),
      title: t.itinerary[index]?.[0] ?? day.title,
      desc: t.itinerary[index]?.[1] ?? day.desc,
    })),
  };
}

function translateVehicle(vehicle: VehicleDetail, text: ContentText): VehicleDetail {
  const t = text.vehicles[vehicle.name];
  return t ? { ...vehicle, ...t } : vehicle;
}

const english: LocalizedContent = {
  packages,
  toursPagePackages,
  destinationSlides,
  vehicleDetails,
  services,
  siteStats,
  categoryLabel: (category) => category,
  vehicleCategoryLabel: (category) => category,
  dayLabel: (day) => day,
  vehicleName: (name) => name,
  packageName: (name) => name,
};

function build(text: ContentText): LocalizedContent {
  const byEnglishPackageName = new Map(packages.map((pkg) => [pkg.name, text.packages[pkg.slug]?.name ?? pkg.name]));
  return {
    packages: packages.map((pkg) => translatePackage(pkg, text)),
    toursPagePackages: toursPagePackages.map((pkg) => translatePackage(pkg, text)),
    destinationSlides: destinationSlides.map((slide) => {
      const t = text.packages[slide.slug];
      if (!t) return slide;
      return { ...slide, name: slide.slug === "exotic-kashmir" ? text.kashmirShort : t.name, eyebrow: t.tag, summary: t.summary, imageAlt: t.imageAlt };
    }),
    vehicleDetails: vehicleDetails.map((vehicle) => translateVehicle(vehicle, text)),
    services: services.map((service) => ({ ...service, ...(text.services[service.icon] ?? {}) })),
    siteStats: siteStats.map((stat, index) => ({ ...stat, label: text.statLabels[index] ?? stat.label })),
    categoryLabel: (category) => text.categories[category] ?? category,
    vehicleCategoryLabel: (category) => text.vehicleCategories[category] ?? category,
    dayLabel: text.dayLabel,
    vehicleName: (name) => text.vehicles[name]?.name ?? name,
    packageName: (name) => byEnglishPackageName.get(name) ?? name,
  };
}

const cache: Partial<Record<Language, LocalizedContent>> = { en: english };

/** Tours, vehicles and services with every visible text in the given language. */
export function getContent(language: Language): LocalizedContent {
  return (cache[language] ??= build(texts[language as Exclude<Language, "en">]));
}
