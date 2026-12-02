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
 * so advance + balance always equals the total exactly. The database function
 * `create_customer_booking` applies the identical rule and rejects any mismatch.
 */

export type PaymentPlan = "FULL" | "ADVANCE";

/** Active pricing rule, read from `package_pricing_rules` by trusted server code. */
export type PricingRule = {
  id: string;
  adultPricePaise: number;
  childPricePaise: number | null;
  advancePaymentPercent: number;
  fullPaymentWindowDays: number;
  holdDurationMinutes: number;
};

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
 * Instant from which the full amount must be paid upfront: `fullPaymentWindowDays`
 * whole days before departure. Asia/Kolkata has no daylight saving, so this is
 * the same instant whether counted in IST calendar days or 24-hour periods.
 */
export function getBalanceDueAt(departureAt: Date, fullPaymentWindowDays: number): Date {
  return new Date(departureAt.getTime() - fullPaymentWindowDays * DAY_MS);
}

export function isAdvancePaymentAvailable(departureAt: Date, now: Date, fullPaymentWindowDays: number) {
  return now.getTime() < getBalanceDueAt(departureAt, fullPaymentWindowDays).getTime();
}

export function calculateBookingQuote(input: {
  rule: PricingRule;
  adults: number;
  children: number;
  departureAt: Date;
  now: Date;
  paymentPlan: PaymentPlan;
}): BookingQuote {
  const { rule, adults, children, departureAt, now, paymentPlan } = input;

  if (children > 0 && rule.childPricePaise === null) {
    throw new BookingError("PRICING_UNAVAILABLE");
  }

  const total =
    BigInt(adults) * toPaise(rule.adultPricePaise, "Adult price")
    + BigInt(children) * toPaise(rule.childPricePaise ?? 0, "Child price");
  const totalAmountPaise = fromPaise(total);

  if (paymentPlan === "FULL") {
    return {
      paymentPlan,
      totalAmountPaise,
      initialAmountDuePaise: totalAmountPaise,
      balanceAmountDuePaise: 0,
      balanceDueAt: null,
    };
  }

  if (!isAdvancePaymentAvailable(departureAt, now, rule.fullPaymentWindowDays)) {
    throw new BookingError("ADVANCE_NOT_AVAILABLE");
  }

  const initialAmountDuePaise = calculateAdvancePaise(totalAmountPaise, rule.advancePaymentPercent);
  return {
    paymentPlan,
    totalAmountPaise,
    initialAmountDuePaise,
    balanceAmountDuePaise: totalAmountPaise - initialAmountDuePaise,
    balanceDueAt: getBalanceDueAt(departureAt, rule.fullPaymentWindowDays),
  };
}
