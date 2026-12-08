import { z } from "zod";

/**
 * Shared, framework-free policy logic: types matching the database's published policy
 * document (public.policy_document), draft form parsing, and readable error messages.
 * Safe to import from server and client code.
 */

export type PolicyScope = "GLOBAL" | "PACKAGE" | "DEPARTURE";
export type PolicyStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";
export type CancellationOutcome = "REFUND_PERCENT" | "MANUAL_REVIEW";

export type CancellationTier = {
  minDaysBeforeDeparture: number;
  maxDaysBeforeDeparture: number | null;
  outcome: CancellationOutcome;
  refundPercent: number | null;
};

export type PaymentPolicy = {
  fullPaymentEnabled: boolean;
  advancePaymentEnabled: boolean;
  advancePaymentPercent: number;
  balanceDueDaysBeforeDeparture: number;
  fullPaymentRequiredWithinDays: number;
  holdDurationMinutes: number;
  holdExpiryBehavior?: string;
  paymentTimeoutBehavior?: string;
  currency?: string;
  businessTimezone?: string;
};

export type RefundPolicy = {
  adminApprovalRequired: boolean;
  processingTargetBusinessDays: number | null;
  preferOriginalPaymentMethod: boolean;
  companyCancellationFullRefundOption: boolean;
  companyCancellationAlternativeOfferAllowed: boolean;
  customerNotes: string | null;
};

/** Same shape as the JSON the database freezes into a version when it is published. */
export type PolicyDocument = {
  policyVersionId: string;
  scope: PolicyScope;
  versionNumber: number;
  title: string;
  effectiveFrom: string | null;
  additionalTerms: string | null;
  payment: PaymentPolicy;
  cancellation: { tiers: CancellationTier[] };
  refund: RefundPolicy;
};

export const ZERO_UUID = "00000000-0000-0000-0000-000000000000";

/** "30 days or more", "15–29 days", "0–6 days", "On the departure day". */
export function describeWindow(tier: Pick<CancellationTier, "minDaysBeforeDeparture" | "maxDaysBeforeDeparture">) {
  const { minDaysBeforeDeparture: min, maxDaysBeforeDeparture: max } = tier;
  if (max === null) return `${min} days or more before departure`;
  if (min === max) return min === 0 ? "On the departure day" : `${min} day${min === 1 ? "" : "s"} before departure`;
  return `${min}–${max} days before departure`;
}

/** Mirrors public.policy_validation_errors for instant feedback; the database check is authoritative. */
export function cancellationTierErrors(tiers: CancellationTier[]): string[] {
  if (tiers.length === 0) return ["Add at least one cancellation window."];
  const sorted = [...tiers].sort((a, b) => a.minDaysBeforeDeparture - b.minDaysBeforeDeparture);
  let expected = 0;
  for (let index = 0; index < sorted.length; index += 1) {
    const tier = sorted[index];
    if (tier.minDaysBeforeDeparture !== expected || (index > 0 && sorted[index - 1].maxDaysBeforeDeparture === null)) {
      return [`Cancellation windows must start at 0 days and follow on with no gaps or overlaps (expected a window starting at ${expected} days).`];
    }
    if (tier.maxDaysBeforeDeparture === null) expected = Number.POSITIVE_INFINITY;
    else expected = tier.maxDaysBeforeDeparture + 1;
  }
  if (sorted[sorted.length - 1].maxDaysBeforeDeparture !== null) {
    return ['The last cancellation window must have no upper limit (for example "30 days or more").'];
  }
  return [];
}

const wholeNumber = (min: number, max: number) => z.number().int().min(min).max(max);

const tierSchema = z
  .object({
    minDaysBeforeDeparture: wholeNumber(0, 3650),
    maxDaysBeforeDeparture: wholeNumber(0, 3650).nullable(),
    outcome: z.enum(["REFUND_PERCENT", "MANUAL_REVIEW"]),
    refundPercent: wholeNumber(0, 100).nullable(),
  })
  .refine((tier) => tier.maxDaysBeforeDeparture === null || tier.maxDaysBeforeDeparture >= tier.minDaysBeforeDeparture, {
    message: "A window's last day must not be before its first day.",
  })
  .refine((tier) => (tier.outcome === "REFUND_PERCENT") === (tier.refundPercent !== null), {
    message: "Give a refund percentage, or choose manual review (which has no percentage).",
  });

