/** Shown when the website-content tables are missing from the database. */
export function ContentSetupWarning() {
  return (
    <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <p className="font-semibold">Saving is switched off until a one-time database setup is done.</p>
      <p className="mt-1">
        You can look around, but changes will not be saved yet. Setup step for the developer: run{" "}
        <code className="text-xs">supabase/migrations/20261208010000_site_content.sql</code> in Supabase.
      </p>
    </div>
  );
}
