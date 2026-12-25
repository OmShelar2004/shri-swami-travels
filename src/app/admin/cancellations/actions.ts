"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdminAction, type AdminRole, type AdminSession } from "@/features/admin/admin-session";
import { BOOKING_REFERENCE_PATTERN } from "@/features/bookings/booking-service";
import { parseRupeesToPaise, policyErrorMessage, type ActionState } from "@/features/policies/policy-model";

/**
 * Cancellation and refund admin actions. Approving or rejecting (and company cancellations) need an
 * OWNER; recording refund processing needs any admin. The database re-checks roles and amounts.
 */

const uuid = z.uuid();
const failed = (message: string): ActionState => ({ status: "error", message });
const text = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();

async function adminOrNull(role: AdminRole = "STAFF"): Promise<AdminSession | null> {
  try {
    return await requireAdminAction(role);
  } catch {
    return null;
  }
}

function done(requestId: string, message: string): ActionState {
  revalidatePath(`/admin/cancellations/${requestId}`);
  revalidatePath("/admin/cancellations");
  return { status: "success", message };
}

export async function decideCancellationAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const session = await adminOrNull("OWNER");
  if (!session) return failed("Only an owner admin can approve or reject cancellations.");
  const requestId = uuid.safeParse(formData.get("requestId"));
  if (!requestId.success) return failed("This request could not be identified. Reload the page.");
  const decision = formData.get("decision");
  if (decision !== "approve" && decision !== "reject") return failed("Choose approve or reject.");
  const amount = decision === "approve" ? parseRupeesToPaise(formData.get("refundRupees")) : null;
  if (decision === "approve" && amount === null) return failed("Enter the approved refund in rupees, e.g. 4500 or 4500.50 (0 for no refund).");

  const { error } = await session.supabase.rpc("admin_decide_cancellation", {
    p_request_id: requestId.data,
    p_approve: decision === "approve",
    p_approved_refund_paise: amount,
    p_reason: text(formData, "reason"),
  });
  if (error) return failed(policyErrorMessage(error.message));
  return done(requestId.data, decision === "approve"
    ? "Cancellation approved. The booking is cancelled and its seats are free. Record the refund below when it is processed."
    : "Cancellation rejected. The booking is back to its previous status.");
}

export async function recordCustomerDecisionAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const session = await adminOrNull();
  if (!session) return failed(policyErrorMessage("SST_FORBIDDEN"));
  const requestId = uuid.safeParse(formData.get("requestId"));
  if (!requestId.success) return failed("This request could not be identified. Reload the page.");
  const decision = formData.get("decision");
  if (decision !== "FULL_REFUND" && decision !== "ACCEPT_ALTERNATIVE") return failed("Choose what the customer decided.");

  const { error } = await session.supabase.rpc("record_company_cancellation_decision", {
    p_request_id: requestId.data,
    p_decision: decision,
    p_note: text(formData, "note"),
  });
  if (error) return failed(policyErrorMessage(error.message));
  return done(requestId.data, decision === "FULL_REFUND"
    ? "Recorded: the customer wants a full refund. An owner now approves it."
    : "Recorded: the customer accepted the alternative. Move the booking to the new departure.");
}

export async function startCompanyCancellationAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const session = await adminOrNull("OWNER");
  if (!session) return failed("Only an owner admin can cancel a booking on the company's behalf.");
  const reference = text(formData, "bookingReference").toUpperCase();
  if (!BOOKING_REFERENCE_PATTERN.test(reference)) return failed("Enter a booking reference like SST-AB12CD34.");
  const alternativeRaw = formData.get("alternativeDepartureId");
  const alternative = alternativeRaw ? uuid.safeParse(alternativeRaw) : null;
  if (alternative && !alternative.success) return failed("The alternative departure is not valid.");

  const { data: booking, error: lookupError } = await session.supabase.from("bookings").select("id")
    .eq("booking_code", reference).maybeSingle();
  if (lookupError) return failed(policyErrorMessage(null));
  if (!booking) return failed(policyErrorMessage("SST_BOOKING_NOT_FOUND"));

  const { data: requestId, error } = await session.supabase.rpc("admin_start_company_cancellation", {
    p_booking_id: booking.id,
    p_reason: text(formData, "reason"),
    p_alternative_departure_id: alternative?.success ? alternative.data : null,
  });
  if (error || typeof requestId !== "string") return failed(policyErrorMessage(error?.message));

  revalidatePath("/admin/cancellations");
  redirect(`/admin/cancellations/${requestId}`);
}

/** Records everything still to refund, split across the booking's payments by the database. */
export async function createSplitRefundAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const session = await adminOrNull();
  if (!session) return failed(policyErrorMessage("SST_FORBIDDEN"));
  const requestId = uuid.safeParse(formData.get("requestId"));
  const amount = Number(formData.get("amountPaise"));
  if (!requestId.success || !Number.isSafeInteger(amount) || amount <= 0) return failed("This refund could not be identified. Reload the page.");

  const { data: parts, error } = await session.supabase.rpc("admin_create_split_refund", {
    p_cancellation_request_id: requestId.data,
    p_amount_paise: amount,
  });
  if (error) return failed(policyErrorMessage(error.message));
  return done(requestId.data, parts === 1
    ? "Refund recorded as pending. Mark it refunded once the payment provider confirms it."
    : `Refund recorded as ${parts} pending parts, one per payment. Mark each one refunded once the payment provider confirms it.`);
}

export async function createRefundAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const session = await adminOrNull();
  if (!session) return failed(policyErrorMessage("SST_FORBIDDEN"));
  const requestId = uuid.safeParse(formData.get("requestId"));
  const paymentId = uuid.safeParse(formData.get("paymentId"));
  if (!requestId.success || !paymentId.success) return failed("Choose the payment to refund.");
  const amount = parseRupeesToPaise(formData.get("amountRupees"));
  if (amount === null || amount <= 0) return failed("Enter the refund amount in rupees, e.g. 4500 or 4500.50.");

  const { error } = await session.supabase.rpc("admin_create_refund", {
    p_cancellation_request_id: requestId.data,
    p_payment_id: paymentId.data,
    p_amount_paise: amount,
  });
  if (error) return failed(policyErrorMessage(error.message));
  return done(requestId.data, "Refund recorded as pending. Mark it refunded once the payment provider confirms it.");
}

export async function updateRefundAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const session = await adminOrNull();
  if (!session) return failed(policyErrorMessage("SST_FORBIDDEN"));
  const requestId = uuid.safeParse(formData.get("requestId"));
  const refundId = uuid.safeParse(formData.get("refundId"));
  if (!requestId.success || !refundId.success) return failed("This refund could not be identified. Reload the page.");
  const status = formData.get("status");
  if (status !== "REFUNDED" && status !== "FAILED") return failed("Choose refunded or failed.");

  const { error } = await session.supabase.rpc("admin_update_refund_status", {
    p_refund_id: refundId.data,
    p_status: status,
    p_provider_refund_id: text(formData, "providerRefundId"),
    p_failure_reason: text(formData, "failureReason"),
  });
  if (error) return failed(policyErrorMessage(error.message));
  return done(requestId.data, status === "REFUNDED" ? "Refund marked as completed." : "Refund marked as failed. You can record a new attempt.");
}
