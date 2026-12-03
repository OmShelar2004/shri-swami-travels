import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { createRoad } from "@/components/journey/scene/road";
import { createTerrain } from "@/components/journey/scene/terrain";
import { packages, services, siteStats, vehicleDetails } from "@/config/content";
import { activeStopIndex, fleetLines, joinNumbers, journeyStops, sectionProgress } from "@/features/journey/journey-stops";

describe("journey stops", () => {
  it("has nine stops in road order, ending at the enquiry stop", () => {
    expect(journeyStops).toHaveLength(9);
    const progress = journeyStops.map((stop) => stop.progress);
    expect([...progress].sort((a, b) => a - b)).toEqual(progress);
    expect(progress.every((value) => value > 0 && value <= 1)).toBe(true);
    expect(journeyStops.at(-1)).toMatchObject({ id: "plan", href: "/contact", linkLabel: "Enquire now" });
  });

  it("keeps hoardings short", () => {
    for (const stop of journeyStops) expect(stop.lines.length).toBeLessThanOrEqual(5);
  });

  it("only names tours that exist as package pages", () => {
    const names = new Set(packages.map((tour) => (tour.name === "Exotic Kashmir" ? "Kashmir" : tour.name)));
    const tours = journeyStops.find((stop) => stop.id === "tours")!;
    for (const line of tours.lines) expect(names.has(line)).toBe(true);
  });

  it("builds the fleet hoarding from the fleet list", () => {
    expect(joinNumbers([17, 20, 26])).toBe("17, 20 and 26");
    expect(fleetLines()).toEqual(["Innova Crysta", "17, 20 and 26-seater Tempo Travellers", "35, 45 and 49-seater buses"]);
    expect(vehicleDetails).toHaveLength(7);
  });

  it("puts the home page figures and services on their own hoardings", () => {
    const glance = journeyStops.find((stop) => stop.id === "glance")!;
    expect(glance.stats).toEqual(siteStats);
    expect(siteStats.map((stat) => stat.value)).toEqual([8, 8, 7, 49]);
    const offer = journeyStops.find((stop) => stop.id === "services")!;
    expect(offer.items).toEqual(services.map((service) => ({ title: service.title, text: service.description })));
  });

  it("maps scroll position to progress and the current stop", () => {
    expect(sectionProgress(100, 5000, 800)).toBe(0);
    expect(sectionProgress(-2100, 5000, 800)).toBeCloseTo(0.5);
    expect(sectionProgress(-9000, 5000, 800)).toBe(1);
    expect(sectionProgress(0, 600, 800)).toBe(0);
    expect(activeStopIndex(0)).toBe(-1);
    expect(activeStopIndex(journeyStops[2].progress)).toBe(2);
    expect(activeStopIndex(1)).toBe(journeyStops.length - 1);
  });
});

describe("ghat road", () => {
  const road = createRoad(1);

  it("is a long climbing road", () => {
    expect(road.length).toBeGreaterThan(800);
    const start = road.pointAt(0);
    const end = road.pointAt(road.length);
    expect(end.y - start.y).toBeGreaterThan(40);
    // It only ever climbs (or stays level) along the way.
    for (let i = 1; i < road.positions.length; i++) expect(road.positions[i].y).toBeGreaterThanOrEqual(road.positions[i - 1].y - 0.05);
  });

  it("has at least three hairpin bends (about 180 degrees within 60 m)", () => {
    let hairpins = 0;
    for (let distance = 30; distance < road.length - 30; distance += 2) {
      const before = road.tangentAt(distance - 30).setY(0).normalize();
      const after = road.tangentAt(distance + 30).setY(0).normalize();
      if (before.dot(after) < -0.9) {
        hairpins++;
        distance += 60;
      }
    }
    expect(hairpins).toBeGreaterThanOrEqual(3);
  });

  it("turns smoothly, without kinks, so the coach can follow the tangent", () => {
    for (let i = 1; i < road.tangents.length; i++) {
      const a = road.tangents[i - 1].clone().setY(0).normalize();
      const b = road.tangents[i].clone().setY(0).normalize();
      // At most ~12 degrees of turn per metre of road.
      expect(a.dot(b)).toBeGreaterThan(Math.cos((12 * Math.PI) / 180));
    }
  });

  it("never crosses itself", () => {
    const points = road.positions.filter((_, index) => index % 4 === 0);
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 12; j < points.length; j++) {
        const flat = new Vector3(points[i].x - points[j].x, 0, points[i].z - points[j].z);
        expect(flat.length()).toBeGreaterThan(9);
      }
    }
  });

  it("keeps the ground just under the road surface", () => {
    const terrain = createTerrain(road);
    for (let distance = 0; distance < road.length; distance += 25) {
      const point = road.pointAt(distance);
      const ground = terrain.heightAt(point.x, point.z);
      expect(ground).toBeLessThan(point.y);
      expect(ground).toBeGreaterThan(point.y - 1);
    }
  });
});
