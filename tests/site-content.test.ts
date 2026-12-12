import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SiteEdits, TourEdit, TourText } from "@/features/content/content-types";

// ---------------------------------------------------------------------------------------------
// Admin actions: mocked Supabase session and tables.
const state = vi.hoisted(() => ({
  user: null as { id: string; email: string } | null,
  level: "aal2" as "aal1" | "aal2",
  admin: null as { role: string; is_active: boolean } | null,
  writes: [] as { table: string; op: string; value: unknown }[],
  existing: null as unknown,
  failWrite: false,
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: state.user }, error: null }),
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: state.level, nextLevel: "aal2" }, error: null }) },
    },
    from: (table: string) => {
      const result = () => ({ error: state.failWrite ? { message: "boom" } : null });
      return {
        select: () => ({
          eq: () => ({ maybeSingle: async () => ({ data: table === "admin_users" ? state.admin : state.existing, error: null }) }),
        }),
        upsert: async (value: unknown) => {
          state.writes.push({ table, op: "upsert", value });
          return result();
        },
        delete: () => {
          const chain = {
            eq: (column: string, value: unknown) => {
              state.writes.push({ table, op: `delete ${column}=${value}`, value });
              return Object.assign(Promise.resolve(result()), chain);
            },
          };
          return chain;
        },
      };
    },
  }),
}));
const updateTag = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ updateTag, revalidatePath: vi.fn(), unstable_cache: (fn: unknown) => fn }));

const { saveTourAction, saveTextAction, resetTourAction } = await import("@/app/admin/content/actions");
const { getContent } = await import("@/i18n/content");
const { applyTextEdits, editable, editableId, listTextEntries } = await import("@/i18n/editable");
const { buildJourneyStops } = await import("@/features/journey/journey-stops");
const { findTextEntry, groupEntries, TEXT_GROUPS } = await import("@/features/content/text-registry");
const { isAllowedImageUrl } = await import("@/features/content/content-schema");

const idle = { status: "idle" as const };
const adminId = "11111111-1111-4111-8111-111111111111";
const asAdmin = () => {
  state.user = { id: adminId, email: "owner@example.com" };
  state.admin = { role: "OWNER", is_active: true };
};
const form = (payload: unknown) => {
  const data = new FormData();
  data.set("payload", JSON.stringify(payload));
  return data;
};

const english: TourText = {
  name: "Lonavala Khandala",
  tag: "Monsoon getaway",
  summary: "Waterfalls and viewpoints.",
  duration: "1 night",
  imageAlt: "Green valley",
  slideName: "",
  highlights: ["Tiger Point"],
  inclusions: ["AC vehicle"],
  itinerary: [{ day: "Day 1", title: "Arrival", desc: "Drive and sightseeing." }],
};
const emptyText = { name: "", tag: "", summary: "", duration: "", imageAlt: "", slideName: "", highlights: [], inclusions: [], itinerary: [] };
const newTour = (overrides: Partial<Record<string, unknown>> = {}) => ({
  slug: "lonavala-khandala",
  category: "Hill Stations",
  imageUrl: "/images/destinations/mahabaleshwar.png",
  posterUrl: null,
  listOnToursPage: true,
  destinationOrder: 2,
  sortOrder: 0,
  isHidden: false,
  content: { en: english, hi: { ...emptyText, name: "लोनावला खंडाला" }, mr: emptyText },
  ...overrides,
});

beforeEach(() => {
  state.user = null;
  state.admin = null;
  state.writes = [];
  state.existing = null;
  state.failWrite = false;
  updateTag.mockReset();
});