/** Draft edits, in the exact shape public.admin_update_policy_draft expects. */
export const draftChangesSchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    changeSummary: z.string().trim().max(4000),
    additionalTerms: z.string().trim().max(20000),
    payment: z.object({
      fullPaymentEnabled: z.boolean(),
      advancePaymentEnabled: z.boolean(),
      advancePaymentPercent: wholeNumber(1, 99),
      balanceDueDaysBeforeDeparture: wholeNumber(0, 365),
      fullPaymentRequiredWithinDays: wholeNumber(0, 365),
      holdDurationMinutes: wholeNumber(1, 60),
    }),
    refund: z.object({
      processingTargetBusinessDays: wholeNumber(1, 90).nullable(),
      companyCancellationAlternativeOfferAllowed: z.boolean(),
      customerNotes: z.string().trim().max(4000),
    }),
    cancellationTiers: z.array(tierSchema).max(20),
  })
  .refine((draft) => draft.payment.fullPaymentEnabled || draft.payment.advancePaymentEnabled, {
    message: "Allow at least one way to pay (full payment or advance).",
  })
  .refine((draft) => draft.payment.fullPaymentRequiredWithinDays >= draft.payment.balanceDueDaysBeforeDeparture, {
    message: "The balance due date cannot be closer to departure than the full-payment window.",
  });

export type DraftChanges = z.infer<typeof draftChangesSchema>;

function readInteger(value: FormDataEntryValue | null): number | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  return /^\d{1,5}$/.test(value.trim()) ? Number(value.trim()) : Number.NaN;
}

/** Reads the draft editor form. Returns readable errors instead of throwing. */
export function parseDraftForm(formData: FormData):
  | { ok: true; changes: DraftChanges }
  | { ok: false; errors: string[] } {
  let tiers: unknown;
  try {
    tiers = JSON.parse(String(formData.get("cancellationTiers") ?? "[]"));
  } catch {
    return { ok: false, errors: ["The cancellation windows could not be read. Reload the page and try again."] };
  }
  const result = draftChangesSchema.safeParse({
    title: formData.get("title") ?? "",
    changeSummary: formData.get("changeSummary") ?? "",
    additionalTerms: formData.get("additionalTerms") ?? "",
    payment: {
      fullPaymentEnabled: formData.get("fullPaymentEnabled") === "on",
      advancePaymentEnabled: formData.get("advancePaymentEnabled") === "on",
      advancePaymentPercent: readInteger(formData.get("advancePaymentPercent")),
      balanceDueDaysBeforeDeparture: readInteger(formData.get("balanceDueDaysBeforeDeparture")),
      fullPaymentRequiredWithinDays: readInteger(formData.get("fullPaymentRequiredWithinDays")),
      holdDurationMinutes: readInteger(formData.get("holdDurationMinutes")),
    },
    refund: {
      processingTargetBusinessDays: readInteger(formData.get("processingTargetBusinessDays")),
      companyCancellationAlternativeOfferAllowed: formData.get("companyCancellationAlternativeOfferAllowed") === "on",
      customerNotes: formData.get("customerNotes") ?? "",
    },
    cancellationTiers: tiers,
  });
  if (!result.success) {
    return { ok: false, errors: [...new Set(result.error.issues.map(issueMessage))] };
  }
  return { ok: true, changes: result.data };
}

const fieldLabels: Record<string, string> = {
  title: "Title",
  changeSummary: "Change summary",
  additionalTerms: "Additional terms",
  advancePaymentPercent: "Advance percentage (1–99)",
  balanceDueDaysBeforeDeparture: "Balance due (days before departure, 0–365)",
  fullPaymentRequiredWithinDays: "Full payment window (days, 0–365)",
  holdDurationMinutes: "Seat hold (1–60 minutes)",
  processingTargetBusinessDays: "Refund processing estimate (1–90 business days, or empty)",
  customerNotes: "Refund notes",
  cancellationTiers: "Cancellation windows",
};

