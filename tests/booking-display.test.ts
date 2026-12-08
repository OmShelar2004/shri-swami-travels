import { describe, expect, it } from "vitest";
import { toPublicDepartures, toPublicOwnDate } from "@/features/bookings/departure-availability";
import { addDays, indiaToday, travelDateStart } from "@/features/bookings/travel-date";
import { formatInr, formatIstDateTime } from "@/features/bookings/format";
import { TEST_POLICY_ID, testPolicyDocument } from "./support/policy-fixtures";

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
  const rule = { departure_id: null, adult_price_paise: 500_000, child_price_paise: null };
  const policyFor = (...ids: string[]) => ids.map((id) => ({ departure_id: id, policy_version_id: TEST_POLICY_ID, document: testPolicyDocument }));

  it("shows seats left, server prices and whether advance payment is allowed", () => {
    const result = toPublicDepartures({
      departures: [departure("d1", "2027-01-01T01:30:00.000Z"), departure("d2", "2026-12-05T01:30:00.000Z")],
      inventory: [
        { departure_id: "d1", total_seats: 10, held_seats: 2, confirmed_seats: 3 },
        { departure_id: "d2", total_seats: 10, held_seats: 0, confirmed_seats: 10 },
      ],
      rules: [rule],
      policies: policyFor("d1", "d2"),
      now,
    });
    expect(result.departures[0]).toMatchObject({
      departureId: "d1", seatsAvailable: 5, adultPricePaise: 500_000, advanceAvailable: true, fullPaymentAvailable: true,
      policyVersionId: TEST_POLICY_ID, advancePaymentPercent: 30, holdDurationMinutes: 10, balanceDueAt: "2026-12-25T01:30:00.000Z",
    });
    expect(result.departures[1]).toMatchObject({ departureId: "d2", seatsAvailable: 0, advanceAvailable: false });
    // The policy document is sent once, not once per date.
    expect(Object.keys(result.policies)).toEqual([TEST_POLICY_ID]);
  });

  it("hides departures past their cutoff or without inventory or pricing", () => {
    expect(toPublicDepartures({
      departures: [departure("closed", "2027-01-01T01:30:00.000Z", "2026-12-01T00:00:00.000Z"), departure("no-inventory", "2027-01-01T01:30:00.000Z")],
      inventory: [{ departure_id: "closed", total_seats: 10, held_seats: 0, confirmed_seats: 0 }],
      rules: [rule],
      policies: policyFor("closed", "no-inventory"),
      now,
    }).departures).toEqual([]);
    expect(toPublicDepartures({
      departures: [departure("d1", "2027-01-01T01:30:00.000Z")],
      inventory: [{ departure_id: "d1", total_seats: 10, held_seats: 0, confirmed_seats: 0 }],
      rules: [],
      policies: policyFor("d1"),
      now,
    }).departures).toEqual([]);
  });

  it("prefers a departure-specific price over the package default", () => {
    const [result] = toPublicDepartures({
      departures: [departure("d1", "2027-01-01T01:30:00.000Z")],
      inventory: [{ departure_id: "d1", total_seats: 10, held_seats: 0, confirmed_seats: 0 }],
      rules: [rule, { ...rule, departure_id: "d1", adult_price_paise: 450_000 }],
      policies: policyFor("d1"),
      now,
    }).departures;
    expect(result.adultPricePaise).toBe(450_000);
  });

  it("marks a date with no published policy as not bookable online, without inventing terms", () => {
    const [result] = toPublicDepartures({
      departures: [departure("d1", "2027-01-01T01:30:00.000Z")],
      inventory: [{ departure_id: "d1", total_seats: 10, held_seats: 0, confirmed_seats: 0 }],
      rules: [rule],
      policies: [],
      now,
    }).departures;
    expect(result).toMatchObject({
      policyVersionId: null, fullPaymentAvailable: false, advanceAvailable: false, advancePaymentPercent: null, balanceDueAt: null,
    });
  });
});

describe("choose your own date", () => {
  const settings = { adult_price_paise: 1_000_000, child_price_paise: null, min_notice_days: 3, max_travellers: 8 };

  it("offers dates from the notice period up to a year ahead, with the policy's payment options", () => {
    const option = toPublicOwnDate({ settings, policy: { policy_version_id: TEST_POLICY_ID, document: testPolicyDocument }, today: "2026-12-30" });
    expect(option).toMatchObject({
      adultPricePaise: 1_000_000,
      childPricePaise: null,
      maxTravellers: 8,
      earliestDate: "2027-01-02",
      latestDate: "2027-12-30",
      policyVersionId: TEST_POLICY_ID,
      advanceEnabled: true,
      advancePaymentPercent: 30,
    });
  });

  it("is missing without an admin price, and not bookable without published terms", () => {
    expect(toPublicOwnDate({ settings: null, policy: null, today: "2026-12-30" })).toBeNull();
    expect(toPublicOwnDate({ settings, policy: null, today: "2026-12-30" })).toMatchObject({ policyVersionId: null, fullPaymentAvailable: false });
  });

  it("works in India time", () => {
    expect(indiaToday(new Date("2026-12-30T19:00:00.000Z"))).toBe("2026-12-31");
    expect(travelDateStart("2027-01-02").toISOString()).toBe("2027-01-02T01:30:00.000Z");
    expect(addDays("2027-02-27", 2)).toBe("2027-03-01");
  });
});
