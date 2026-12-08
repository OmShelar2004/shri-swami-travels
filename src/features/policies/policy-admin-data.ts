import type { SupabaseClient } from "@supabase/supabase-js";
import type { CancellationTier, PaymentPolicy, PolicyDocument, PolicyScope, PolicyStatus, RefundPolicy } from "./policy-model";

/**
 * Server-only reads for the admin policy screens. Always called with the admin's own
 * session client, so Row Level Security (admins only) applies to every query.
 */

type One<T> = T | T[] | null;
const one = <T,>(value: One<T>): T | null => (Array.isArray(value) ? value[0] ?? null : value);

export type PolicyVersionSummary = {
  id: string;
  scope: PolicyScope;
  scopeLabel: string;
  versionNumber: number;
  status: PolicyStatus;
  title: string;
  effectiveFrom: string | null;
  effectiveUntil: string | null;
  publishedAt: string | null;
  createdAt: string;
  inForceNow: boolean;
};

export type PolicyVersionDetail = PolicyVersionSummary & {
  packageId: string | null;
  departureId: string | null;
  changeSummary: string;
  additionalTerms: string | null;
  approvalNote: string | null;
  documentSha256: string | null;
  basedOnVersionId: string | null;
  archivedAt: string | null;
  payment: PaymentPolicy;
  refund: RefundPolicy;
  tiers: CancellationTier[];
  document: PolicyDocument;
  validationErrors: string[];
  changeLog: { action: string; actorId: string | null; details: Record<string, unknown>; createdAt: string }[];
};

type ScopeJoin = {
  scope: PolicyScope;
  tour_packages?: One<{ title: string }>;
  package_departures?: One<{ departure_at: string; tour_packages: One<{ title: string }> }>;
};

const istDate = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" });

function scopeLabel(row: ScopeJoin) {
  if (row.scope === "GLOBAL") return "All bookings (global default)";
  if (row.scope === "PACKAGE") return `Package: ${one(row.tour_packages ?? null)?.title ?? "unknown package"}`;
  const departure = one(row.package_departures ?? null);
  const title = one(departure?.tour_packages ?? null)?.title ?? "unknown package";
  return `Departure: ${title}, ${departure ? istDate.format(new Date(departure.departure_at)) : "unknown date"}`;
}

function isInForce(status: PolicyStatus, from: string | null, until: string | null, now: Date) {
  return status === "PUBLISHED" && from !== null && new Date(from) <= now && (until === null || new Date(until) > now);
}

const SUMMARY_COLUMNS =
  "id, scope, package_id, departure_id, version_number, status, title, effective_from, effective_until, published_at, created_at, "
  + "tour_packages(title), package_departures(departure_at, tour_packages(title))";

type SummaryRow = ScopeJoin & {
  id: string;
  package_id: string | null;
  departure_id: string | null;
  version_number: number;
  status: PolicyStatus;
  title: string;
  effective_from: string | null;
  effective_until: string | null;
  published_at: string | null;
  created_at: string;
};

function toSummary(row: SummaryRow, now: Date): PolicyVersionSummary {
  return {
    id: row.id,
    scope: row.scope,
    scopeLabel: scopeLabel(row),
    versionNumber: row.version_number,
    status: row.status,
    title: row.title,
    effectiveFrom: row.effective_from,
    effectiveUntil: row.effective_until,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    inForceNow: isInForce(row.status, row.effective_from, row.effective_until, now),
  };
}

export async function listPolicyVersions(supabase: SupabaseClient, now = new Date()): Promise<PolicyVersionSummary[]> {
  const { data, error } = await supabase.from("policy_versions").select(SUMMARY_COLUMNS)
    .order("scope").order("version_number", { ascending: false }).limit(300);
  if (error) throw new Error("Policy versions could not be loaded.");
  return ((data ?? []) as unknown as SummaryRow[]).map((row) => toSummary(row, now));
}

type DetailRow = SummaryRow & {
  change_summary: string;
  additional_terms: string | null;
  approval_note: string | null;
  document_sha256: string | null;
  published_document: PolicyDocument | null;
  based_on_version_id: string | null;
  archived_at: string | null;
  payment_policy_rules: One<{
    full_payment_enabled: boolean; advance_payment_enabled: boolean; advance_payment_percent: number;
    balance_due_days_before_departure: number; full_payment_required_within_days: number; hold_duration_minutes: number;
  }>;
  refund_policy_rules: One<{
    admin_approval_required: boolean; processing_target_business_days: number | null; prefer_original_payment_method: boolean;
    company_cancellation_full_refund_option: boolean; company_cancellation_alternative_offer_allowed: boolean; customer_notes: string | null;
  }>;
  cancellation_policy_rules: { min_days_before_departure: number; max_days_before_departure: number | null;
    outcome: CancellationTier["outcome"]; refund_percent: number | null }[] | null;
  policy_change_logs: { action: string; actor_id: string | null; details: Record<string, unknown>; created_at: string }[] | null;
};