function issueMessage(issue: z.core.$ZodIssue): string {
  if (issue.code === "custom") return issue.message;
  const field = [...issue.path].reverse().find((part) => typeof part === "string" && part in fieldLabels);
  return field ? `${fieldLabels[field as string]}: please check this value.` : "Please check the highlighted values.";
}

/**
 * Turns a `datetime-local` value entered in India time ("2027-01-01T09:30") into an ISO
 * timestamp. Empty means "now" (null). Invalid input returns undefined.
 */
export function parseIstDateTimeLocal(value: FormDataEntryValue | null): string | null | undefined {
  if (typeof value !== "string" || value.trim() === "") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return undefined;
  const date = new Date(`${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:00+05:30`);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** "3000" or "3000.50" rupees → integer paise. Anything else → null. */
export function parseRupeesToPaise(value: FormDataEntryValue | null): number | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(value.trim().replace(/,/g, ""));
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

/** Plain-language messages for the database's SST_* error codes. */
const policyErrorMessages: Record<string, string> = {
  SST_FORBIDDEN: "Your admin role does not allow this action.",
  SST_POLICY_NOT_FOUND: "That policy version was not found.",
  SST_POLICY_IMMUTABLE: "Published and archived versions cannot be changed. Create a new draft instead.",
  SST_POLICY_INCOMPLETE: "This draft is not ready to publish.",
  SST_POLICY_OVERLAP: "Another version for the same scope is already scheduled to start at or after this time. Archive it first or choose a later start.",
  SST_POLICY_BACKDATED: "The start time cannot be in the past.",
  SST_APPROVAL_NOTE_REQUIRED: "Write an approval note (at least 10 characters) saying who approved these terms and when.",
  SST_REASON_REQUIRED: "Please give a reason.",
  SST_INVALID_REQUEST: "Some values are not valid. Please check the form.",
  SST_ALREADY_DECIDED: "This request has already been decided.",
  SST_INVALID_REFUND_AMOUNT: "Enter a refund amount between ₹0 and the amount the customer paid.",
  SST_COMPANY_CANCELLATION_REQUIRES_FULL_REFUND: "When the company cancels, the customer must get back everything they paid.",
  SST_CANCELLATION_NOT_FOUND: "That cancellation request was not found.",
  SST_CANCELLATION_NOT_AVAILABLE: "Only confirmed (paid) bookings can be cancelled this way.",
  SST_CANCELLATION_ALREADY_REQUESTED: "This booking already has an open cancellation request.",
  SST_ALTERNATIVE_NOT_AVAILABLE: "The alternative departure is not open for booking, or alternatives are not allowed by this booking's policy.",
  SST_DECISION_NOT_AVAILABLE: "There is no customer decision waiting for this request.",
  SST_BOOKING_NOT_FOUND: "That booking was not found.",
  SST_REFUND_NOT_APPROVED: "A refund can only be recorded after the cancellation is approved with a refund amount.",
  SST_PAYMENT_NOT_REFUNDABLE: "That payment is not a captured payment of this booking.",
  SST_REFUND_EXCEEDS_APPROVED: "This would refund more than the approved amount (a refund may already be recorded).",
  SST_REFUND_EXCEEDS_PAYMENT: "This would refund more than the payment.",
  SST_REFUND_NOT_FOUND: "That refund was not found.",
  SST_REFUND_ALREADY_FINAL: "This refund is already marked as refunded or failed.",
  SST_PROVIDER_REFERENCE_REQUIRED: "Enter the payment provider's refund reference.",
};

export function policyErrorMessage(databaseMessage: string | undefined | null): string {
  const message = databaseMessage ?? "";
  const code = /SST_[A-Z_]+/.exec(message)?.[0];
  if (!code || !(code in policyErrorMessages)) return "Something went wrong. Nothing was changed. Please try again.";
  if (code === "SST_POLICY_INCOMPLETE") {
    const details = message.split("SST_POLICY_INCOMPLETE:")[1]?.trim();
    return details ? `${policyErrorMessages[code]} ${details}` : policyErrorMessages[code];
  }
  return policyErrorMessages[code];
}

export type ActionState = { status: "idle" | "success" | "error"; message: string; errors?: string[] };
export const idleActionState: ActionState = { status: "idle", message: "" };
