import type { PaymentPolicy } from "@/features/policies/policy-model";
import { BookingError } from "./booking-errors";

/**
 * Server-side booking price calculation.
 *
 * Money is always integer paise (INR). Internally the arithmetic uses BigInt so
 * no floating-point value is ever involved.
 *
 * Rounding rule (documented in docs/booking-architecture.md):
 *   advance = ceil(total × advancePercent ÷ 100) to the nearest paisa
 *   balance = total − advance
 * A customer may choose to pay more than the advance now (but less than the total); then
 * the amount paid now is their choice and the balance is the rest.
 * so advance + balance always equals the total exactly. The database function
 * `create_customer_booking` applies the identical rule and rejects any mismatch.
 *
 * Prices come from `package_pricing_rules`; the payment terms (which plans are allowed,
 * advance %, balance due date, full-payment window) come from the published booking policy.
 */

export type PaymentPlan = "FULL" | "ADVANCE";

/** Active pricing rule (prices only), read from `package_pricing_rules` by trusted server code. */
export type PricingRule = {
  id: string;
  adultPricePaise: number;
  childPricePaise: number | null;
};

/** The payment part of the published policy that applies to the departure. */
export type PaymentTerms = Pick<PaymentPolicy,
  "fullPaymentEnabled" | "advancePaymentEnabled" | "advancePaymentPercent" | "balanceDueDaysBeforeDeparture" | "fullPaymentRequiredWithinDays">;

export type BookingQuote = {
  paymentPlan: PaymentPlan;
  totalAmountPaise: number;
  initialAmountDuePaise: number;
  balanceAmountDuePaise: number;
  balanceDueAt: Date | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const ROUND_UP = BigInt(99);
const HUNDRED = BigInt(100);

function toPaise(value: number, label: string): bigint {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative whole number of paise.`);
  }
  return BigInt(value);
}

function fromPaise(value: bigint): number {
  const result = Number(value);
  if (!Number.isSafeInteger(result)) throw new Error("Amount exceeds the supported range.");
  return result;
}

/** Advance share of a total, rounded up to the next whole paisa. */
export function calculateAdvancePaise(totalPaise: number, advancePercent: number): number {
  if (!Number.isInteger(advancePercent) || advancePercent < 1 || advancePercent > 100) {
    throw new Error("Advance percentage must be a whole number from 1 to 100.");
  }
  const total = toPaise(totalPaise, "Total");
  return fromPaise((total * BigInt(advancePercent) + ROUND_UP) / HUNDRED);
}

/**
 * The instant `days` whole days before departure (balance due date, or the start of the
 * full-payment window). Asia/Kolkata has no daylight saving, so this is the same instant
 * whether counted in IST calendar days or 24-hour periods.
 */
export function getBalanceDueAt(departureAt: Date, days: number): Date {
  return new Date(departureAt.getTime() - days * DAY_MS);
}

/** Advance is offered only if the policy allows it and departure is outside the full-payment window. */
export function isAdvancePaymentAvailable(departureAt: Date, now: Date, payment: PaymentTerms) {
  return payment.advancePaymentEnabled
    && now.getTime() < getBalanceDueAt(departureAt, payment.fullPaymentRequiredWithinDays).getTime();
}

/** Full payment is always possible unless the policy switches it off. */
export function isFullPaymentAvailable(payment: PaymentTerms) {
  return payment.fullPaymentEnabled;
}

export function calculateBookingQuote(input: {
  rule: PricingRule;
  payment: PaymentTerms;
  adults: number;
  children: number;
  departureAt: Date;
  now: Date;
  paymentPlan: PaymentPlan;
  /** ADVANCE only: the customer chose to pay this much now (at least the advance, less than the total). */
  payNowPaise?: number;
}): BookingQuote {
  const { rule, payment, adults, children, departureAt, now, paymentPlan, payNowPaise } = input;

  if (children > 0 && rule.childPricePaise === null) {
    throw new BookingError("PRICING_UNAVAILABLE");
  }

  const total =
    BigInt(adults) * toPaise(rule.adultPricePaise, "Adult price")
    + BigInt(children) * toPaise(rule.childPricePaise ?? 0, "Child price");
  const totalAmountPaise = fromPaise(total);

  if (paymentPlan === "FULL") {
    if (!isFullPaymentAvailable(payment)) throw new BookingError("PAYMENT_PLAN_NOT_AVAILABLE");
    return {
      paymentPlan,
      totalAmountPaise,
      initialAmountDuePaise: totalAmountPaise,
      balanceAmountDuePaise: 0,
      balanceDueAt: null,
    };
  }

  if (!payment.advancePaymentEnabled) throw new BookingError("PAYMENT_PLAN_NOT_AVAILABLE");
  if (!isAdvancePaymentAvailable(departureAt, now, payment)) throw new BookingError("ADVANCE_NOT_AVAILABLE");

  const minimumAdvancePaise = calculateAdvancePaise(totalAmountPaise, payment.advancePaymentPercent);
  if (payNowPaise !== undefined && (!Number.isSafeInteger(payNowPaise) || payNowPaise < minimumAdvancePaise || payNowPaise >= totalAmountPaise)) {
    throw new BookingError("INVALID_PAYMENT_AMOUNT");
  }
  const initialAmountDuePaise = payNowPaise ?? minimumAdvancePaise;
  return {
    paymentPlan,
    totalAmountPaise,
    initialAmountDuePaise,
    balanceAmountDuePaise: totalAmountPaise - initialAmountDuePaise,
    balanceDueAt: getBalanceDueAt(departureAt, payment.balanceDueDaysBeforeDeparture),
  };
}
