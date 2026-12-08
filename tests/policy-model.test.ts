import { describe, expect, it } from "vitest";
import {
  cancellationTierErrors,
  describeWindow,
  parseDraftForm,
  parseIstDateTimeLocal,
  parseRupeesToPaise,
  policyErrorMessage,
  type CancellationTier,
} from "@/features/policies/policy-model";

const proposed: CancellationTier[] = [
  { minDaysBeforeDeparture: 0, maxDaysBeforeDeparture: 6, outcome: "MANUAL_REVIEW", refundPercent: null },
  { minDaysBeforeDeparture: 7, maxDaysBeforeDeparture: 14, outcome: "REFUND_PERCENT", refundPercent: 50 },
  { minDaysBeforeDeparture: 15, maxDaysBeforeDeparture: 29, outcome: "REFUND_PERCENT", refundPercent: 75 },
  { minDaysBeforeDeparture: 30, maxDaysBeforeDeparture: null, outcome: "REFUND_PERCENT", refundPercent: 90 },
];

function draftForm(overrides: Record<string, string | null> = {}) {
  const values: Record<string, string | null> = {
    title: "Booking policy",
    changeSummary: "Test",
    additionalTerms: "",
    fullPaymentEnabled: "on",
    advancePaymentEnabled: "on",
    advancePaymentPercent: "30",
    balanceDueDaysBeforeDeparture: "7",
    fullPaymentRequiredWithinDays: "7",
    holdDurationMinutes: "10",
    processingTargetBusinessDays: "",
    companyCancellationAlternativeOfferAllowed: "on",
    customerNotes: "",
    cancellationTiers: JSON.stringify(proposed),
    ...overrides,
  };
  const form = new FormData();
  for (const [key, value] of Object.entries(values)) if (value !== null) form.set(key, value);
  return form;
}

describe("cancellation windows", () => {
  it("accepts the proposed schedule in any order", () => {
    expect(cancellationTierErrors([...proposed].reverse())).toEqual([]);
  });
  it("rejects gaps, overlaps, a missing open-ended window and an empty list", () => {
    expect(cancellationTierErrors(proposed.filter((tier) => tier.minDaysBeforeDeparture !== 7))[0]).toMatch(/no gaps/);
    expect(cancellationTierErrors([...proposed, { ...proposed[1], minDaysBeforeDeparture: 10 }])[0]).toMatch(/no gaps/);
    expect(cancellationTierErrors(proposed.slice(0, 3))[0]).toMatch(/no upper limit/);
    expect(cancellationTierErrors([])[0]).toMatch(/at least one/);
  });
  it("describes windows in plain words", () => {
    expect(describeWindow(proposed[3])).toMatch(/30/);
    expect(describeWindow(proposed[0])).toMatch(/6/);
  });
});

describe("draft form", () => {
  it("parses a valid draft", () => {
    const result = parseDraftForm(draftForm());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.changes.payment.advancePaymentPercent).toBe(30);
      expect(result.changes.refund.processingTargetBusinessDays).toBeNull();
      expect(result.changes.cancellationTiers).toHaveLength(4);
    }
  });
  it("needs at least one payment option", () => {
    const result = parseDraftForm(draftForm({ fullPaymentEnabled: null, advancePaymentEnabled: null }));
    expect(result.ok).toBe(false);
  });
  it("refuses a balance due date closer to departure than the full-payment window", () => {
    expect(parseDraftForm(draftForm({ balanceDueDaysBeforeDeparture: "10" })).ok).toBe(false);
  });
  it("refuses out-of-range numbers and broken tier data", () => {
    expect(parseDraftForm(draftForm({ advancePaymentPercent: "100" })).ok).toBe(false);
    expect(parseDraftForm(draftForm({ holdDurationMinutes: "0" })).ok).toBe(false);
    expect(parseDraftForm(draftForm({ cancellationTiers: "{not json" })).ok).toBe(false);
  });
});

describe("input helpers", () => {
  it("reads an India date-time as UTC", () => {
    expect(parseIstDateTimeLocal("2027-01-15T10:30")).toBe("2027-01-15T05:00:00.000Z");
    expect(parseIstDateTimeLocal("")).toBeNull();
    expect(parseIstDateTimeLocal("15/01/2027")).toBeUndefined();
  });
  it("converts rupees to paise without floating-point errors", () => {
    expect(parseRupeesToPaise("4500")).toBe(450000);
    expect(parseRupeesToPaise("4,500.5")).toBe(450050);
    expect(parseRupeesToPaise("0.29")).toBe(29);
    expect(parseRupeesToPaise("-5")).toBeNull();
    expect(parseRupeesToPaise("1.234")).toBeNull();
    expect(parseRupeesToPaise(null)).toBeNull();
  });
  it("maps database codes to friendly messages and hides unknown errors", () => {
    expect(policyErrorMessage("SST_FORBIDDEN")).not.toMatch(/SST_/);
    expect(policyErrorMessage('relation "x" does not exist')).toMatch(/Nothing was changed/);
    expect(policyErrorMessage("SST_POLICY_INCOMPLETE: Add a cancellation window.")).toMatch(/Add a cancellation window/);
  });
});
