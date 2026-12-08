"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdminAction, type AdminRole, type AdminSession } from "@/features/admin/admin-session";
import { parseDraftForm, parseIstDateTimeLocal, policyErrorMessage, type ActionState } from "@/features/policies/policy-model";

/**
 * Admin policy mutations. Each action re-checks the admin session on the server and then calls
 * a database function with the admin's own JWT; the database checks the role again (STAFF may
 * draft, only OWNER may publish or archive a published version).
 */

const uuid = z.uuid();
const forbidden: ActionState = { status: "error", message: policyErrorMessage("SST_FORBIDDEN") };
const failed = (message: string, errors?: string[]): ActionState => ({ status: "error", message, errors });

async function adminOrNull(role: AdminRole = "STAFF"): Promise<AdminSession | null> {
  try {
    return await requireAdminAction(role);
  } catch {
    return null;
  }
}

const newDraftSchema = z.discriminatedUnion("scope", [
  z.object({ scope: z.literal("GLOBAL") }),
  z.object({ scope: z.literal("PACKAGE"), packageId: uuid }),
  z.object({ scope: z.literal("DEPARTURE"), departureId: uuid }),
]);

export async function createPolicyDraftAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const session = await adminOrNull();
  if (!session) return forbidden;

  const scope = newDraftSchema.safeParse({
    scope: formData.get("scope"),
    packageId: formData.get("packageId") || undefined,
    departureId: formData.get("departureId") || undefined,
  });
  if (!scope.success) return failed("Choose what the policy applies to (and the package or departure).");
  const title = z.string().trim().min(3).max(160).safeParse(formData.get("title"));
  if (!title.success) return failed("Give the draft a title of 3–160 characters.");
  const summary = z.string().trim().max(4000).safeParse(formData.get("changeSummary") ?? "");
  const copyFromRaw = formData.get("copyFromVersionId");
  const copyFrom = copyFromRaw ? uuid.safeParse(copyFromRaw) : null;
  if (copyFrom && !copyFrom.success) return failed("The version to copy from is not valid.");

  const { data, error } = await session.supabase.rpc("admin_create_policy_draft", {
    p_scope: scope.data.scope,
    p_package_id: scope.data.scope === "PACKAGE" ? scope.data.packageId : null,
    p_departure_id: scope.data.scope === "DEPARTURE" ? scope.data.departureId : null,
    p_title: title.data,
    p_change_summary: summary.success ? summary.data : "",
    p_copy_from_version_id: copyFrom?.success ? copyFrom.data : null,
  });
  if (error || typeof data !== "string") return failed(policyErrorMessage(error?.message));

  revalidatePath("/admin/policies");
  redirect(`/admin/policies/${data}`);
}

export async function saveDraftAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const session = await adminOrNull();
  if (!session) return forbidden;
  const versionId = uuid.safeParse(formData.get("versionId"));
  if (!versionId.success) return failed("This draft could not be identified. Reload the page.");

  const parsed = parseDraftForm(formData);
  if (!parsed.ok) return failed("Nothing was saved. Please fix:", parsed.errors);

  const { error } = await session.supabase.rpc("admin_update_policy_draft", {
    p_version_id: versionId.data,
    p_changes: parsed.changes,
  });
  if (error) return failed(policyErrorMessage(error.message));

  revalidatePath(`/admin/policies/${versionId.data}`);
  revalidatePath("/admin/policies");
  return { status: "success", message: "Draft saved. Customers do not see drafts." };
}

export async function publishVersionAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const session = await adminOrNull("OWNER");
  if (!session) return failed("Only an owner admin can publish policies.");
  const versionId = uuid.safeParse(formData.get("versionId"));
  if (!versionId.success) return failed("This draft could not be identified. Reload the page.");
  if (formData.get("confirmApproval") !== "on") {
    return failed("Tick the box to confirm these terms have been approved (including legal review where needed).");
  }
  const effectiveFrom = parseIstDateTimeLocal(formData.get("effectiveFrom"));
  if (effectiveFrom === undefined) return failed("The start date and time is not valid.");
  const approvalNote = String(formData.get("approvalNote") ?? "").trim();

  const { error } = await session.supabase.rpc("admin_publish_policy_version", {
    p_version_id: versionId.data,
    p_effective_from: effectiveFrom,
    p_approval_note: approvalNote,
  });
  if (error) return failed(policyErrorMessage(error.message));

  revalidatePath(`/admin/policies/${versionId.data}`);
  revalidatePath("/admin/policies");
  return { status: "success", message: "Published. New bookings use this version from its start time; existing bookings keep the terms they accepted." };
}

export async function archiveVersionAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const session = await adminOrNull();
  if (!session) return forbidden;
  const versionId = uuid.safeParse(formData.get("versionId"));
  if (!versionId.success) return failed("This version could not be identified. Reload the page.");
  const reason = String(formData.get("reason") ?? "").trim();

  const { error } = await session.supabase.rpc("admin_archive_policy_version", {
    p_version_id: versionId.data,
    p_reason: reason,
  });
  if (error) return failed(policyErrorMessage(error.message));

  revalidatePath(`/admin/policies/${versionId.data}`);
  revalidatePath("/admin/policies");
  return { status: "success", message: "Archived. Existing bookings keep the terms they accepted." };
}
