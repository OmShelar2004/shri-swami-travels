import type { Metadata } from "next";
import Link from "next/link";
import { NewDraftForm } from "@/components/admin/new-draft-form";
import { StatusBadge } from "@/components/admin/status-badge";
import { requireAdminPage } from "@/features/admin/admin-session";
import { formatIstDateTime } from "@/features/bookings/format";
import { listPolicyVersions, listScopeOptions, type PolicyVersionSummary } from "@/features/policies/policy-admin-data";

export const metadata: Metadata = { title: "Policies" };

export default async function PoliciesPage() {
  const session = await requireAdminPage("/admin/policies");
  const [versions, options] = await Promise.all([listPolicyVersions(session.supabase), listScopeOptions(session.supabase)]);

  const groups = new Map<string, PolicyVersionSummary[]>();
  for (const version of versions) groups.set(version.scopeLabel, [...(groups.get(version.scopeLabel) ?? []), version]);
  const globalInForce = versions.some((version) => version.scope === "GLOBAL" && version.inForceNow);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-blue-950">Payment, cancellation &amp; refund policies</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          Each version is a full set of payment, cancellation and refund rules. Published versions are locked: to change terms,
          create a new draft. A departure version beats a package version, which beats the global default. Every booking keeps
          the exact version the customer accepted.
        </p>
      </div>

      {!globalInForce && (
        <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          No global policy is in force, so online bookings are refused (unless a package or departure version covers them).
          An owner must publish a version once its terms are approved.
        </p>
      )}

      {[...groups.entries()].map(([label, items]) => (
        <section key={label} className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          <h2 className="border-b border-slate-100 px-5 py-3 font-bold text-slate-900">{label}</h2>
          <ul className="divide-y divide-slate-100">
            {items.map((version) => (
              <li key={version.id}>
                <Link href={`/admin/policies/${version.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 hover:bg-slate-50">
                  <span className="text-sm">
                    <span className="font-semibold text-slate-900">v{version.versionNumber} · {version.title}</span>
                    <span className="block text-xs text-slate-500">
                      {version.status === "DRAFT"
                        ? `Created ${formatIstDateTime(version.createdAt)}`
                        : `From ${formatIstDateTime(version.effectiveFrom)}${version.effectiveUntil ? ` until ${formatIstDateTime(version.effectiveUntil)}` : ""}`}
                    </span>
                  </span>
                  <StatusBadge status={version.status} inForce={version.inForceNow} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <NewDraftForm
        options={options}
        versions={versions.map((version) => ({ id: version.id, label: `${version.scopeLabel} · v${version.versionNumber} · ${version.title}` }))}
      />
      <p className="text-xs text-slate-500">Signed in as {session.role === "OWNER" ? "an owner (can publish)" : "staff (can draft, cannot publish)"}.</p>
    </div>
  );
}
