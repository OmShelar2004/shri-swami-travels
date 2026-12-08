import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { DraftEditor } from "@/components/admin/draft-editor";
import { StatusBadge } from "@/components/admin/status-badge";
import { ArchiveForm, CopyToDraftForm, PublishForm } from "@/components/admin/version-actions";
import { requireAdminPage } from "@/features/admin/admin-session";
import { formatIstDateTime } from "@/features/bookings/format";
import { getPolicyVersion } from "@/features/policies/policy-admin-data";
import { PolicyTerms } from "@/features/policies/policy-terms";

export const metadata: Metadata = { title: "Policy version" };

const actionLabels: Record<string, string> = {
  DRAFT_CREATED: "Draft created",
  DRAFT_UPDATED: "Draft edited",
  PUBLISHED: "Published",
  SUPERSEDED: "Ended by a newer version",
  ARCHIVED: "Archived",
};

export default async function PolicyVersionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireAdminPage(`/admin/policies/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  const version = await getPolicyVersion(session.supabase, id);
  if (!version) notFound();

  const isOwner = session.role === "OWNER";
  const scheduled = version.status === "PUBLISHED" && version.effectiveFrom !== null && new Date(version.effectiveFrom) > new Date();

  return (
    <div className="space-y-8">
      <div>
        <Link href="/admin/policies" className="text-sm text-blue-900 hover:underline">← All policies</Link>
        <h1 className="mt-2 text-2xl font-bold text-blue-950">v{version.versionNumber} · {version.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-600">
          <StatusBadge status={version.status} inForce={version.inForceNow} />
          <span>{version.scopeLabel}</span>
        </div>
        <dl className="mt-4 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          {version.status !== "DRAFT" && <><dt className="text-slate-500">In force from</dt><dd>{formatIstDateTime(version.effectiveFrom)}</dd></>}
          {version.effectiveUntil && <><dt className="text-slate-500">Until</dt><dd>{formatIstDateTime(version.effectiveUntil)}</dd></>}
          {version.publishedAt && <><dt className="text-slate-500">Published</dt><dd>{formatIstDateTime(version.publishedAt)}</dd></>}
          {version.approvalNote && <><dt className="text-slate-500">Approval note</dt><dd>{version.approvalNote}</dd></>}
          {version.documentSha256 && <><dt className="text-slate-500">Document fingerprint</dt><dd className="break-all font-mono text-xs">{version.documentSha256}</dd></>}
          {version.basedOnVersionId && <><dt className="text-slate-500">Copied from</dt><dd><Link className="text-blue-900 hover:underline" href={`/admin/policies/${version.basedOnVersionId}`}>earlier version</Link></dd></>}
        </dl>
        {version.changeSummary && <p className="mt-3 max-w-3xl whitespace-pre-line rounded-lg bg-white p-3 text-sm text-slate-700 ring-1 ring-slate-200">{version.changeSummary}</p>}
      </div>

      {version.status === "DRAFT" && (
        <DraftEditor
          versionId={version.id}
          title={version.title}
          changeSummary={version.changeSummary}
          additionalTerms={version.additionalTerms}
          payment={version.payment}
          refund={version.refund}
          tiers={version.tiers}
        />
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-lg font-bold text-blue-950">Customer preview{version.status === "DRAFT" ? " (last saved)" : ""}</h2>
        <p className="mb-5 text-xs text-slate-500">
          {version.status === "DRAFT" ? "Customers do not see drafts. This is how the terms will read once published." : "This is the exact wording customers accepted with this version."}
        </p>
        <PolicyTerms policy={version.document} headingLevel={3} />
      </section>

      {version.status === "DRAFT" && isOwner && <PublishForm versionId={version.id} blockers={version.validationErrors} />}
      {version.status === "DRAFT" && !isOwner && (
        <p className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">Only an owner admin can publish. Ask the owner to review this draft.</p>
      )}
      {version.status !== "DRAFT" && (
        <CopyToDraftForm versionId={version.id} scope={version.scope} packageId={version.packageId} departureId={version.departureId} title={version.title} />
      )}
      {version.status === "DRAFT" && <ArchiveForm versionId={version.id} status="DRAFT" />}
      {version.status === "PUBLISHED" && isOwner && (
        <ArchiveForm
          versionId={version.id}
          status="PUBLISHED"
          warning={scheduled
            ? "This version has not started yet. Archiving it does not reopen the version before it: after this version's start time there will be no policy for this scope until you publish another."
            : undefined}
        />
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-lg font-bold text-blue-950">History</h2>
        <ol className="mt-3 space-y-2 text-sm">
          {version.changeLog.map((entry, index) => (
            <li key={`${entry.createdAt}-${index}`} className="flex flex-wrap gap-x-3">
              <span className="font-semibold text-slate-900">{actionLabels[entry.action] ?? entry.action}</span>
              <span className="text-slate-500">{formatIstDateTime(entry.createdAt)}</span>
              <span className="text-slate-500">{entry.actorId ? (entry.actorId === session.userId ? "by you" : `by admin ${entry.actorId.slice(0, 8)}`) : "by the system"}</span>
              {typeof entry.details.reason === "string" && <span className="text-slate-700">“{entry.details.reason}”</span>}
              {typeof entry.details.approvalNote === "string" && <span className="text-slate-700">“{entry.details.approvalNote}”</span>}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
