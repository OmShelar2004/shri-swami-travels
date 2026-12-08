import type { ActionState } from "@/features/policies/policy-model";

export function ActionMessage({ state }: { state: ActionState }) {
  if (state.status === "idle") return null;
  const tone = state.status === "success" ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-700";
  return (
    <div role={state.status === "error" ? "alert" : "status"} className={`rounded-lg border px-4 py-3 text-sm ${tone}`}>
      <p className="font-semibold">{state.message}</p>
      {state.errors && state.errors.length > 0 && (
        <ul className="mt-1 list-disc pl-5">{state.errors.map((error) => <li key={error}>{error}</li>)}</ul>
      )}
    </div>
  );
}