describe("content admin actions", () => {
  it("refuses visitors and customers without writing anything", async () => {
    expect((await saveTourAction(idle, form({ isNew: true, tour: newTour() }))).status).toBe("error");
    state.user = { id: adminId, email: "customer@example.com" };
    expect((await saveTextAction(idle, form({ key: "site.hero.title", values: { en: "Hi", hi: "", mr: "" } }))).status).toBe("error");
    expect((await resetTourAction(idle, (() => { const f = new FormData(); f.set("slug", "goa"); return f; })())).status).toBe("error");
    expect(state.writes).toEqual([]);
    expect(updateTag).not.toHaveBeenCalled();
  });

  it("saves a valid new tour and refreshes the website", async () => {
    asAdmin();
    const result = await saveTourAction(idle, form({ isNew: true, tour: newTour() }));
    expect(result.status).toBe("saved");
    expect(state.writes).toEqual([
      expect.objectContaining({ table: "site_tours", op: "upsert", value: expect.objectContaining({ slug: "lonavala-khandala", destination_order: 2, updated_by: adminId }) }),
    ]);
    expect(updateTag).toHaveBeenCalledWith("site-content");
  });

  it("refuses a new tour that reuses an existing web address", async () => {
    asAdmin();
    expect((await saveTourAction(idle, form({ isNew: true, tour: newTour({ slug: "goa" }) }))).message).toMatch(/already exists/);
    state.existing = { slug: "lonavala-khandala" };
    expect((await saveTourAction(idle, form({ isNew: true, tour: newTour() }))).message).toMatch(/already exists/);
    expect(state.writes).toEqual([]);
  });

  it("refuses missing English text, bad web addresses and photos from other websites", async () => {
    asAdmin();
    const noName = await saveTourAction(idle, form({ isNew: true, tour: newTour({ content: { en: { ...english, name: "" }, hi: emptyText, mr: emptyText } }) }));
    expect(noName.status).toBe("error");
    expect((await saveTourAction(idle, form({ isNew: true, tour: newTour({ slug: "Bad Slug!" }) }))).status).toBe("error");
    expect((await saveTourAction(idle, form({ isNew: true, tour: newTour({ imageUrl: "https://evil.example.com/x.jpg" }) }))).status).toBe("error");
    expect(state.writes).toEqual([]);
  });

  it("stores reworded text and clears languages that match the original", async () => {
    asAdmin();
    const original = findTextEntry("site.hero.title")!;
    const result = await saveTextAction(idle, form({ key: "site.hero.title", values: { en: "Travel with us", hi: original.original.hi, mr: "" } }));
    expect(result.status).toBe("saved");
    expect(state.writes.map((write) => write.op)).toEqual(["upsert", "delete key=site.hero.title", "delete language=hi", "delete key=site.hero.title", "delete language=mr"]);
    expect(state.writes[0].value).toMatchObject({ key: "site.hero.title", language: "en", value: "Travel with us" });
  });

  it("refuses text keys that are not editable", async () => {
    asAdmin();
    expect((await saveTextAction(idle, form({ key: "auth.errors.weakPassword", values: { en: "x", hi: "", mr: "" } }))).status).toBe("error");
    expect(state.writes).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
const edit = (overrides: Partial<TourEdit>): TourEdit => ({
  slug: "lonavala-khandala",
  category: "Hill Stations",
  imageUrl: "/images/x.jpg",
  posterUrl: null,
  listOnToursPage: true,
  destinationOrder: null,
  sortOrder: 0,
  isHidden: false,
  content: { en: english },
  updatedAt: "2026-12-08T00:00:00Z",
  ...overrides,
});
const edits = (tours: TourEdit[], text: SiteEdits["text"] = {}): SiteEdits => ({ tours, text });

describe("website content with admin edits", () => {
  it("shows the built-in content when nothing is edited", () => {
    const content = getContent("en");
    expect(content.packages.some((pkg) => pkg.slug === "goa")).toBe(true);
    expect(content.destinationSlides.map((slide) => slide.slug)[0]).toBe("mahabaleshwar");
    expect(content.destinationSlides.find((slide) => slide.slug === "exotic-kashmir")?.name).toBe("Kashmir");
    expect(getContent("hi").destinationSlides.find((slide) => slide.slug === "exotic-kashmir")?.name).toBe("कश्मीर");
  });

  it("adds a new tour to the Tours page and the Destinations slider in its position", () => {
    const content = getContent("en", edits([edit({ destinationOrder: 2 })]));
    expect(content.packages.at(-1)?.name).toBe("Lonavala Khandala");
    expect(content.toursPagePackages.some((pkg) => pkg.slug === "lonavala-khandala")).toBe(true);
    expect(content.destinationSlides[1].slug).toBe("lonavala-khandala");
  });

  it("shows English where Hindi is left empty, and Hindi where it is filled", () => {
    const hindi = getContent("hi", edits([edit({ content: { en: english, hi: { name: "लोनावला", summary: "  " } } })]));
    const tour = hindi.packages.find((pkg) => pkg.slug === "lonavala-khandala")!;
    expect(tour.name).toBe("लोनावला");
    expect(tour.summary).toBe(english.summary);
    expect(tour.itinerary[0].title).toBe("Arrival");
  });

  it("replaces a built-in tour in place and hides tours everywhere", () => {
    const changed = getContent("en", edits([edit({ slug: "goa", content: { en: { ...english, name: "Goa Beaches" } } })]));
    const builtInIndex = getContent("en").packages.findIndex((pkg) => pkg.slug === "goa");
    expect(changed.packages[builtInIndex].name).toBe("Goa Beaches");

    const hidden = getContent("en", edits([edit({ slug: "goa", isHidden: true })]));
    expect(hidden.packages.some((pkg) => pkg.slug === "goa")).toBe(false);
    expect(hidden.destinationSlides.some((slide) => slide.slug === "goa")).toBe(false);
  });

  it("keeps the 3D road boards working when a tour they mention is hidden", () => {
    const hidden = edits(["goa", "exotic-kashmir", "ashtavinayak-darshan"].map((slug) => edit({ slug, isHidden: true })));
    const stops = buildJourneyStops("en", getContent("en", hidden));
    expect(stops.find((stop) => stop.id === "tours")?.lines).not.toContain("Goa");
    expect(stops).toHaveLength(9);
  });
});

describe("editable page text", () => {
  const messages = editable("demo", { en: { title: "Hello", list: ["One", "Two"], fn: (n: number) => `${n}` }, hi: { title: "नमस्ते", list: ["एक", "दो"], fn: (n: number) => `${n}` }, mr: { title: "नमस्कार", list: ["एक", "दोन"], fn: (n: number) => `${n}` } });

  it("applies edits by key and language, leaving everything else as it was", () => {
    const text = { "demo.title": { en: "Welcome" }, "demo.list.1": { hi: "तीन" } };
    expect(editableId(messages)).toBe("demo");
    expect(applyTextEdits("demo", messages.en, "en", text).title).toBe("Welcome");
    expect(applyTextEdits("demo", messages.hi, "hi", text)).toMatchObject({ title: "नमस्ते", list: ["एक", "तीन"] });
    expect(applyTextEdits("demo", messages.mr, "mr", text)).toBe(messages.mr);
  });

  it("lists plain text with the original wording in every language, skipping text with placeholders", () => {
    expect(listTextEntries("demo", messages)).toEqual([
      { key: "demo.title", path: "title", original: { en: "Hello", hi: "नमस्ते", mr: "नमस्कार" } },
      { key: "demo.list.0", path: "list.0", original: { en: "One", hi: "एक", mr: "एक" } },
      { key: "demo.list.1", path: "list.1", original: { en: "Two", hi: "दो", mr: "दोन" } },
    ]);
  });

  it("registers every page group with editable text", () => {
    for (const group of TEXT_GROUPS) {
      expect(editableId(group.messages)).toBe(group.id);
      expect(groupEntries(group.id).length).toBeGreaterThan(0);
    }
  });
});

describe("tour photo addresses", () => {
  const supabase = "https://abc.supabase.co";
  it("accepts the site's own images and the site-media bucket only", () => {
    expect(isAllowedImageUrl("/images/tours/goa.jpg", supabase)).toBe(true);
    expect(isAllowedImageUrl(`${supabase}/storage/v1/object/public/site-media/tours/goa/image-1.jpg`, supabase)).toBe(true);
    expect(isAllowedImageUrl(`${supabase}/storage/v1/object/public/other-bucket/x.jpg`, supabase)).toBe(false);
    expect(isAllowedImageUrl("/images/../secret.png", supabase)).toBe(false);
    expect(isAllowedImageUrl("javascript:alert(1)", supabase)).toBe(false);
  });
});

describe("plain-language labels for admins", () => {
  it("turns text keys into readable labels", async () => {
    const { readableTextPath } = await import("@/features/content/text-labels");
    expect(readableTextPath("whyUs.items.0.title")).toBe("Why us › Item 1 › Title");
    expect(readableTextPath("terms.paragraphs.2")).toBe("Terms › Paragraph 3");
    expect(readableTextPath("heroTitle")).toBe("Top banner title");
  });

  it("explains save problems without code words", async () => {
    const { describeTourIssue } = await import("@/features/content/content-schema");
    expect(describeTourIssue({ path: ["content", "en", "itinerary", 0, "title"], code: "too_small", message: "" })).toBe("English, Day 1 title: please fill this in.");
    expect(describeTourIssue({ path: ["content", "hi", "summary"], code: "too_big", message: "" })).toBe("Hindi, Short description: this is too long.");
    expect(describeTourIssue({ path: ["slug"], code: "invalid_format", message: "" })).toBe("Web address (under More options): use only lowercase English letters, numbers and dashes.");
  });
});

describe("readable labels use everyday words", () => {
  it("replaces developer words", async () => {
    const { readableTextPath } = await import("@/features/content/text-labels");
    expect(readableTextPath("featuredEyebrow")).toBe("Featured small label");
    expect(readableTextPath("why.0.desc")).toBe("Why 1 › Description");
  });
});
