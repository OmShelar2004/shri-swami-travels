import type { TourPackage, VehicleDetail } from "@/config/content";

/** Translated text for one tour. Itinerary days are [title, description] in the same order as the English. */
export type PackageText = {
  name: string;
  tag: string;
  summary: string;
  duration: string;
  imageAlt: string;
  highlights: string[];
  itinerary: [title: string, desc: string][];
  inclusions: string[];
};

export type VehicleText = {
  name: string;
  capacity: string;
  idealFor: string;
  description: string;
  imageAlt: string;
};

/** Everything in src/config/content.ts that a visitor reads, in one other language. */
export type ContentText = {
  /** "Day 1", "Morning" and the like. */
  dayLabel: (day: string) => string;
  categories: Record<TourPackage["category"], string>;
  vehicleCategories: Record<VehicleDetail["category"], string>;
  /** Keyed by the service icon name (each is unique). */
  services: Record<string, { title: string; description: string }>;
  /** Keyed by tour slug. */
  packages: Record<string, PackageText>;
  /** Keyed by the English vehicle name. */
  vehicles: Record<string, VehicleText>;
  /** Short name for Kashmir on the destinations slider. */
  kashmirShort: string;
  statLabels: [tours: string, destinations: string, vehicles: string, largestCoach: string];
};
