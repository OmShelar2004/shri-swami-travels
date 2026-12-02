import { describe, expect, it } from "vitest";
import { toPublicDepartures } from "@/features/bookings/departure-availability";
import { formatInr, formatIstDateTime } from "@/features/bookings/format";

describe("formatInr", () => {
  it("formats paise as Indian rupees without floating point", () => {
    expect(formatInr(12_345_050)).toBe("₹1,23,450.50");
    expect(formatInr(100_000)).toBe("₹1,000");
    expect(formatInr(5)).toBe("₹0.05");
    expect(formatInr(1.5)).toBe("—");
  });

  it("shows times in IST", () => {
    expect(formatIstDateTime("2026-12-25T01:30:00.000Z")).toContain("7:00");
    expect(formatIstDateTime("2026-12-25T01:30:00.000Z")).toContain("IST");
  });
});

describe("toPublicDepartures", () => {
  const now = new Date("2026-12-02T06:30:00.000Z");
  const departure = (id: string, departureAt: string, cutoff: string | null = null) => ({
    id, departure_at: departureAt, return_at: null, booking_cutoff_at: cutoff, pickup_information: null,
  });
  const rule = { departure_id: null, adult_price_paise: 500_000, child_price_paise: null, advance_payment_percent: 30, full_payment_window_days: 7 };

  it("shows seats left, server prices and whether advance payment is allowed", () => {
    const result = toPublicDepartures({
      departures: [departure("d1", "2027-01-01T01:30:00.000Z"), departure("d2", "2026-12-05T01:30:00.000Z")],
      inventory: [
        { departure_id: "d1", total_seats: 10, held_seats: 2, confirmed_seats: 3 },
        { departure_id: "d2", total_seats: 10, held_seats: 0, confirmed_seats: 10 },
      ],
      rules: [rule],
      now,
    });
    expect(result[0]).toMatchObject({ departureId: "d1", seatsAvailable: 5, adultPricePaise: 500_000, advanceAvailable: true });
    expect(result[1]).toMatchObject({ departureId: "d2", seatsAvailable: 0, advanceAvailable: false });
  });

  it("hides departures past their cutoff or without inventory or pricing", () => {
    expect(toPublicDepartures({
      departures: [departure("closed", "2027-01-01T01:30:00.000Z", "2026-12-01T00:00:00.000Z"), departure("no-inventory", "2027-01-01T01:30:00.000Z")],
      inventory: [{ departure_id: "closed", total_seats: 10, held_seats: 0, confirmed_seats: 0 }],
      rules: [rule],
      now,
    })).toEqual([]);
    expect(toPublicDepartures({
      departures: [departure("d1", "2027-01-01T01:30:00.000Z")],
      inventory: [{ departure_id: "d1", total_seats: 10, held_seats: 0, confirmed_seats: 0 }],
      rules: [],
      now,
    })).toEqual([]);
  });

  it("prefers a departure-specific price over the package default", () => {
    const [result] = toPublicDepartures({
      departures: [departure("d1", "2027-01-01T01:30:00.000Z")],
      inventory: [{ departure_id: "d1", total_seats: 10, held_seats: 0, confirmed_seats: 0 }],
      rules: [rule, { ...rule, departure_id: "d1", adult_price_paise: 450_000 }],
      now,
    });
    expect(result.adultPricePaise).toBe(450_000);
  });
});
