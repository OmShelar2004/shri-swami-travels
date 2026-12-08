import type { PaymentTerms } from "@/features/bookings/pricing";
import type { PolicyDocument } from "@/features/policies/policy-model";

/** Test-only policy values (the approved payment defaults). Not customer-facing terms. */
export const TEST_POLICY_ID = "cccccccc-0000-4000-8000-000000000001";

export const testPayment: PaymentTerms & { holdDurationMinutes: number } = {
  fullPaymentEnabled: true,
  advancePaymentEnabled: true,
  advancePaymentPercent: 30,
  balanceDueDaysBeforeDeparture: 7,
  fullPaymentRequiredWithinDays: 7,
  holdDurationMinutes: 10,
};

export const testPolicyDocument: PolicyDocument = {
  policyVersionId: TEST_POLICY_ID,
  scope: "GLOBAL",
  versionNumber: 1,
  title: "Test policy",
  effectiveFrom: "2026-11-01T00:00:00.000Z",
  additionalTerms: null,
  payment: testPayment,
  cancellation: {
    tiers: [
      { minDaysBeforeDeparture: 30, maxDaysBeforeDeparture: null, outcome: "REFUND_PERCENT", refundPercent: 80 },
      { minDaysBeforeDeparture: 0, maxDaysBeforeDeparture: 29, outcome: "MANUAL_REVIEW", refundPercent: null },
    ],
  },
  refund: {
    adminApprovalRequired: true,
    processingTargetBusinessDays: null,
    preferOriginalPaymentMethod: true,
    companyCancellationFullRefundOption: true,
    companyCancellationAlternativeOfferAllowed: true,
    customerNotes: null,
  },
};
