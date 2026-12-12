import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  user: null as { id: string; email: string } | null,
  level: "aal2" as "aal1" | "aal2",
  admin: null as { role: string; is_active: boolean } | null,
  rpc: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: state.user }, error: null }),
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: state.level, nextLevel: "aal2" }, error: null }) },
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.admin, error: null }) }) }) }),
    rpc: state.rpc,
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { publishVersionAction, saveDraftAction } = await import("@/app/admin/policies/actions");
const { decideCancellationAction, createRefundAction } = await import("@/app/admin/cancellations/actions");

const idle = { status: "idle" as const, message: "" };
const id = "11111111-1111-4111-8111-111111111111";

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const publishForm = () => form({ versionId: id, confirmApproval: "on", effectiveFrom: "", approvalNote: "Approved by owner on call" });
const decideForm = () => form({ requestId: id, decision: "approve", refundRupees: "100", reason: "ok" });

describe("admin action authorisation", () => {
  beforeEach(() => {
    state.user = null;
    state.admin = null;
    state.level = "aal2";
    state.rpc.mockReset();
    state.rpc.mockResolvedValue({ data: null, error: null });
  });

  it("refuses signed-out visitors without touching the database", async () => {
    expect((await saveDraftAction(idle, form({ versionId: id }))).status).toBe("error");
    expect((await createRefundAction(idle, form({ requestId: id, paymentId: id, amountRupees: "10" }))).status).toBe("error");
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("refuses signed-in customers who are not admins", async () => {
    state.user = { id, email: "customer@example.com" };
    expect((await publishVersionAction(idle, publishForm())).status).toBe("error");
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("refuses inactive admins", async () => {
    state.user = { id, email: "staff@example.com" };
    state.admin = { role: "OWNER", is_active: false };
    expect((await decideCancellationAction(idle, decideForm())).status).toBe("error");
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("refuses an owner who has not entered their two-step code yet", async () => {
    state.user = { id, email: "owner@example.com" };
    state.admin = { role: "OWNER", is_active: true };
    state.level = "aal1";
    expect((await publishVersionAction(idle, publishForm())).status).toBe("error");
    expect((await saveDraftAction(idle, form({ versionId: id }))).status).toBe("error");
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("keeps publishing and cancellation decisions owner-only", async () => {
    state.user = { id, email: "staff@example.com" };
    state.admin = { role: "STAFF", is_active: true };
    expect((await publishVersionAction(idle, publishForm())).message).toMatch(/owner/i);
    expect((await decideCancellationAction(idle, decideForm())).message).toMatch(/owner/i);
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("lets an owner publish, and requires the approval checkbox", async () => {
    state.user = { id, email: "owner@example.com" };
    state.admin = { role: "OWNER", is_active: true };
    const unchecked = publishForm();
    unchecked.delete("confirmApproval");
    expect((await publishVersionAction(idle, unchecked)).status).toBe("error");
    expect(state.rpc).not.toHaveBeenCalled();

    expect((await publishVersionAction(idle, publishForm())).status).toBe("success");
    expect(state.rpc).toHaveBeenCalledWith("admin_publish_policy_version", expect.objectContaining({ p_version_id: id }));
  });

  it("shows a friendly message when the database refuses", async () => {
    state.user = { id, email: "owner@example.com" };
    state.admin = { role: "OWNER", is_active: true };
    state.rpc.mockResolvedValue({ data: null, error: { message: "SST_FORBIDDEN" } });
    const result = await decideCancellationAction(idle, decideForm());
    expect(result.status).toBe("error");
    expect(result.message).not.toMatch(/SST_/);
  });
});
