import { describe, expect, it } from "vitest";
import { packages, services, vehicleDetails } from "@/config/content";
import { getContent } from "@/i18n/content";
import { hiContent } from "@/i18n/content/hi";
import { mrContent } from "@/i18n/content/mr";

const devanagari = /[ऀ-ॿ]/;

describe.each([
  ["hi", hiContent],
  ["mr", mrContent],
] as const)("%s content", (language, text) => {
  it("translates every tour, with matching list lengths", () => {
    for (const pkg of packages) {
      const t = text.packages[pkg.slug];
      expect(t, pkg.slug).toBeDefined();
      expect(t.itinerary, pkg.slug).toHaveLength(pkg.itinerary.length);
      expect(t.highlights, pkg.slug).toHaveLength(pkg.highlights.length);
      expect(t.inclusions, pkg.slug).toHaveLength(pkg.inclusions.length);
    }
  });

  it("translates every vehicle and service", () => {
    for (const vehicle of vehicleDetails) expect(text.vehicles[vehicle.name], vehicle.name).toBeDefined();
    for (const service of services) expect(text.services[service.icon], service.icon).toBeDefined();
  });

  it("leaves no English day labels or summaries behind", () => {
    const content = getContent(language);
    for (const pkg of content.packages) {
      expect(pkg.summary).toMatch(devanagari);
      for (const day of pkg.itinerary) expect(day.day).toMatch(devanagari);
    }
    for (const vehicle of content.vehicleDetails) expect(vehicle.description).toMatch(devanagari);
    for (const stat of content.siteStats) expect(stat.label).toMatch(devanagari);
  });

  it("keeps slugs, images and categories unchanged so links and filters still work", () => {
    const content = getContent(language);
    expect(content.packages.map((pkg) => [pkg.slug, pkg.image, pkg.category])).toEqual(packages.map((pkg) => [pkg.slug, pkg.image, pkg.category]));
  });
});
