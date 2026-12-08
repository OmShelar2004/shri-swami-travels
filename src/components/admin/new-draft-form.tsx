"use client";

import { useActionState, useState } from "react";
import { createPolicyDraftAction } from "@/app/admin/policies/actions";
import { idleActionState, type PolicyScope } from "@/features/policies/policy-model";
import type { ScopeOptions } from "@/features/policies/policy-admin-data";
import { ActionMessage } from "./action-message";

const input = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";

export function NewDraftForm({ options, versions }: {
  options: ScopeOptions;
  versions: { id: string; label: string }[];
}) {
  const [state, action, pending] = useActionState(createPolicyDraftAction, idleActionState);
  const [scope, setScope] = useState<PolicyScope>("GLOBAL");

  return (
    <form action={action} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <h2 className="text-lg font-bold text-blue-950">Start a new draft</h2>
      <p className="text-sm text-slate-600">
        Drafts never affect customers. Copy an existing version to change a few values, or start from the approved defaults
        (30% advance, balance 7 days before departure, full payment within 7 days, 10-minute hold) and add cancellation windows.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold text-slate-800">
          Applies to
          <select name="scope" value={scope} onChange={(event) => setScope(event.target.value as PolicyScope)} className={input}>
            <option value="GLOBAL">All bookings (global default)</option>
            <option value="PACKAGE">One package (overrides global)</option>
            <option value="DEPARTURE">One departure (overrides package and global)</option>
          </select>
        </label>
        {scope === "PACKAGE" && (
          <label className="text-sm font-semibold text-slate-800">
            Package
            <select name="packageId" required className={input} defaultValue="">
              <option value="" disabled>Choose a package</option>
              {options.packages.map((option) => <option key={option.id} value={option.id}>{option.title}</option>)}
            </select>
          </label>
        )}
        {scope === "DEPARTURE" && (
          <label className="text-sm font-semibold text-slate-800">
            Departure
            <select name="departureId" required className={input} defaultValue="">
              <option value="" disabled>Choose a departure</option>
              {options.departures.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </label>
        )}
        <label className="text-sm font-semibold text-slate-800">
          Copy rules from
          <select name="copyFromVersionId" className={input} defaultValue="">
            <option value="">Nothing: approved defaults, no cancellation windows</option>
            {versions.map((version) => <option key={version.id} value={version.id}>{version.label}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold text-slate-800">
          Title
          <input name="title" required minLength={3} maxLength={160} className={input} placeholder="e.g. Booking policy 2027" />
        </label>
      </div>
      <label className="block text-sm font-semibold text-slate-800">
        What changes and why
        <textarea name="changeSummary" rows={2} maxLength={4000} className={input} />
      </label>
      <ActionMessage state={state} />
      <button disabled={pending} className="rounded-lg bg-blue-950 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-60">
        {pending ? "Creating…" : "Create draft"}
      </button>
    </form>
  );
}
