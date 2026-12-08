"use client";

import { useActionState, useState } from "react";
import { saveBookingPriceAction, type ContentActionState } from "@/app/admin/content/actions";
import type { BookingPrice } from "@/features/content/content-admin";
import { ContentMessage } from "./tour-editor";

const idle: ContentActionState = { status: "idle" };
const input = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const label = "block text-sm font-semibold text-slate-800";
const hint = "mt-1 text-xs text-slate-500";

/** Whole rupees from a text box; "" stays empty. */
const wholeRupees = (value: string) => value.replace(/[^0-9]/g, "").slice(0, 7);

/**
 * The online price of one tour: customers who tap "Book now" choose their own date and pay this
 * price (full, advance or a custom amount, as the published booking terms allow).
 */
export function BookingPriceEditor({ slug, initial, tableMissing }: { slug: string; initial: BookingPrice | null; tableMissing: boolean }) {
  const [state, action, saving] = useActionState(saveBookingPriceAction, idle);
  const [enabled, setEnabled] = useState(initial?.isEnabled ?? true);
  const [adult, setAdult] = useState(initial ? String(initial.adultPriceRupees) : "");
  const [child, setChild] = useState(initial?.childPriceRupees != null ? String(initial.childPriceRupees) : "");
  const [notice, setNotice] = useState(String(initial?.minNoticeDays ?? 3));
  const [maxTravellers, setMaxTravellers] = useState(String(initial?.maxTravellers ?? 20));

  const payload = JSON.stringify({
    slug,
    isEnabled: enabled,
    adultPriceRupees: Number(adult) || 0,
    childPriceRupees: child === "" ? null : Number(child),
    minNoticeDays: Number(notice) || 0,
    maxTravellers: Number(maxTravellers) || 1,
  });

  return (
    <section className="space-y-4 rounded-2xl border-2 border-amber-300 bg-white p-5 shadow-xs">
      <div>
        <h2 className="text-lg font-bold text-blue-950">Online booking price</h2>
        <p className="mt-1 text-sm text-slate-600">
          {initial
            ? initial.isEnabled ? "Customers can book this tour online on a date they choose, at this price." : "Online booking for this tour is switched off."
            : "No online price yet. Add one so customers can tap Book now, choose their date and pay online."}
        </p>
      </div>
      {tableMissing ? (
        <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Saving prices is switched off until a one-time database setup is done. Setup step for the developer: run{" "}
          <code className="text-xs">supabase/migrations/20261209010000_customer_date_booking.sql</code> in Supabase.
        </p>
      ) : (
        <form action={action} className="space-y-4">
          <input type="hidden" name="payload" value={payload} />
          <label className="flex cursor-pointer items-center gap-3 text-sm">
            <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} className="size-4" />
            <span className="font-semibold text-slate-900">Customers can book this tour online</span>
          </label>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="adult-price" className={label}>Price per adult (₹)</label>
              <input id="adult-price" inputMode="numeric" required value={adult} onChange={(event) => setAdult(wholeRupees(event.target.value))} placeholder="e.g. 12500" className={input} />
            </div>
            <div>
              <label htmlFor="child-price" className={label}>Price per child (₹)</label>
              <input id="child-price" inputMode="numeric" value={child} onChange={(event) => setChild(wholeRupees(event.target.value))} placeholder="Empty: adults only" className={input} />
              <p className={hint}>Leave empty if children cannot be booked online.</p>
            </div>
            <div>
              <label htmlFor="notice" className={label}>Days&apos; notice needed</label>
              <input id="notice" type="number" min={0} max={60} required value={notice} onChange={(event) => setNotice(event.target.value)} className={input} />
              <p className={hint}>e.g. 3: the earliest date is 3 days from today.</p>
            </div>
            <div>
              <label htmlFor="max-travellers" className={label}>Most travellers per booking</label>
              <input id="max-travellers" type="number" min={1} max={40} required value={maxTravellers} onChange={(event) => setMaxTravellers(event.target.value)} className={input} />
            </div>
          </div>
          <p className={hint}>
            How much customers pay now (full, advance or their own amount) follows the booking terms published under Policies.
            New bookings appear under Bookings; call the customer to confirm pickup and timing.
          </p>
          <ContentMessage state={state} />
          <button type="submit" disabled={saving || !adult} className="rounded-lg bg-amber-400 px-5 py-2 text-sm font-bold text-blue-950 hover:bg-amber-300 disabled:opacity-60">
            {saving ? "Saving…" : "Save price"}
          </button>
        </form>
      )}
    </section>
  );
}
