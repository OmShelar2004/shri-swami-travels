/** Soft shimmering placeholder shapes shown while content loads. `label` is read by screen readers. */
export function Skeleton({ rows = 3, label, variant = "lines" }: { rows?: number; label: string; variant?: "lines" | "cards" }) {
  return (
    <div role="status" aria-live="polite" className="mt-2">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className={variant === "cards" ? "grid gap-3" : "space-y-2.5"}>
        {Array.from({ length: rows }, (_, index) =>
          variant === "cards" ? (
            <div key={index} className="skeleton-shimmer flex items-center gap-4 rounded-xl border border-slate-100 p-4">
              <span className="h-12 w-12 shrink-0 rounded-lg bg-slate-200/80" />
              <span className="flex-1 space-y-2">
                <span className="block h-3 w-2/5 rounded bg-slate-200/80" />
                <span className="block h-3 w-4/5 rounded bg-slate-200/70" />
              </span>
            </div>
          ) : (
            <span key={index} className={`skeleton-shimmer block h-11 rounded-lg bg-slate-100 ${index % 3 === 1 ? "w-11/12" : index % 3 === 2 ? "w-4/5" : "w-full"}`} />
          ),
        )}
      </div>
    </div>
  );
}
