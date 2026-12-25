import type { SupabaseClient } from "@supabase/supabase-js";

/** Server-only reads for the admin cancellation and refund screens (admin session client, RLS applies). */

type One<T> = T | T[] | null;
const one = <T,>(value: One<T>): T | null => (Array.isArray(value) ? value[0] ?? null : value);

export type CancellationStatus = "REQUESTED" | "AWAITING_CUSTOMER_DECISION" | "APPROVED" | "REJECTED" | "PROCESSING" | "COMPLETED" | "FAILED";

export const cancellationStatusLabels: Record<string, string> = {
  REQUESTED: "Waiting for decision",
  AWAITING_CUSTOMER_DECISION: "Waiting for customer's choice",
  APPROVED: "Approved, refund to record",
  PROCESSING: "Refund in progress",
  COMPLETED: "Completed",
  REJECTED: "Rejected",
  FAILED: "Failed",
};

export type CancellationSummary = {
  id: string;
  status: CancellationStatus;
  initiatedBy: "CUSTOMER" | "COMPANY";
  receivedAt: string;
  bookingReference: string | null;
  customerName: string | null;
  requiresManualReview: boolean;
  proposedRefundPaise: number | null;
  approvedRefundPaise: number | null;
};

const LIST_COLUMNS = "id, status, initiated_by, request_received_at, requires_manual_review, proposed_refund_amount_paise, "
  + "approved_refund_amount_paise, bookings(booking_code, full_name)";

type ListRow = {
  id: string; status: CancellationStatus; initiated_by: "CUSTOMER" | "COMPANY"; request_received_at: string;
  requires_manual_review: boolean; proposed_refund_amount_paise: number | null; approved_refund_amount_paise: number | null;
  bookings: One<{ booking_code: string; full_name: string }>;
};

const toNumber = (value: number | string | null) => (value === null ? null : Number(value));

function toSummary(row: ListRow): CancellationSummary {
  const booking = one(row.bookings);
  return {
    id: row.id,
    status: row.status,
    initiatedBy: row.initiated_by,
    receivedAt: row.request_received_at,
    bookingReference: booking?.booking_code ?? null,
    customerName: booking?.full_name ?? null,
    requiresManualReview: row.requires_manual_review,
    proposedRefundPaise: toNumber(row.proposed_refund_amount_paise),
    approvedRefundPaise: toNumber(row.approved_refund_amount_paise),
  };
}

export async function listCancellationRequests(supabase: SupabaseClient): Promise<CancellationSummary[]> {
  const { data, error } = await supabase.from("cancellation_requests").select(LIST_COLUMNS)
    .order("request_received_at", { ascending: false }).limit(200);
  if (error) throw new Error("Cancellation requests could not be loaded.");
  return ((data ?? []) as unknown as ListRow[]).map(toSummary);
}

export type CancellationDetail = CancellationSummary & {
  bookingId: string;
  bookingStatus: string;
  amountPaidPaise: number;
  totalAmountPaise: number;
  packageTitle: string | null;
  departureAt: string | null;
  requestReason: string;
  calculation: { outcome?: string; reason?: string; explanation?: string; daysBeforeDeparture?: number; refundPercent?: number | null };
  policyVersionId: string | null;
  reviewReason: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
  customerDecision: string | null;
  customerDecisionNote: string | null;
  customerDecidedAt: string | null;
  alternativeDeparture: string | null;
  payments: { id: string; status: string; amountPaise: number; providerPaymentId: string | null; capturedAt: string | null }[];
  refunds: { id: string; paymentId: string; status: string; amountPaise: number; providerRefundId: string | null; failureReason: string | null; createdAt: string; completedAt: string | null }[];
};

type DetailRow = Omit<ListRow, "bookings"> & {
  booking_id: string; request_reason: string; calculation: CancellationDetail["calculation"]; policy_version_id: string | null;
  review_reason: string | null; reviewed_at: string | null; reviewed_by: string | null; customer_decision: string | null;
  customer_decision_note: string | null; customer_decided_at: string | null;
  package_departures: One<{ departure_at: string; tour_packages: One<{ title: string }> }>;
  bookings: One<{ booking_code: string; full_name: string; status: string; amount_paid_paise: number; total_amount_paise: number;
    package_snapshot: { title?: string } | null; departure_snapshot: { departureAt?: string } | null }>;
};

const istDate = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" });

export async function getCancellationRequest(supabase: SupabaseClient, id: string): Promise<CancellationDetail | null> {
  const { data, error } = await supabase.from("cancellation_requests")
    .select("id, status, initiated_by, request_received_at, requires_manual_review, proposed_refund_amount_paise, "
      + "approved_refund_amount_paise, booking_id, request_reason, calculation, policy_version_id, review_reason, reviewed_at, "
      + "reviewed_by, customer_decision, customer_decision_note, customer_decided_at, "
      + "bookings(booking_code, full_name, status, amount_paid_paise, total_amount_paise, package_snapshot, departure_snapshot), "
      + "package_departures(departure_at, tour_packages(title))")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Cancellation request could not be loaded.");
  if (!data) return null;
  const row = data as unknown as DetailRow;
  const booking = one(row.bookings);
  const alternative = one(row.package_departures);

  const [payments, refunds] = await Promise.all([
    supabase.from("payments").select("id, status, amount_paise, provider_payment_id, captured_at")
      .eq("booking_id", row.booking_id).order("created_at"),
    supabase.from("refunds").select("id, payment_id, status, amount_paise, provider_refund_id, failure_reason, created_at, completed_at")
      .eq("cancellation_request_id", row.id).order("created_at"),
  ]);
  if (payments.error || refunds.error) throw new Error("Payments could not be loaded.");

  return {
    ...toSummary(row),
    bookingId: row.booking_id,
    bookingStatus: booking?.status ?? "UNKNOWN",
    amountPaidPaise: Number(booking?.amount_paid_paise ?? 0),
    totalAmountPaise: Number(booking?.total_amount_paise ?? 0),
    packageTitle: booking?.package_snapshot?.title ?? null,
    departureAt: booking?.departure_snapshot?.departureAt ?? null,
    requestReason: row.request_reason,
    calculation: row.calculation ?? {},
    policyVersionId: row.policy_version_id,
    reviewReason: row.review_reason,
    reviewedAt: row.reviewed_at,
    reviewedBy: row.reviewed_by,
    customerDecision: row.customer_decision,
    customerDecisionNote: row.customer_decision_note,
    customerDecidedAt: row.customer_decided_at,
    alternativeDeparture: alternative
      ? `${one(alternative.tour_packages)?.title ?? "Package"}, ${istDate.format(new Date(alternative.departure_at))}`
      : null,
    payments: (payments.data ?? []).map((payment) => ({
      id: payment.id, status: payment.status, amountPaise: Number(payment.amount_paise),
      providerPaymentId: payment.provider_payment_id, capturedAt: payment.captured_at,
    })),
    refunds: (refunds.data ?? []).map((refund) => ({
      id: refund.id, paymentId: refund.payment_id, status: refund.status, amountPaise: Number(refund.amount_paise), providerRefundId: refund.provider_refund_id,
      failureReason: refund.failure_reason, createdAt: refund.created_at, completedAt: refund.completed_at,
    })),
  };
}
