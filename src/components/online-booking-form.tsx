"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { packages } from "@/config/content";
import type { PublicDeparture } from "@/features/bookings/departure-availability";
import type { PolicyDocument } from "@/features/policies/policy-model";
import { PolicyTerms } from "@/features/policies/policy-terms";
import { formatInr, formatIstDate, formatIstDateTime } from "@/features/bookings/format";
import { calculateAdvancePaise } from "@/features/bookings/pricing";

const inputClass =
  "mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-950 focus:ring-1 focus:ring-blue-950";
const labelClass = "block text-xs font-bold tracking-wider text-slate-700 uppercase";

type Traveller = { fullName: string; age: string };
type CreatedBooking = {
  reference: string;
  totalAmountPaise: number;
  initialAmountDuePaise: number;
  balanceAmountDuePaise: number;
  balanceDueAt: string | null;
  holdExpiresAt: string | null;
};

function choosePlan(departure: PublicDeparture | null, wanted: "FULL" | "ADVANCE"): "FULL" | "ADVANCE" {
  if (!departure) return "FULL";
  if (wanted === "ADVANCE" && departure.advanceAvailable) return "ADVANCE";
  if (departure.fullPaymentAvailable) return "FULL";
  return departure.advanceAvailable ? "ADVANCE" : "FULL";
}

function resize(list: Traveller[], length: number) {
  return Array.from({ length }, (_, index) => list[index] ?? { fullName: "", age: "" });
}

