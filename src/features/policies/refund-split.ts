export type RefundablePayment = { id: string; status: string; amountPaise: number };
export type RecordedRefund = { paymentId: string; status: string; amountPaise: number };

/** Captured payments with the money still refundable on each (pending refunds count as used). */
export function refundablePayments<T extends RefundablePayment>(payments: T[], refunds: RecordedRefund[]) {
  return payments.filter((payment) => payment.status === "CAPTURED").flatMap((payment) => {
    const used = refunds
      .filter((refund) => refund.paymentId === payment.id && refund.status !== "FAILED")
      .reduce((sum, refund) => sum + refund.amountPaise, 0);
    const availablePaise = payment.amountPaise - used;
    return availablePaise > 0 ? [{ ...payment, availablePaise }] : [];
  });
}

/**
 * Preview of how a refund will be divided. Mirrors `admin_create_split_refund`, which decides:
 * the payment with the most left goes first, so a refund that fits in one payment is not split.
 * Null when the payments cannot cover the amount.
 */
export function planRefundSplit<T extends { availablePaise: number }>(payments: T[], amountPaise: number) {
  const parts: { payment: T; amountPaise: number }[] = [];
  let remaining = amountPaise;
  for (const payment of [...payments].sort((a, b) => b.availablePaise - a.availablePaise)) {
    if (remaining <= 0) break;
    const part = Math.min(remaining, payment.availablePaise);
    parts.push({ payment, amountPaise: part });
    remaining -= part;
  }
  return remaining > 0 ? null : parts;
}
