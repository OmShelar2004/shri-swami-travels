import type { PolicyStatus } from "@/features/policies/policy-model";

const styles: Record<string, string> = {
  DRAFT: "bg-amber-100 text-amber-900",
  PUBLISHED: "bg-green-100 text-green-900",
  ARCHIVED: "bg-slate-200 text-slate-700",
};

export function StatusBadge({ status, inForce }: { status: PolicyStatus; inForce?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${styles[status] ?? styles.ARCHIVED}`}>
        {status === "DRAFT" ? "Draft" : status === "PUBLISHED" ? "Published" : "Archived"}
      </span>
      {inForce && <span className="rounded-full bg-blue-950 px-2.5 py-0.5 text-xs font-bold text-white">In force now</span>}
    </span>
  );
}
