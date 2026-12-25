import { describe, expect, it } from "vitest";
import { planRefundSplit, refundablePayments } from "@/features/policies/refund-split";

const advance = { id: "advance", status: "CAPTURED", amountPaise: 36_000 };
const balance = { id: "balance", status: "CAPTURED", amountPaise: 84_000 };
const amounts = (plan: ReturnType<typeof planRefundSplit<{ id: string; availablePaise: number }>>) =>
  plan?.map((part) => [part.payment.id, part.amountPaise]) ?? null;

describe("refund split", () => {
  it("splits a refund that is larger than either payment", () => {
    expect(amounts(planRefundSplit(refundablePayments([advance, balance], []), 90_000))).toEqual([["balance", 84_000], ["advance", 6_000]]);
  });

  it("keeps a refund whole when one payment covers it", () => {
    expect(amounts(planRefundSplit(refundablePayments([advance, balance], []), 60_000))).toEqual([["balance", 60_000]]);
  });

  it("counts recorded refunds but not failed ones, and skips uncaptured payments", () => {
    const payments = refundablePayments([advance, balance, { id: "failed", status: "FAILED", amountPaise: 500_000 }], [
      { paymentId: "balance", status: "PENDING", amountPaise: 84_000 },
      { paymentId: "advance", status: "FAILED", amountPaise: 6_000 },
    ]);
    expect(payments.map((payment) => [payment.id, payment.availablePaise])).toEqual([["advance", 36_000]]);
    expect(amounts(planRefundSplit(payments, 6_000))).toEqual([["advance", 6_000]]);
  });

  it("returns null when the payments cannot cover the refund", () => {
    expect(planRefundSplit(refundablePayments([advance], []), 36_001)).toBeNull();
  });
});
