import { beforeEach, describe, expect, it, vi } from "vitest";
import { departureErrorMessage, parseDepartureForm } from "@/features/admin/departure-form";

const state = vi.hoisted(() => ({
  user: null as { id: string; email: string } | null,
  level: "aal2" as "aal1" | "aal2",
  admin: null as { role: string; is_active: boolean } | null,
  rpc: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: state.user }, error: null }),
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: state.level, nextLevel: "aal2" }, error: null }) },
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.admin, error: null }) }) }) }),
    rpc: state.rpc,
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/bookings/site-tours", () => ({
  findSiteTour: async (slug: string) => (slug === "mahabaleshwar" ? { slug, title: "Mahabaleshwar", destination: "Mahabaleshwar", summary: "Hills" } : null),
}));

const { addDepartureAction, setDepartureOpenAction } = await import("@/app/admin/departures/actions");

const idle = { status: "idle" as const, message: "" };
const id = "11111111-1111-4111-8111-111111111111";
const now = new Date("2026-12-25T06:00:00Z");

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}
const nextYear = new Date().getFullYear() + 1;
const valid = { slug: "mahabaleshwar", departureAt: `${nextYear}-06-15T06:30`, returnAt: "", bookingCutoffAt: "", totalSeats: "40", adultRupees: "12,500", childRupees: "", pickupInformation: "" };
const errorsFor = (changes: Record<string, string>) => {
  const result = parseDepartureForm(form({ ...valid, departureAt: "2027-06-15T06:30", ...changes }), now);
  return "errors" in result ? result.errors : [];
};

describe("add a group date form", () => {
  it("reads India time, rupees and optional fields", () => {
    expect(parseDepartureForm(form({ ...valid, departureAt: "2027-01-15T06:30", returnAt: "2027-01-17T21:00", childRupees: "0" }), now)).toEqual({
      departure: {
        slug: "mahabaleshwar", departureAt: "2027-01-15T01:00:00.000Z", returnAt: "2027-01-17T15:30:00.000Z", bookingCutoffAt: null,
        totalSeats: 40, adultPricePaise: 1_250_000, childPricePaise: 0, pickupInformation: null,
      },
    });
  });

  it.each([
    [{ slug: "" }, /tour/i],
    [{ departureAt: "" }, /departure date/i],
    [{ departureAt: "2026-12-25T11:30" }, /future/i],
    [{ departureAt: "2062-06-15T06:30" }, /two years/i],
    [{ returnAt: "2027-06-15T06:30" }, /after the departure/i],
    [{ bookingCutoffAt: "2027-06-16T06:30" }, /before the departure/i],
    [{ bookingCutoffAt: "2026-12-01T06:30" }, /in the future/i],
    [{ totalSeats: "0" }, /seats/i],
    [{ totalSeats: "12.5" }, /seats/i],
    [{ adultRupees: "0" }, /adult/i],
    [{ childRupees: "free" }, /child/i],
    [{ pickupInformation: "x".repeat(501) }, /500/],
  ])("refuses %o", (changes, message) => {
    const errors = errorsFor(changes as Record<string, string>);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(message);
  });

  it("explains a missing migration and known database errors", () => {
    expect(departureErrorMessage({ code: "PGRST202", message: "not found" })).toMatch(/20261225120000/);
    expect(departureErrorMessage({ message: "SST_DEPARTURE_EXISTS" })).toMatch(/already has/);
    expect(departureErrorMessage({ message: "secret detail" })).not.toMatch(/secret/);
  });
});

describe("departure actions", () => {
  beforeEach(() => {
    state.user = { id, email: "staff@example.com" };
    state.admin = { role: "STAFF", is_active: true };
    state.level = "aal2";
    state.rpc.mockReset();
    state.rpc.mockResolvedValue({ data: id, error: null });
  });

  it("refuses visitors, customers and admins without the two-step code", async () => {
    state.level = "aal1";
    expect((await addDepartureAction(idle, form(valid))).status).toBe("error");
    state.level = "aal2";
    state.admin = null;
    expect((await setDepartureOpenAction(idle, form({ departureId: id, open: "false" }))).status).toBe("error");
    state.user = null;
    expect((await addDepartureAction(idle, form(valid))).status).toBe("error");
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("adds a date for a tour on the website", async () => {
    const result = await addDepartureAction(idle, form(valid));
    expect(result.status).toBe("success");
    expect(state.rpc).toHaveBeenCalledWith("admin_add_group_departure", expect.objectContaining({
      p_package: expect.objectContaining({ slug: "mahabaleshwar" }), p_total_seats: 40, p_adult_price_paise: 1_250_000, p_child_price_paise: null,
    }));
  });

  it("refuses hidden or unknown tours", async () => {
    expect((await addDepartureAction(idle, form({ ...valid, slug: "gone" }))).message).toMatch(/hidden/);
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("closes a date and reports database refusals", async () => {
    expect((await setDepartureOpenAction(idle, form({ departureId: id, open: "false" }))).status).toBe("success");
    expect(state.rpc).toHaveBeenCalledWith("admin_set_departure_open", { p_departure_id: id, p_open: false });
    state.rpc.mockResolvedValue({ data: null, error: { message: "SST_DEPARTURE_NOT_FOUND" } });
    expect((await setDepartureOpenAction(idle, form({ departureId: id, open: "true" }))).status).toBe("error");
  });
});