export async function getPolicyVersion(supabase: SupabaseClient, id: string, now = new Date()): Promise<PolicyVersionDetail | null> {
  const { data, error } = await supabase.from("policy_versions")
    .select(`${SUMMARY_COLUMNS}, change_summary, additional_terms, approval_note, document_sha256, published_document, `
      + "based_on_version_id, archived_at, payment_policy_rules(*), refund_policy_rules(*), cancellation_policy_rules(*), "
      + "policy_change_logs(action, actor_id, details, created_at)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Policy version could not be loaded.");
  if (!data) return null;
  const row = data as unknown as DetailRow;
  const paymentRow = one(row.payment_policy_rules);
  const refundRow = one(row.refund_policy_rules);
  if (!paymentRow || !refundRow) throw new Error("Policy version is missing its rules.");

  const payment: PaymentPolicy = {
    fullPaymentEnabled: paymentRow.full_payment_enabled,
    advancePaymentEnabled: paymentRow.advance_payment_enabled,
    advancePaymentPercent: paymentRow.advance_payment_percent,
    balanceDueDaysBeforeDeparture: paymentRow.balance_due_days_before_departure,
    fullPaymentRequiredWithinDays: paymentRow.full_payment_required_within_days,
    holdDurationMinutes: paymentRow.hold_duration_minutes,
  };
  const refund: RefundPolicy = {
    adminApprovalRequired: refundRow.admin_approval_required,
    processingTargetBusinessDays: refundRow.processing_target_business_days,
    preferOriginalPaymentMethod: refundRow.prefer_original_payment_method,
    companyCancellationFullRefundOption: refundRow.company_cancellation_full_refund_option,
    companyCancellationAlternativeOfferAllowed: refundRow.company_cancellation_alternative_offer_allowed,
    customerNotes: refundRow.customer_notes,
  };
  const tiers: CancellationTier[] = (row.cancellation_policy_rules ?? [])
    .map((tier) => ({
      minDaysBeforeDeparture: tier.min_days_before_departure,
      maxDaysBeforeDeparture: tier.max_days_before_departure,
      outcome: tier.outcome,
      refundPercent: tier.refund_percent,
    }))
    .sort((a, b) => b.minDaysBeforeDeparture - a.minDaysBeforeDeparture);

  // Published versions are shown exactly as frozen; drafts are previewed from their current rules.
  const document: PolicyDocument = row.published_document ?? {
    policyVersionId: row.id,
    scope: row.scope,
    versionNumber: row.version_number,
    title: row.title,
    effectiveFrom: row.effective_from,
    additionalTerms: row.additional_terms,
    payment,
    cancellation: { tiers },
    refund,
  };

  let validationErrors: string[] = [];
  if (row.status === "DRAFT") {
    const { data: errors } = await supabase.rpc("policy_validation_errors", { p_version_id: row.id });
    validationErrors = Array.isArray(errors) ? (errors as string[]) : [];
  }

  return {
    ...toSummary(row, now),
    packageId: row.package_id,
    departureId: row.departure_id,
    changeSummary: row.change_summary,
    additionalTerms: row.additional_terms,
    approvalNote: row.approval_note,
    documentSha256: row.document_sha256,
    basedOnVersionId: row.based_on_version_id,
    archivedAt: row.archived_at,
    payment,
    refund,
    tiers,
    document,
    validationErrors,
    changeLog: (row.policy_change_logs ?? [])
      .map((entry) => ({ action: entry.action, actorId: entry.actor_id, details: entry.details, createdAt: entry.created_at }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  };
}

export type ScopeOptions = {
  packages: { id: string; title: string }[];
  departures: { id: string; label: string }[];
};

export async function listScopeOptions(supabase: SupabaseClient, now = new Date()): Promise<ScopeOptions> {
  const [packages, departures] = await Promise.all([
    supabase.from("tour_packages").select("id, title").is("archived_at", null).order("title").limit(500),
    supabase.from("package_departures").select("id, departure_at, tour_packages(title)")
      .gt("departure_at", now.toISOString()).order("departure_at").limit(500),
  ]);
  if (packages.error || departures.error) throw new Error("Packages could not be loaded.");
  return {
    packages: (packages.data ?? []) as { id: string; title: string }[],
    departures: ((departures.data ?? []) as unknown as { id: string; departure_at: string; tour_packages: One<{ title: string }> }[])
      .map((departure) => ({
        id: departure.id,
        label: `${one(departure.tour_packages)?.title ?? "Package"}, ${istDate.format(new Date(departure.departure_at))}`,
      })),
  };
}
