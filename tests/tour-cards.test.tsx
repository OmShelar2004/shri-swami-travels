// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { packages } from "@/config/content";
import { packagesMessages } from "@/i18n/messages/packages";

vi.mock("react", async (original) => {
  const react = await original<typeof import("react")>();
  return { ...react, ViewTransition: ({ children }: { children: React.ReactNode }) => children };
});
vi.mock("@/components/site-layout", () => ({ SiteLayout: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/context/language-context", async () => {
  const { translations } = await import("@/i18n/translations");
  return {
    useLanguage: () => ({ t: translations.en, language: "en" }),
    useMessages: (messages: { en: unknown }) => messages.en,
    useContent: () => ({ toursPagePackages: packages, categoryLabel: (name: string) => name }),
  };
});

import PackagesPage from "@/app/packages/page";

afterEach(() => vi.unstubAllEnvs());

describe("tour cards", () => {
  it("offer Book now for the tour while online booking is on", () => {
    vi.stubEnv("NEXT_PUBLIC_ONLINE_BOOKING_ENABLED", "true");
    render(<PackagesPage />);
    const links = screen.getAllByRole("link", { name: packagesMessages.en.bookNow });
    expect(links).toHaveLength(packages.length);
    expect(links[0].getAttribute("href")).toBe(`/book?package=${packages[0].slug}`);
  });

  it("show only Enquire while online booking is off", () => {
    vi.stubEnv("NEXT_PUBLIC_ONLINE_BOOKING_ENABLED", "false");
    render(<PackagesPage />);
    expect(screen.queryByRole("link", { name: packagesMessages.en.bookNow })).toBeNull();
    expect(screen.getAllByRole("link", { name: "Enquire" })).toHaveLength(packages.length);
  });
});
