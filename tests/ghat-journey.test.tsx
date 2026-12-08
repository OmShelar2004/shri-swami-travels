// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GhatJourney } from "@/components/journey/ghat-journey";

function mockMatchMedia(reducedMotion: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("prefers-reduced-motion") ? reducedMotion : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("GhatJourney fallback", () => {
  it("shows every stop as plain content when the visitor prefers reduced motion", () => {
    mockMatchMedia(true);
    render(<GhatJourney />);
    const section = screen.getByRole("region", { name: "A journey through the ghats" });
    const stops = within(section).getAllByRole("heading", { level: 3 });
    expect(stops.map((heading) => heading.textContent)).toEqual([
      "Shri Swami Travels",
      "Shri Swami Travels in numbers",
      "Our travel services",
      "Domestic tour packages",
      "Spiritual journeys",
      "Discover where to go",
      "A vehicle for every group",
      "Travel looked after",
      "Your journey starts here",
    ]);
    expect(within(section).getByRole("link", { name: /Enquire now/ })).toHaveAttribute("href", "/contact");
    expect(within(section).getByText(/Daily Sightseeing: Comfortable city tours/)).toBeInTheDocument();
    expect(section.querySelector("canvas")).toBeNull();
  });

  it("stays on the plain list when WebGL is unavailable", async () => {
    mockMatchMedia(false);
    // jsdom has no WebGL: getContext returns null.
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    render(<GhatJourney />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.getByRole("region", { name: "A journey through the ghats" }).querySelector("canvas")).toBeNull();
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(9);
  });
});
