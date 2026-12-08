import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { listOpenDepartures } from "@/features/bookings/departure-availability";
import { createSupabaseBookingRepository } from "@/features/bookings/supabase-booking-repository";

type Result = { data: unknown; error: unknown };

/**
 * Minimal stand-in for a Supabase client. Records every rpc() and from(table) call in order,
 * and answers each table read with the result configured for that table. `rpcResult` answers
 * the expiry cleanup; other functions answer from `otherRpcs` (empty list by default).
 */
function fakeClient(
  log: string[],
  tables: Record<string, Result>,
  rpcResult: Result | Error = { data: 0, error: null },
  otherRpcs: Record<string, Result> = {},
) {
  const query = (result: Result) => {
    const builder: Record<string, unknown> = {};
    for (const method of ["select", "eq", "is", "gt", "lte", "or", "in", "order", "limit"]) builder[method] = () => builder;
    builder.maybeSingle = () => Promise.resolve(result);
    builder.then = (resolve: (value: Result) => unknown, reject: (reason: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject);
    return builder;
  };
  return {
    rpc: vi.fn(async (name: string) => {
      log.push(`rpc:${name}`);
      if (name !== "expire_stale_bookings") return otherRpcs[name] ?? { data: [], error: null };
      if (rpcResult instanceof Error) throw rpcResult;
      return rpcResult;
    }),
    from: vi.fn((table: string) => {
      log.push(`from:${table}`);
      return query(tables[table] ?? { data: [], error: null });
    }),
  } as unknown as SupabaseClient;
}

const departureTables = {
  tour_packages: { data: { id: "p1" }, error: null },
  tour_booking_settings: { data: null, error: null },
  package_departures: {
    data: [{ id: "d1", departure_at: "2027-01-01T06:00:00.000Z", return_at: null, booking_cutoff_at: null, pickup_information: null }],
    error: null,
  },
  departure_inventory: { data: [{ departure_id: "d1", total_seats: 20, held_seats: 0, confirmed_seats: 0 }], error: null },
  package_pricing_rules: {
    data: [{ departure_id: null, adult_price_paise: 500_000, child_price_paise: null }],
    error: null,
  },
};
const now = new Date("2026-12-02T06:30:00.000Z");

afterEach(() => vi.restoreAllMocks());

describe("expired seat holds are released before showing data", () => {
  it("runs the cleanup before reading seats left", async () => {
    const log: string[] = [];
    const { departures } = await listOpenDepartures(fakeClient(log, departureTables), "mahabaleshwar", now);
    expect(departures[0].seatsAvailable).toBe(20);
    expect(log.indexOf("rpc:expire_stale_bookings")).toBeGreaterThan(-1);
    expect(log.indexOf("rpc:expire_stale_bookings")).toBeLessThan(log.indexOf("from:departure_inventory"));
  });

  it("skips the cleanup for an unknown or unpublished package", async () => {
    const log: string[] = [];
    const result = await listOpenDepartures(fakeClient(log, { tour_packages: { data: null, error: null }, tour_booking_settings: { data: null, error: null } }), "nope", now);
    expect(result).toEqual({ departures: [], policies: {}, ownDate: null });
    expect(log).not.toContain("rpc:expire_stale_bookings");
  });

  it("still shows departures when the cleanup fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const failure of [{ data: null, error: { message: "boom" } }, new Error("network down")]) {
      const { departures } = await listOpenDepartures(fakeClient([], departureTables, failure), "mahabaleshwar", now);
      expect(departures).toHaveLength(1);
    }
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("runs the cleanup (as service role) before listing or opening a customer's bookings", async () => {
    const log: string[] = [];
    const admin = fakeClient(log, {});
    const customer = fakeClient(log, { bookings: { data: [], error: null } });
    const repository = createSupabaseBookingRepository({ admin, customer });

    await repository.listCustomerBookings("c1");
    expect(log).toEqual(["rpc:expire_stale_bookings", "from:bookings"]);

    log.length = 0;
    await repository.findCustomerBooking("c1", "SST-ABC");
    expect(log).toEqual(["rpc:expire_stale_bookings", "from:bookings"]);
    expect(customer.rpc).not.toHaveBeenCalled();
  });
});
