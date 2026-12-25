import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { testPolicyDocument } from "./support/policy-fixtures";

const state = vi.hoisted(() => ({ rpc: vi.fn(), offline: false, language: "en" as "en" | "hi" | "mr" }));
vi.mock("@/i18n/server", () => ({ getLanguage: async () => state.language }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => {
    if (state.offline) throw new Error("network down");
    return { rpc: state.rpc };
  },
}));

const { getPublishedDefaultPolicy } = await import("@/features/policies/public-policy");
const { PublishedPolicy } = await import("@/components/published-policy");
const { PolicyTerms } = await import("@/features/policies/policy-terms");

const fallback = <p>Terms are being finalised.</p>;

async function render(sections: Parameters<typeof PublishedPolicy>[0]["sections"]) {
  return renderToStaticMarkup(await PublishedPolicy({ sections, fallback }));
}

beforeEach(() => {
  state.rpc.mockReset();
  state.offline = false;
  state.language = "en";
  vi.stubEnv("NEXT_PUBLIC_ONLINE_BOOKING_ENABLED", "true");
});

afterEach(() => vi.unstubAllEnvs());

describe("public policy pages", () => {
  it("asks the database only for the published default policy", async () => {
    state.rpc.mockResolvedValue({ data: [{ document: testPolicyDocument }], error: null });
    expect(await getPublishedDefaultPolicy()).toEqual(testPolicyDocument);
    expect(state.rpc).toHaveBeenCalledWith("resolve_policy_version", { p_package_id: null, p_departure_id: null });
  });

  it("shows the fallback, with no percentages, when nothing is published", async () => {
    state.rpc.mockResolvedValue({ data: [], error: null });
    const html = await render(["cancellation", "refund", "company"]);
    expect(html).toContain("Terms are being finalised.");
    expect(html).not.toMatch(/\d+%/);
  });

  it("hides published terms while online booking is off", async () => {
    vi.stubEnv("NEXT_PUBLIC_ONLINE_BOOKING_ENABLED", "false");
    state.rpc.mockResolvedValue({ data: [{ document: testPolicyDocument }], error: null });
    const html = await render(["payment", "cancellation", "refund", "company"]);
    expect(html).toContain("Terms are being finalised.");
    expect(html).not.toMatch(/\d+%/);
  });

  it("shows the fallback instead of an error when the database is unavailable", async () => {
    state.rpc.mockResolvedValue({ data: null, error: { message: "function does not exist" } });
    expect(await render(["payment"])).toContain("Terms are being finalised.");
    state.offline = true;
    expect(await render(["payment"])).toContain("Terms are being finalised.");
  });

  it("renders the published values and the version", async () => {
    state.rpc.mockResolvedValue({ data: [{ document: testPolicyDocument }], error: null });
    const html = await render(["cancellation", "refund", "company"]);
    expect(html).toContain("Version 1");
    expect(html).toContain("80% of the amount paid");
    expect(html).toContain("Reviewed case by case");
    expect(html).not.toContain("Terms are being finalised.");
  });

  it("renders the published values in the visitor's language", async () => {
    state.rpc.mockResolvedValue({ data: [{ document: testPolicyDocument }], error: null });
    state.language = "hi";
    const html = await render(["cancellation", "refund", "company"]);
    expect(html).toContain("संस्करण 1");
    expect(html).toContain("चुकाई गई राशि का 80%");
    expect(html).not.toContain("Cancellation by you");
  });
});

describe("PolicyTerms sections", () => {
  it("shows only the requested parts", () => {
    const payment = renderToStaticMarkup(<PolicyTerms policy={testPolicyDocument} sections={["payment"]} />);
    expect(payment).toContain("30% advance");
    expect(payment).not.toContain("Cancellation by you");
    const all = renderToStaticMarkup(<PolicyTerms policy={testPolicyDocument} />);
    for (const heading of ["Payment", "Cancellation by you", "Refunds", "If we cancel your trip"]) expect(all).toContain(heading);
  });
});