export function OnlineBookingForm() {
  const [packageSlug, setPackageSlug] = useState("");
  const [departures, setDepartures] = useState<PublicDeparture[] | null>(null);
  const [policies, setPolicies] = useState<Record<string, PolicyDocument>>({});
  // Reloads the departures (and their terms) after the server reports the terms changed.
  const [reloadCount, setReloadCount] = useState(0);
  // Acceptance belongs to one policy version: picking a date with other terms un-ticks it.
  const [acceptedVersionId, setAcceptedVersionId] = useState("");
  const [departureId, setDepartureId] = useState("");
  const [session, setSession] = useState<{ signedIn: boolean; email?: string | null } | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [adults, setAdults] = useState<Traveller[]>([{ fullName: "", age: "" }]);
  const [children, setChildren] = useState<Traveller[]>([]);
  const [pickupLocation, setPickupLocation] = useState("");
  const [specialRequirements, setSpecialRequirements] = useState("");
  const [paymentPlan, setPaymentPlan] = useState<"FULL" | "ADVANCE">("FULL");
  // One key per booking attempt, reused on retries so a double-click or network retry cannot book twice.
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<CreatedBooking | null>(null);

  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get("package");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the URL once after hydration
    if (slug && packages.some((item) => item.slug === slug)) setPackageSlug(slug);
    fetch("/api/auth/session", { cache: "no-store" })
      .then((response) => response.json())
      .then((json) => {
        setSession(json);
        if (json.email) setEmail((current) => current || json.email);
      })
      .catch(() => setSession({ signedIn: false }));
  }, []);

  useEffect(() => {
    if (!packageSlug) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset while the new package loads
    setDepartures(null);
    fetch(`/api/departures?package=${encodeURIComponent(packageSlug)}`, { cache: "no-store" })
      .then((response) => response.json())
      .then((json) => {
        if (cancelled) return;
        setDepartures(json.departures ?? []);
        setPolicies(json.policies ?? {});
      })
      .catch(() => !cancelled && setDepartures([]));
    return () => {
      cancelled = true;
    };
  }, [packageSlug, reloadCount]);

  const departure = departures?.find((item) => item.departureId === departureId) ?? null;
  const seatCount = adults.length + children.length;
  const policy = departure?.policyVersionId ? policies[departure.policyVersionId] ?? null : null;
  const effectivePlan = choosePlan(departure, paymentPlan);
  const planAvailable = effectivePlan === "ADVANCE" ? Boolean(departure?.advanceAvailable) : Boolean(departure?.fullPaymentAvailable);
  const accepted = Boolean(policy) && acceptedVersionId === policy?.policyVersionId;

  const estimate = useMemo(() => {
    if (!departure) return null;
    if (children.length > 0 && departure.childPricePaise === null) return { error: "Child pricing is not available for this departure. Please contact us." };
    const total = adults.length * departure.adultPricePaise + children.length * (departure.childPricePaise ?? 0);
    const dueNow = effectivePlan === "ADVANCE" && departure.advancePaymentPercent !== null
      ? calculateAdvancePaise(total, departure.advancePaymentPercent)
      : total;
    return { total, dueNow, balance: total - dueNow };
  }, [departure, adults.length, children.length, effectivePlan]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!departure) return setError("Please choose a departure date.");
    if (!policy || !accepted) return setError("Please read and accept the booking terms to continue.");
    setSubmitting(true);
    setError("");
    const requestKey = idempotencyKey || crypto.randomUUID();
    setIdempotencyKey(requestKey);
    const travellers = [
      ...adults.map((traveller) => ({ type: "ADULT", fullName: traveller.fullName })),
      ...children.map((traveller) => ({ type: "CHILD", fullName: traveller.fullName, age: traveller.age === "" ? undefined : Number(traveller.age) })),
    ];
    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          departureId: departure.departureId,
          paymentPlan: effectivePlan,
          fullName,
          email,
          mobileNumber,
          adults: adults.length,
          children: children.length,
          travellers,
          pickupLocation: pickupLocation || undefined,
          specialRequirements: specialRequirements || undefined,
          idempotencyKey: requestKey,
          policyVersionId: policy.policyVersionId,
          policyAccepted: accepted,
        }),
      });
      const json = await response.json();
      if (response.status === 401) {
        setSession({ signedIn: false });
        return setError("Please sign in again to continue.");
      }
      if (!response.ok) {
        // Nothing was saved for these errors, except a conflict, which needs a fresh request key.
        if (json.error?.code === "IDEMPOTENCY_CONFLICT" || json.error?.code === "SEAT_HOLD_EXPIRED") setIdempotencyKey("");
        if (json.error?.code === "POLICY_CHANGED" || json.error?.code === "POLICY_UNAVAILABLE") {
          // Show the terms now in force; the customer must read and accept them again.
          setAcceptedVersionId("");
          setIdempotencyKey("");
          setReloadCount((count) => count + 1);
        }
        return setError(json.error?.message ?? "Booking failed. Please try again.");
      }
      setCreated(json.booking);
      setIdempotencyKey("");
    } catch {
      setError("Network error. Your booking may not have been saved. Press Book again to retry safely.");
    } finally {
      setSubmitting(false);
    }
  }

  if (created) {
    return (
      <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-sm leading-6 text-slate-800 sm:p-8">
        <p className="text-xs font-bold tracking-wider text-emerald-700 uppercase">Seats held</p>
        <h2 className="mt-1 text-2xl font-bold text-blue-950">{created.reference}</h2>
        <p className="mt-3">Total {formatInr(created.totalAmountPaise)} · due now {formatInr(created.initialAmountDuePaise)}</p>
        {created.balanceDueAt && <p>Balance {formatInr(created.balanceAmountDuePaise)} due by {formatIstDateTime(created.balanceDueAt)}</p>}
        <p className="mt-3">Your seats are held until {formatIstDateTime(created.holdExpiresAt)}. Online payment is not available yet, so this booking will expire unless our team completes it with you.</p>
        <Link href="/account/bookings" className="mt-5 inline-block rounded-lg bg-blue-950 px-5 py-3 font-bold text-white hover:bg-blue-900">View my bookings</Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <div>
        <label htmlFor="package" className={labelClass}>Tour package</label>
        <select id="package" required value={packageSlug} onChange={(event) => { setPackageSlug(event.target.value); setDepartureId(""); }} className={inputClass}>
          <option value="">Choose a package</option>
          {packages.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
        </select>
      </div>

      {packageSlug && (
        <fieldset>
          <legend className={labelClass}>Departure date</legend>
          {departures === null && <p className="mt-2 text-sm text-slate-600">Loading departures…</p>}
          {departures?.length === 0 && (
            <p className="mt-2 text-sm text-slate-600">No departures are open for online booking. <Link href="/booking" className="font-semibold text-blue-950 underline">Send an enquiry</Link> instead.</p>
          )}
          <div className="mt-2 grid gap-2">
            {departures?.map((item) => (
              <label key={item.departureId} className={`flex cursor-pointer items-center justify-between rounded-lg border px-4 py-3 text-sm ${departureId === item.departureId ? "border-blue-950 bg-blue-50" : "border-slate-300"} ${item.seatsAvailable === 0 ? "opacity-50" : ""}`}>
                <span className="flex items-center gap-3">
                  <input type="radio" name="departure" value={item.departureId} disabled={item.seatsAvailable === 0} checked={departureId === item.departureId} onChange={() => setDepartureId(item.departureId)} />
                  <span className="font-semibold text-slate-900">{formatIstDate(item.departureAt)}</span>
                </span>
                <span className="text-slate-600">{item.seatsAvailable === 0 ? "Full" : `${item.seatsAvailable} seats left`} · {formatInr(item.adultPricePaise)} / adult</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {departure && !departure.policyVersionId && (
        <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Online booking for this date is not open yet because our booking terms are being finalised.{" "}
          <Link href="/booking" className="font-bold underline">Send an enquiry</Link> or call us and we will book it for you.
        </div>
      )}

      {departure?.policyVersionId && policy && session && !session.signedIn && (
        <div className="rounded-xl bg-blue-50 p-4 text-sm text-slate-800">
          Please sign in to book. <Link href={`/login?next=${encodeURIComponent(`/book?package=${packageSlug}`)}`} className="font-bold text-blue-950 underline">Sign in with email</Link>
        </div>
      )}

      {departure?.policyVersionId && policy && session?.signedIn && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="fullName" className={labelClass}>Lead traveller name</label>
              <input id="fullName" required minLength={2} maxLength={160} value={fullName} onChange={(event) => setFullName(event.target.value)} className={inputClass} autoComplete="name" />
            </div>
            <div>
              <label htmlFor="mobile" className={labelClass}>Mobile number</label>
              <input id="mobile" required inputMode="tel" pattern="[0-9+ \-]{7,24}" value={mobileNumber} onChange={(event) => setMobileNumber(event.target.value)} className={inputClass} autoComplete="tel" />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="bookingEmail" className={labelClass}>Email</label>
              <input id="bookingEmail" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} className={inputClass} autoComplete="email" />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="adults" className={labelClass}>Adults</label>
              <select id="adults" value={adults.length} onChange={(event) => setAdults((list) => resize(list, Number(event.target.value)))} className={inputClass}>
                {Array.from({ length: 20 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="children" className={labelClass}>Children</label>
              <select id="children" value={children.length} onChange={(event) => setChildren((list) => resize(list, Number(event.target.value)))} className={inputClass}>
                {Array.from({ length: 21 }, (_, index) => <option key={index} value={index}>{index}</option>)}
              </select>
            </div>
          </div>
          {seatCount > departure.seatsAvailable && <p role="alert" className="text-sm text-red-600">Only {departure.seatsAvailable} seats are left on this departure.</p>}

          <fieldset className="space-y-3">
            <legend className={labelClass}>Traveller names</legend>
            {adults.map((traveller, index) => (
              <input key={`adult-${index}`} required minLength={2} maxLength={160} aria-label={`Adult ${index + 1} full name`} placeholder={`Adult ${index + 1} full name`} value={traveller.fullName}
                onChange={(event) => setAdults((list) => list.map((item, i) => (i === index ? { ...item, fullName: event.target.value } : item)))} className={inputClass} />
            ))}
            {children.map((traveller, index) => (
              <div key={`child-${index}`} className="grid grid-cols-3 gap-2">
                <input required minLength={2} maxLength={160} aria-label={`Child ${index + 1} full name`} placeholder={`Child ${index + 1} full name`} value={traveller.fullName}
                  onChange={(event) => setChildren((list) => list.map((item, i) => (i === index ? { ...item, fullName: event.target.value } : item)))} className={`${inputClass} col-span-2`} />
                <input type="number" min={0} max={17} aria-label={`Child ${index + 1} age`} placeholder="Age" value={traveller.age}
                  onChange={(event) => setChildren((list) => list.map((item, i) => (i === index ? { ...item, age: event.target.value } : item)))} className={inputClass} />
              </div>
            ))}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pickup" className={labelClass}>Pickup point (optional)</label>
              <input id="pickup" maxLength={300} value={pickupLocation} onChange={(event) => setPickupLocation(event.target.value)} className={inputClass} />
            </div>
            <div>
              <label htmlFor="requests" className={labelClass}>Special requests (optional)</label>
              <input id="requests" maxLength={4000} value={specialRequirements} onChange={(event) => setSpecialRequirements(event.target.value)} className={inputClass} />
            </div>
          </div>

          <fieldset>
            <legend className={labelClass}>Payment</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <label className={`flex items-center gap-3 rounded-lg border border-slate-300 px-4 py-3 text-sm ${departure.fullPaymentAvailable ? "" : "opacity-50"}`}>
                <input type="radio" name="plan" disabled={!departure.fullPaymentAvailable} checked={effectivePlan === "FULL"} onChange={() => setPaymentPlan("FULL")} /> Pay in full
              </label>
              {policy.payment.advancePaymentEnabled && (
                <label className={`flex items-center gap-3 rounded-lg border border-slate-300 px-4 py-3 text-sm ${departure.advanceAvailable ? "" : "opacity-50"}`}>
                  <input type="radio" name="plan" disabled={!departure.advanceAvailable} checked={effectivePlan === "ADVANCE"} onChange={() => setPaymentPlan("ADVANCE")} /> Pay {departure.advancePaymentPercent}% now
                </label>
              )}
            </div>
            <p className="mt-2 text-xs text-slate-600">
              {!departure.advanceAvailable && !departure.fullPaymentAvailable
                ? "Online booking is closed for this date. Please call or WhatsApp us to book."
                : departure.advanceAvailable
                ? `With the advance option, the balance is due by ${formatIstDateTime(departure.balanceDueAt)}.`
                : policy.payment.advancePaymentEnabled
                  ? `This departure is within ${policy.payment.fullPaymentRequiredWithinDays} days, so full payment is required.`
                  : "Full payment is required for this departure."}
            </p>
          </fieldset>

          {estimate && (
            <div className="rounded-xl bg-slate-50 p-4 text-sm">
              {"error" in estimate ? <p className="text-red-600">{estimate.error}</p> : (
                <dl className="space-y-1">
                  <div className="flex justify-between"><dt>Total</dt><dd className="font-semibold">{formatInr(estimate.total)}</dd></div>
                  <div className="flex justify-between"><dt>Due now</dt><dd className="font-semibold">{formatInr(estimate.dueNow)}</dd></div>
                  {estimate.balance > 0 && <div className="flex justify-between"><dt>Balance later</dt><dd>{formatInr(estimate.balance)}</dd></div>}
                  <p className="pt-2 text-xs text-slate-500">The final amount is confirmed by our server when you book.</p>
                </dl>
              )}
            </div>
          )}

          <section aria-labelledby="booking-terms-heading" className="space-y-3 rounded-xl border border-slate-200 p-4 text-sm">
            <h2 id="booking-terms-heading" className="font-bold text-blue-950">Booking terms</h2>
            <ul className="list-disc space-y-1 pl-5 text-slate-700">
              {policy.payment.advancePaymentEnabled && (
                <li>Advance option: {policy.payment.advancePaymentPercent}% now, the rest {policy.payment.balanceDueDaysBeforeDeparture} days before departure.</li>
              )}
              <li>Unpaid seats are held for {policy.payment.holdDurationMinutes} minutes, then released.</li>
              <li>If you cancel, any refund depends on how many days before departure you ask, and is checked by our team.</li>
              <li>If we cancel your trip, you can choose a full refund of what you paid.</li>
            </ul>
            <details className="rounded-lg bg-slate-50 p-3">
              <summary className="cursor-pointer font-semibold text-blue-950">Read the full payment, cancellation and refund terms</summary>
              <div className="mt-3"><PolicyTerms policy={policy} headingLevel={3} /></div>
            </details>
            <label className="flex items-start gap-3 font-semibold text-slate-900">
              <input type="checkbox" className="mt-1" checked={accepted} required
                onChange={(event) => setAcceptedVersionId(event.target.checked ? policy.policyVersionId : "")} />
              <span>I have read and accept the booking terms, including the cancellation and refund terms (version {policy.versionNumber}).</span>
            </label>
          </section>

          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <button type="submit" disabled={submitting || !accepted || !planAvailable || seatCount > departure.seatsAvailable} className="w-full rounded-lg bg-amber-400 px-5 py-3 text-sm font-bold text-blue-950 shadow-sm transition hover:bg-amber-300 disabled:opacity-60">
            {submitting ? "Holding your seats…" : `Book and hold seats for ${policy.payment.holdDurationMinutes} minutes`}
          </button>
        </>
      )}
    </form>
  );
}
