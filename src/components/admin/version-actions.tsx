"use client";

import { useActionState } from "react";
import { archiveVersionAction, createPolicyDraftAction, publishVersionAction } from "@/app/admin/policies/actions";
import { idleActionState, type PolicyScope } from "@/features/policies/policy-model";
import { ActionMessage } from "./action-message";

const input = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const card = "space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs";

export function PublishForm({ versionId, blockers }: { versionId: string; blockers: string[] }) {
  const [state, action, pending] = useActionState(publishVersionAction, idleActionState);
  return (
    <form action={action} className={`${card} border-blue-200`}>
      <input type="hidden" name="versionId" value={versionId} />
      <h2 className="text-lg font-bold text-blue-950">Publish (owner only)</h2>
      <p className="text-sm text-slate-600">
        Publishing locks this version for good. From its start time it applies to new bookings in its scope, and the version
        currently in force for the same scope ends at that moment. Existing bookings keep the terms they accepted.
        Check the customer preview first.
      </p>
      {blockers.length > 0 && (
        <ul role="alert" className="list-disc rounded-lg border border-amber-300 bg-amber-50 py-3 pl-9 pr-4 text-sm text-amber-900">
          {blockers.map((blocker) => <li key={blocker}>{blocker}</li>)}
        </ul>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold text-slate-800">Start (India time, leave empty for now)
          <input type="datetime-local" name="effectiveFrom" className={input} />
        </label>
        <label className="text-sm font-semibold text-slate-800">Approval note
          <textarea name="approvalNote" rows={2} minLength={10} maxLength={2000} required className={input}
            placeholder="Who approved these terms and when, e.g. 'Approved by owner on 5 Dec 2026; legal review done'" />
        </label>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="confirmApproval" className="mt-1" />
        I confirm the owner has approved these terms, including any legal review needed, and that the customer preview is correct.
      </label>
      <ActionMessage state={state} />
      <button disabled={pending || blockers.length > 0} className="rounded-lg bg-green-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-green-800 disabled:opacity-50">
        {pending ? "Publishing…" : "Publish this version"}
      </button>
    </form>
  );
}

export function ArchiveForm({ versionId, status, warning }: { versionId: string; status: "DRAFT" | "PUBLISHED"; warning?: string }) {
  const [state, action, pending] = useActionState(archiveVersionAction, idleActionState);
  return (
    <form action={action} className={card}>
      <input type="hidden" name="versionId" value={versionId} />
      <h2 className="text-lg font-bold text-blue-950">{status === "DRAFT" ? "Discard this draft" : "Archive (owner only)"}</h2>
      <p className="text-sm text-slate-600">
        {status === "DRAFT"
          ? "The draft is kept for the record but can no longer be edited or published."
          : "New bookings stop using this version now. Bookings already made keep it. To replace terms, publishing a new version is usually better."}
      </p>
      {warning && <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">{warning}</p>}
      <label className="block text-sm font-semibold text-slate-800">Reason
        <input name="reason" required minLength={3} maxLength={500} className={input} />
      </label>
      <ActionMessage state={state} />
      <button disabled={pending} className="rounded-lg border border-red-300 px-5 py-2.5 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-60">
        {pending ? "Working…" : status === "DRAFT" ? "Discard draft" : "Archive version"}
      </button>
    </form>
  );
}

export function CopyToDraftForm({ versionId, scope, packageId, departureId, title }: {
  versionId: string; scope: PolicyScope; packageId: string | null; departureId: string | null; title: string;
}) {
  const [state, action, pending] = useActionState(createPolicyDraftAction, idleActionState);
  return (
    <form action={action} className={card}>
      <input type="hidden" name="scope" value={scope} />
      {packageId && <input type="hidden" name="packageId" value={packageId} />}
      {departureId && <input type="hidden" name="departureId" value={departureId} />}
      <input type="hidden" name="copyFromVersionId" value={versionId} />
      <h2 className="text-lg font-bold text-blue-950">Change these terms</h2>
      <p className="text-sm text-slate-600">This version is locked. Start a new draft from it, edit the draft, then publish it.</p>
      <label className="block text-sm font-semibold text-slate-800">New draft title
        <input name="title" required minLength={3} maxLength={160} defaultValue={`${title} (revised)`.slice(0, 160)} className={input} />
      </label>
      <ActionMessage state={state} />
      <button disabled={pending} className="rounded-lg bg-blue-950 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-60">
        {pending ? "Creating…" : "Create new draft from this version"}
      </button>
    </form>
  );
}
