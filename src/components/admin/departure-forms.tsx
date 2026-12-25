"use client";

import { startTransition, useActionState } from "react";
import { addDepartureAction, setDepartureOpenAction } from "@/app/admin/departures/actions";
import { idleActionState } from "@/features/policies/policy-model";
import { ActionMessage } from "./action-message";

const input = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const label = "block text-sm font-semibold text-slate-800";
const hint = "mt-1 block text-xs font-normal text-slate-500";

export function AddDepartureForm({ tours }: { tours: { slug: string; name: string }[] }) {
  const [state, action, pending] = useActionState(addDepartureAction, idleActionState);
  return (
    <form
      // Submitted by hand because React empties a form after its action, and the admin should not
      // have to type everything again to fix one mistake or to add the next date.
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div>
        <h2 className="text-lg font-bold text-blue-950">Add a group date</h2>
        <p className="mt-1 text-sm text-slate-600">
          Customers can choose this date on the booking page as soon as you add it, while online booking is on and the booking
          terms are published under Policies. All times are India time.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className={`${label} sm:col-span-2 lg:col-span-4`}>Tour
          <select name="slug" required defaultValue="" className={input}>
            <option value="" disabled>Choose a tour</option>
            {tours.map((tour) => <option key={tour.slug} value={tour.slug}>{tour.name}</option>)}
          </select>
        </label>
        <label className={`${label} lg:col-span-2`}>Departure
          <input type="datetime-local" name="departureAt" required className={input} />
        </label>
        <label className={`${label} lg:col-span-2`}>Return (optional)
          <input type="datetime-local" name="returnAt" className={input} />
        </label>
        <label className={label}>Seats
          <input name="totalSeats" inputMode="numeric" required placeholder="e.g. 40" className={input} />
        </label>
        <label className={label}>Price per adult (₹)
          <input name="adultRupees" inputMode="decimal" required placeholder="e.g. 12500" className={input} />
        </label>
        <label className={label}>Price per child (₹)
          <input name="childRupees" inputMode="decimal" placeholder="Empty: adults only" className={input} />
        </label>
        <label className={label}>Bookings close (optional)
          <input type="datetime-local" name="bookingCutoffAt" className={input} />
          <span className={hint}>Empty: open until departure.</span>
        </label>
        <label className={`${label} sm:col-span-2 lg:col-span-4`}>Pickup details (optional, shown to customers)
          <input name="pickupInformation" maxLength={500} placeholder="e.g. place and reporting time" className={input} />
        </label>
      </div>
      <ActionMessage state={state} />
      <button disabled={pending} className="rounded-lg bg-blue-950 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-60">
        {pending ? "Adding…" : "Add date"}
      </button>
    </form>
  );
}

export function DepartureOpenButton({ departureId, isOpen, name }: { departureId: string; isOpen: boolean; name: string }) {
  const [state, action, pending] = useActionState(setDepartureOpenAction, idleActionState);
  const verb = isOpen ? "Close booking" : "Open booking";
  return (
    <form action={action}>
      <input type="hidden" name="departureId" value={departureId} />
      <input type="hidden" name="open" value={isOpen ? "false" : "true"} />
      <button disabled={pending} aria-label={`${verb}: ${name}`} className="text-xs text-blue-900 hover:underline disabled:opacity-60">
        {pending ? "Saving…" : verb}
      </button>
      {state.status === "error" && <p role="alert" className="mt-1 text-xs text-red-700">{state.message}</p>}
    </form>
  );
}
