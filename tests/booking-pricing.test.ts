import { describe, expect, it } from "vitest";
import { BookingError } from "@/features/bookings/booking-errors";
import {
  calculateAdvancePaise,
  calculateBookingQuote,
  getBalanceDueAt,
  type PricingRule,
} from "@/features/bookings/pricing";
import { testPayment as payment } from "./support/policy-fixtures";

const rule: PricingRule = {
  id: "rule-1",
  adultPricePaise: 1_250_000, // ₹12,500.00 (test value, not a real package price)
  childPricePaise: 800_000,
};
const now = new Date("2026-12-02T06:30:00.000Z"); // 12:00 IST
const departureIn30Days = new Date("2027-01-01T01:30:00.000Z"); // 07:00 IST

function quote(overrides: Partial<Parameters<typeof calculateBookingQuote>[0]> = {}) {
  return calculateBookingQuote({ rule, payment, adults: 2, children: 1, departureAt: departureIn30Days, now, paymentPlan: "FULL", ...overrides });
}

describe("booking pricing", () => {
  it("full payment charges 100% of the total upfront", () => {
    expect(quote()).toEqual({
      paymentPlan: "FULL",
      totalAmountPaise: 3_300_000,
      initialAmountDuePaise: 3_300_000,
      balanceAmountDuePaise: 0,
      balanceDueAt: null,
    });
  });

  it("advance payment charges 30% upfront and records 70% as the balance", () => {
    const result = quote({ paymentPlan: "ADVANCE" });
    expect(result.initialAmountDuePaise).toBe(990_000);
    expect(result.balanceAmountDuePaise).toBe(2_310_000);
    expect(result.initialAmountDuePaise + result.balanceAmountDuePaise).toBe(result.totalAmountPaise);
  });

  it("sets the balance due date 7 days before departure", () => {
    expect(quote({ paymentPlan: "ADVANCE" }).balanceDueAt?.toISOString()).toBe("2026-12-25T01:30:00.000Z");
    expect(getBalanceDueAt(departureIn30Days, 7).toISOString()).toBe("2026-12-25T01:30:00.000Z");
  });

  it("requires full payment within 7 days of departure", () => {
    const departureIn5Days = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000);
    expect(() => quote({ paymentPlan: "ADVANCE", departureAt: departureIn5Days })).toThrow(BookingError);
    expect(quote({ paymentPlan: "FULL", departureAt: departureIn5Days }).initialAmountDuePaise).toBe(3_300_000);
  });

  it("treats exactly 7 days before departure as inside the full-payment window", () => {
    const exactlySevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    expect(() => quote({ paymentPlan: "ADVANCE", departureAt: exactlySevenDays })).toThrow("full payment is required");
    const justOver = new Date(exactlySevenDays.getTime() + 1);
    expect(quote({ paymentPlan: "ADVANCE", departureAt: justOver }).paymentPlan).toBe("ADVANCE");
  });

  it("rounds the advance up to the next paisa and gives the remainder to the balance", () => {
    expect(calculateAdvancePaise(333_333, 30)).toBe(100_000); // 99,999.9 -> 100,000
    expect(calculateAdvancePaise(1, 30)).toBe(1);
    expect(calculateAdvancePaise(0, 30)).toBe(0);
    expect(calculateAdvancePaise(1_000_000, 30)).toBe(300_000);
  });

  it("advance plus balance always equals the total", () => {
    for (let total = 0; total <= 5_000; total += 1) {
      const advance = calculateAdvancePaise(total, 30);
      const balance = total - advance;
      expect(balance).toBeGreaterThanOrEqual(0);
      expect(advance + balance).toBe(total);
      expect(advance * 100).toBeGreaterThanOrEqual(total * 30);
    }
  });

  it("rejects fractional or unsafe amounts instead of using floating point", () => {
    expect(() => calculateAdvancePaise(100.5, 30)).toThrow();
    expect(() => calculateAdvancePaise(Number.MAX_SAFE_INTEGER + 1, 30)).toThrow();
    expect(() => calculateBookingQuote({ rule: { ...rule, adultPricePaise: 10.25 }, payment, adults: 1, children: 0, departureAt: departureIn30Days, now, paymentPlan: "FULL" })).toThrow();
  });

  it("refuses to invent a child price when none is configured", () => {
    expect(() => quote({ rule: { ...rule, childPricePaise: null } })).toThrow(BookingError);
    expect(quote({ rule: { ...rule, childPricePaise: null }, children: 0 }).totalAmountPaise).toBe(2_500_000);
  });

  it("takes the payment terms from the policy, not hard-coded values", () => {
    const custom = { ...payment, advancePaymentPercent: 25, balanceDueDaysBeforeDeparture: 10, fullPaymentRequiredWithinDays: 12 };
    const result = quote({ paymentPlan: "ADVANCE", payment: custom });
    expect(result.initialAmountDuePaise).toBe(825_000);
    expect(result.balanceDueAt?.toISOString()).toBe("2026-12-22T01:30:00.000Z");
    const departureIn10Days = new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000);
    expect(() => quote({ paymentPlan: "ADVANCE", payment: custom, departureAt: departureIn10Days })).toThrow("full payment is required");
  });

  it("refuses a payment option the policy switches off", () => {
    expect(() => quote({ paymentPlan: "ADVANCE", payment: { ...payment, advancePaymentEnabled: false } }))
      .toThrow(expect.objectContaining({ code: "PAYMENT_PLAN_NOT_AVAILABLE" }));
    expect(() => quote({ paymentPlan: "FULL", payment: { ...payment, fullPaymentEnabled: false } }))
      .toThrow(expect.objectContaining({ code: "PAYMENT_PLAN_NOT_AVAILABLE" }));
  });
});
