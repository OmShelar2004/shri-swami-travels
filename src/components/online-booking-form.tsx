"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useContent, useLanguage, useMessages } from "@/context/language-context";
import { bookingErrorText, bookingFormMessages } from "@/i18n/messages/booking";
import type { PublicDeparture, PublicOwnDate } from "@/features/bookings/departure-availability";
import type { PolicyDocument } from "@/features/policies/policy-model";
import { PolicyTerms } from "@/features/policies/policy-terms";
import { formatInr, formatIstDate, formatIstDateTime } from "@/features/bookings/format";
import { calculateAdvancePaise, getBalanceDueAt } from "@/features/bookings/pricing";
import { travelDateStart } from "@/features/bookings/travel-date";
import { siteConfig } from "@/config/site";
import { Skeleton } from "@/components/motion/skeleton";
import { PayButton } from "@/components/payment/pay-button";
import { FleetRow } from "@/components/booking/fleet-row";
import { PhoneIcon } from "@/components/icons";

const inputClass =
  "mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-950 focus:ring-1 focus:ring-blue-950";
const labelClass = "block text-xs font-bold tracking-wider text-slate-700 uppercase";
const choiceClass = (selected: boolean, disabled = false) =>
  `flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-sm ${selected ? "border-blue-950 bg-blue-50" : "border-slate-300"} ${disabled ? "cursor-not-allowed opacity-50" : ""}`;

type Traveller = { fullName: string; age: string };
type CreatedBooking = {
  reference: string;
  totalAmountPaise: number;
  initialAmountDuePaise: number;
  balanceAmountDuePaise: number;
  balanceDueAt: string | null;
  holdExpiresAt: string | null;
};
type PayChoice = "FULL" | "ADVANCE" | "CUSTOM";

/** What the chosen date means for price, seats and payment, whether a group date or the customer's own. */
type Selection = {
  adultPricePaise: number;
  childPricePaise: number | null;
  seatsAvailable: number;
  policyVersionId: string | null;
  fullPaymentAvailable: boolean;
  advanceAvailable: boolean;
  advancePaymentPercent: number | null;
  balanceDueAt: string | null;
};

function ownDateSelection(ownDate: PublicOwnDate, date: string, now: Date): Selection {
  const start = travelDateStart(date);
  const advanceAvailable = ownDate.advanceEnabled && ownDate.fullPaymentRequiredWithinDays !== null
    && now.getTime() < getBalanceDueAt(start, ownDate.fullPaymentRequiredWithinDays).getTime();
  return {
    adultPricePaise: ownDate.adultPricePaise,
    childPricePaise: ownDate.childPricePaise,
    seatsAvailable: ownDate.maxTravellers,
    policyVersionId: ownDate.policyVersionId,
    fullPaymentAvailable: ownDate.fullPaymentAvailable,
    advanceAvailable,
    advancePaymentPercent: ownDate.advancePaymentPercent,
    balanceDueAt: ownDate.balanceDueDaysBeforeDeparture === null ? null : getBalanceDueAt(start, ownDate.balanceDueDaysBeforeDeparture).toISOString(),
  };
}

function choosePlan(selection: Selection | null, wanted: PayChoice): PayChoice {
  if (!selection) return "FULL";
  if (wanted !== "FULL" && selection.advanceAvailable) return wanted;
  if (selection.fullPaymentAvailable) return "FULL";
  return selection.advanceAvailable ? "ADVANCE" : "FULL";
}

function resize(list: Traveller[], length: number) {
  return Array.from({ length }, (_, index) => list[index] ?? { fullName: "", age: "" });
}

export function OnlineBookingForm() {
  const m = useMessages(bookingFormMessages);
  const { language } = useLanguage();
  const { packages, vehicleDetails } = useContent();
  const [packageSlug, setPackageSlug] = useState("");
  const [departures, setDepartures] = useState<PublicDeparture[] | null>(null);
  const [ownDate, setOwnDate] = useState<PublicOwnDate | null>(null);
  const [policies, setPolicies] = useState<Record<string, PolicyDocument>>({});
  // Reloads the dates (and their terms) after the server reports the terms changed.
  const [reloadCount, setReloadCount] = useState(0);
  // Acceptance belongs to one policy version: picking a date with other terms un-ticks it.
  const [acceptedVersionId, setAcceptedVersionId] = useState("");
  // "own" = the customer's own date; otherwise the id of a group date.
  const [departureId, setDepartureId] = useState("");
  const [travelDate, setTravelDate] = useState("");
  const [session, setSession] = useState<{ signedIn: boolean; email?: string | null } | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [adults, setAdults] = useState<Traveller[]>([{ fullName: "", age: "" }]);
  const [children, setChildren] = useState<Traveller[]>([]);
  const [pickupLocation, setPickupLocation] = useState("");
  const [specialRequirements, setSpecialRequirements] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [payChoice, setPayChoice] = useState<PayChoice>("FULL");
  const [customRupees, setCustomRupees] = useState("");
  // One key per booking attempt, reused on retries so a double-click or network retry cannot book twice.
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<CreatedBooking | null>(null);
  const [now] = useState(() => new Date());

  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get("package");
    // Any tour on the site, including tours added in the admin editor.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the URL once after hydration
    if (slug && packages.some((item) => item.slug === slug)) setPackageSlug(slug);
    fetch("/api/auth/session", { cache: "no-store" })
      .then((response) => response.json())
      .then((json) => {
        setSession(json);
        if (json.email) setEmail((current) => current || json.email);
      })
      .catch(() => setSession({ signedIn: false }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once on page load
  }, []);

  useEffect(() => {
    if (!packageSlug) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset while the new tour loads
    setDepartures(null);
    fetch(`/api/departures?package=${encodeURIComponent(packageSlug)}`, { cache: "no-store" })
      .then((response) => response.json())
      .then((json) => {
        if (cancelled) return;
        const list: PublicDeparture[] = json.departures ?? [];
        setDepartures(list);
        setOwnDate(json.ownDate ?? null);
        setPolicies(json.policies ?? {});
        // With no group dates, "choose your own date" is the only option, so pick it.
        if (!list.length && json.ownDate) setDepartureId("own");
      })
      .catch(() => {
        if (cancelled) return;
        setDepartures([]);
        setOwnDate(null);
      });
    return () => {
      cancelled = true;
    };
  }, [packageSlug, reloadCount]);

  const departure = departures?.find((item) => item.departureId === departureId) ?? null;
  const usingOwnDate = departureId === "own" && ownDate !== null;
  const selection: Selection | null = usingOwnDate
    ? travelDate ? ownDateSelection(ownDate, travelDate, now) : null
    : departure;
  const seatCount = adults.length + children.length;
  const policy = selection?.policyVersionId ? policies[selection.policyVersionId] ?? null : null;
  const plan = choosePlan(selection, payChoice);
  const planAvailable = plan === "FULL" ? Boolean(selection?.fullPaymentAvailable) : Boolean(selection?.advanceAvailable);
  const accepted = Boolean(policy) && acceptedVersionId === policy?.policyVersionId;
  const travelDateValid = !usingOwnDate || (travelDate >= ownDate.earliestDate && travelDate <= ownDate.latestDate);

  const estimate = useMemo(() => {
    if (!selection) return null;
    if (children.length > 0 && selection.childPricePaise === null) return { error: m.childPricing };
    const total = adults.length * selection.adultPricePaise + children.length * (selection.childPricePaise ?? 0);
    const minimum = selection.advancePaymentPercent !== null ? calculateAdvancePaise(total, selection.advancePaymentPercent) : total;
    const custom = Number(customRupees) * 100;
    const customValid = Number.isSafeInteger(custom) && custom >= minimum && custom < total;
    const dueNow = plan === "FULL" ? total : plan === "ADVANCE" ? minimum : customValid ? custom : minimum;
    return { total, minimum, dueNow, balance: total - dueNow, customValid };
  }, [selection, adults.length, children.length, plan, customRupees, m.childPricing]);

  const customInvalid = plan === "CUSTOM" && estimate !== null && !("error" in estimate) && !estimate.customValid;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!selection || !travelDateValid) return setError(m.chooseDeparture);
    if (!policy || !accepted) return setError(m.acceptTermsFirst);
    if (!estimate || "error" in estimate || customInvalid) return;
    setSubmitting(true);
    setError("");
    const requestKey = idempotencyKey || crypto.randomUUID();
    setIdempotencyKey(requestKey);
    const travellers = [
      ...adults.map((traveller) => ({ type: "ADULT", fullName: traveller.fullName })),
      ...children.map((traveller) => ({ type: "CHILD", fullName: traveller.fullName, age: traveller.age === "" ? undefined : Number(traveller.age) })),
    ];
    const requests = [vehicle ? m.preferredVehicle(vehicle) : "", specialRequirements.trim()].filter(Boolean).join("\n");
    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...(usingOwnDate ? { packageSlug, travelDate } : { departureId: departure!.departureId }),
          paymentPlan: plan === "FULL" ? "FULL" : "ADVANCE",
          ...(plan === "CUSTOM" ? { payNowPaise: estimate.dueNow } : {}),
          fullName,
          email,
          mobileNumber,
          adults: adults.length,
          children: children.length,
          travellers,
          pickupLocation: pickupLocation || undefined,
          specialRequirements: requests || undefined,
          idempotencyKey: requestKey,
          policyVersionId: policy.policyVersionId,
          policyAccepted: accepted,
        }),
      });
      const json = await response.json();
      if (response.status === 401) {
        setSession({ signedIn: false });
        return setError(m.signInAgain);
      }
      if (!response.ok) {
        // Nothing was saved for these errors, except a conflict, which needs a fresh request key.
        if (json.error?.code === "IDEMPOTENCY_CONFLICT" || json.error?.code === "SEAT_HOLD_EXPIRED") setIdempotencyKey("");
        if (["POLICY_CHANGED", "POLICY_UNAVAILABLE", "QUOTE_STALE"].includes(json.error?.code)) {
          // Show the prices and terms now in force; the customer must read and accept them again.
          setAcceptedVersionId("");
          setIdempotencyKey("");
          setReloadCount((count) => count + 1);
        }
        return setError(bookingErrorText(m.errors, json.error?.code, json.error?.message ?? m.failed));
      }
      setCreated(json.booking);
      setIdempotencyKey("");
    } catch {
      setError(m.network);
    } finally {
      setSubmitting(false);
    }
  }

  if (created) {
    return (
      <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-sm leading-6 text-slate-800 sm:p-8">
        <p className="text-xs font-bold tracking-wider text-emerald-700 uppercase">{m.seatsHeld}</p>
        <h2 className="mt-1 text-2xl font-bold text-blue-950">{created.reference}</h2>
        <p className="mt-3">{m.totals(formatInr(created.totalAmountPaise), formatInr(created.initialAmountDuePaise))}</p>
        {created.balanceDueAt && <p>{m.balanceBy(formatInr(created.balanceAmountDuePaise), formatIstDateTime(created.balanceDueAt, language))}</p>}
        <p className="mt-3">{m.heldUntil(formatIstDateTime(created.holdExpiresAt, language))}</p>
        <PayButton reference={created.reference} amountPaise={created.initialAmountDuePaise} kind="initial" className="mt-5" />
        <Link href="/account/bookings" className="mt-4 inline-block text-sm font-semibold text-blue-950 underline">{m.viewBookings}</Link>
      </div>
    );
  }

  const nothingOpen = departures !== null && departures.length === 0 && !ownDate;

  return (
    <div className="space-y-8">
      {vehicleDetails.length > 0 && (
        <FleetRow title={m.fleetTitle} hint={m.fleetHint} selectedLabel={m.fleetSelected} vehicles={vehicleDetails} selected={vehicle} onSelect={setVehicle} />
      )}

      <form onSubmit={handleSubmit} className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div>
          <label htmlFor="package" className={labelClass}>{m.tourPackage}</label>
          <select id="package" required value={packageSlug}
            onChange={(event) => { setPackageSlug(event.target.value); setDepartureId(""); setTravelDate(""); }} className={inputClass}>
            <option value="">{m.choosePackage}</option>
            {packages.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
        </div>

        {packageSlug && (
          <fieldset className="space-y-3">
            <legend className={labelClass}>{m.departureDate}</legend>
            {departures === null && <Skeleton rows={3} label={m.loadingDepartures} />}
            {nothingOpen && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                <p>{m.notOpenOnline}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {siteConfig.contactNumbers.map((number) => (
                    <a key={number} href={`tel:${number}`} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-950 px-3 py-2 text-xs font-bold text-amber-300">
                      <PhoneIcon className="h-3 w-3" /> {number}
                    </a>
                  ))}
                </div>
              </div>
            )}

            {departures && departures.length > 0 && (
              <div className="space-y-2">
                {ownDate && <p className="text-sm font-semibold text-slate-800">{m.groupDates}</p>}
                {departures.map((item) => (
                  <label key={item.departureId} className={`${choiceClass(departureId === item.departureId, item.seatsAvailable === 0)} justify-between`}>
                    <span className="flex items-center gap-3">
                      <input type="radio" name="departure" value={item.departureId} disabled={item.seatsAvailable === 0} checked={departureId === item.departureId} onChange={() => setDepartureId(item.departureId)} />
                      <span className="font-semibold text-slate-900">{formatIstDate(item.departureAt, language)}</span>
                    </span>
                    <span className="text-slate-600">{item.seatsAvailable === 0 ? m.full : m.seatsLeft(item.seatsAvailable)} · {formatInr(item.adultPricePaise)} {m.perAdult}</span>
                  </label>
                ))}
              </div>
            )}

            {ownDate && (
              <div className={`rounded-lg border p-4 ${usingOwnDate ? "border-blue-950 bg-blue-50" : "border-slate-300"}`}>
                <label className="flex cursor-pointer items-center gap-3 text-sm">
                  {departures && departures.length > 0 && (
                    <input type="radio" name="departure" value="own" checked={departureId === "own"} onChange={() => setDepartureId("own")} />
                  )}
                  <span className="font-semibold text-slate-900">{m.ownDate}</span>
                  <span className="ml-auto text-slate-600">
                    {formatInr(ownDate.adultPricePaise)} {m.perAdult}
                    {ownDate.childPricePaise !== null && <> · {formatInr(ownDate.childPricePaise)} {m.perChild}</>}
                  </span>
                </label>
                {usingOwnDate && (
                  <div className="mt-3">
                    <label htmlFor="travelDate" className="sr-only">{m.travelDate}</label>
                    <input id="travelDate" type="date" required min={ownDate.earliestDate} max={ownDate.latestDate} value={travelDate}
                      onChange={(event) => { setTravelDate(event.target.value); setError(""); }} className={`${inputClass} max-w-xs`} />
                    <p className="mt-1.5 text-xs text-slate-600">{m.ownDateHint(formatIstDate(`${ownDate.earliestDate}T12:00:00+05:30`, language))}</p>
                    {travelDate && !travelDateValid && <p role="alert" className="mt-1 text-xs text-red-600">{m.errors.INVALID_TRAVEL_DATE}</p>}
                  </div>
                )}
              </div>
            )}
          </fieldset>
        )}

        {selection && !selection.policyVersionId && (
          <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            {m.termsNotReady} {m.orCallUs}{" "}
            <a href={`tel:${siteConfig.primaryContactNumber}`} className="font-bold underline">{siteConfig.primaryContactNumber}</a>
          </div>
        )}

        {selection?.policyVersionId && policy && session && !session.signedIn && (
          <div className="rounded-xl bg-blue-50 p-4 text-sm text-slate-800">
            {m.signInToBook} <Link href={`/login?next=${encodeURIComponent(`/book?package=${packageSlug}`)}`} className="font-bold text-blue-950 underline">{m.signInWithEmail}</Link>
          </div>
        )}

        {selection?.policyVersionId && policy && session?.signedIn && travelDateValid && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="fullName" className={labelClass}>{m.leadName}</label>
                <input id="fullName" required minLength={2} maxLength={160} value={fullName} onChange={(event) => setFullName(event.target.value)} className={inputClass} autoComplete="name" />
              </div>
              <div>
                <label htmlFor="mobile" className={labelClass}>{m.mobile}</label>
                <input id="mobile" required inputMode="tel" pattern="[0-9+ \-]{7,24}" value={mobileNumber} onChange={(event) => setMobileNumber(event.target.value)} className={inputClass} autoComplete="tel" />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="bookingEmail" className={labelClass}>{m.email}</label>
                <input id="bookingEmail" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} className={inputClass} autoComplete="email" />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="adults" className={labelClass}>{m.adults}</label>
                <select id="adults" value={adults.length} onChange={(event) => setAdults((list) => resize(list, Number(event.target.value)))} className={inputClass}>
                  {Array.from({ length: 20 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="children" className={labelClass}>{m.children}</label>
                <select id="children" value={children.length} onChange={(event) => setChildren((list) => resize(list, Number(event.target.value)))} className={inputClass}>
                  {Array.from({ length: 21 }, (_, index) => <option key={index} value={index}>{index}</option>)}
                </select>
              </div>
            </div>
            {seatCount > selection.seatsAvailable && (
              <p role="alert" className="text-sm text-red-600">
                {usingOwnDate ? m.upToTravellers(selection.seatsAvailable) : m.onlySeatsLeft(selection.seatsAvailable)}
              </p>
            )}

            <fieldset className="space-y-3">
              <legend className={labelClass}>{m.travellerNames}</legend>
              {adults.map((traveller, index) => (
                <input key={`adult-${index}`} required minLength={2} maxLength={160} aria-label={m.adultName(index + 1)} placeholder={m.adultName(index + 1)} value={traveller.fullName}
                  onChange={(event) => setAdults((list) => list.map((item, i) => (i === index ? { ...item, fullName: event.target.value } : item)))} className={inputClass} />
              ))}
              {children.map((traveller, index) => (
                <div key={`child-${index}`} className="grid grid-cols-3 gap-2">
                  <input required minLength={2} maxLength={160} aria-label={m.childName(index + 1)} placeholder={m.childName(index + 1)} value={traveller.fullName}
                    onChange={(event) => setChildren((list) => list.map((item, i) => (i === index ? { ...item, fullName: event.target.value } : item)))} className={`${inputClass} col-span-2`} />
                  <input type="number" min={0} max={17} aria-label={m.childAge(index + 1)} placeholder={m.age} value={traveller.age}
                    onChange={(event) => setChildren((list) => list.map((item, i) => (i === index ? { ...item, age: event.target.value } : item)))} className={inputClass} />
                </div>
              ))}
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="pickup" className={labelClass}>{m.pickup}</label>
                <input id="pickup" maxLength={300} value={pickupLocation} onChange={(event) => setPickupLocation(event.target.value)} className={inputClass} />
              </div>
              <div>
                <label htmlFor="requests" className={labelClass}>{m.requests}</label>
                <input id="requests" maxLength={3900} value={specialRequirements} onChange={(event) => setSpecialRequirements(event.target.value)} className={inputClass} />
              </div>
            </div>

            <fieldset>
              <legend className={labelClass}>{m.payment}</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                <label className={choiceClass(plan === "FULL", !selection.fullPaymentAvailable)}>
                  <input type="radio" name="plan" disabled={!selection.fullPaymentAvailable} checked={plan === "FULL"} onChange={() => setPayChoice("FULL")} /> {m.payFull}
                </label>
                {policy.payment.advancePaymentEnabled && (
                  <>
                    <label className={choiceClass(plan === "ADVANCE", !selection.advanceAvailable)}>
                      <input type="radio" name="plan" disabled={!selection.advanceAvailable} checked={plan === "ADVANCE"} onChange={() => setPayChoice("ADVANCE")} />
                      {m.payPercent(selection.advancePaymentPercent ?? policy.payment.advancePaymentPercent)}
                    </label>
                    <label className={choiceClass(plan === "CUSTOM", !selection.advanceAvailable)}>
                      <input type="radio" name="plan" disabled={!selection.advanceAvailable} checked={plan === "CUSTOM"} onChange={() => setPayChoice("CUSTOM")} /> {m.payCustom}
                    </label>
                  </>
                )}
              </div>
              {plan === "CUSTOM" && estimate && !("error" in estimate) && (
                <div className="mt-3 max-w-xs">
                  <label htmlFor="customAmount" className="text-sm font-semibold text-slate-800">{m.customAmount}</label>
                  <input id="customAmount" inputMode="numeric" required value={customRupees}
                    onChange={(event) => setCustomRupees(event.target.value.replace(/[^0-9]/g, "").slice(0, 9))}
                    placeholder={String(Math.ceil(estimate.minimum / 100))} className={inputClass} />
                  <p className={`mt-1 text-xs ${customRupees && !estimate.customValid ? "text-red-600" : "text-slate-600"}`}>
                    {(customRupees && !estimate.customValid ? m.customAmountInvalid : m.customAmountHint)(formatInr(estimate.minimum), formatInr(estimate.total))}
                  </p>
                </div>
              )}
              <p className="mt-2 text-xs text-slate-600">
                {!selection.advanceAvailable && !selection.fullPaymentAvailable
                  ? m.closedForDate
                  : selection.advanceAvailable
                  ? m.advanceNote(formatIstDateTime(selection.balanceDueAt, language))
                  : policy.payment.advancePaymentEnabled
                    ? m.fullRequiredWithin(policy.payment.fullPaymentRequiredWithinDays)
                    : m.fullRequiredAlways}
              </p>
            </fieldset>

            {estimate && (
              <div className="rounded-xl bg-slate-50 p-4 text-sm">
                {"error" in estimate ? <p className="text-red-600">{estimate.error}</p> : (
                  <dl className="space-y-1">
                    <div className="flex justify-between"><dt>{m.total}</dt><dd className="font-semibold">{formatInr(estimate.total)}</dd></div>
                    <div className="flex justify-between"><dt>{m.dueNow}</dt><dd className="font-semibold">{formatInr(estimate.dueNow)}</dd></div>
                    {estimate.balance > 0 && <div className="flex justify-between"><dt>{m.balanceLater}</dt><dd>{formatInr(estimate.balance)}</dd></div>}
                    <p className="pt-2 text-xs text-slate-500">{m.finalAmount}</p>
                  </dl>
                )}
              </div>
            )}

            <section aria-labelledby="booking-terms-heading" className="space-y-3 rounded-xl border border-slate-200 p-4 text-sm">
              <h2 id="booking-terms-heading" className="font-bold text-blue-950">{m.termsHeading}</h2>
              <ul className="list-disc space-y-1 pl-5 text-slate-700">
                {policy.payment.advancePaymentEnabled && (
                  <li>{m.termsAdvance(policy.payment.advancePaymentPercent, policy.payment.balanceDueDaysBeforeDeparture)}</li>
                )}
                <li>{m.termsHold(policy.payment.holdDurationMinutes)}</li>
                <li>{m.termsCustomerCancel}</li>
                <li>{m.termsCompanyCancel}</li>
              </ul>
              <details className="rounded-lg bg-slate-50 p-3">
                <summary className="cursor-pointer font-semibold text-blue-950">{m.termsReadFull}</summary>
                <div className="mt-3"><PolicyTerms policy={policy} headingLevel={3} language={language} /></div>
              </details>
              <label className="flex items-start gap-3 font-semibold text-slate-900">
                <input type="checkbox" className="mt-1" checked={accepted} required
                  onChange={(event) => setAcceptedVersionId(event.target.checked ? policy.policyVersionId : "")} />
                <span>{m.termsAccept(policy.versionNumber)}</span>
              </label>
            </section>

            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <button type="submit"
              disabled={submitting || !accepted || !planAvailable || customInvalid || seatCount > selection.seatsAvailable || (estimate !== null && "error" in estimate)}
              className="w-full rounded-lg bg-amber-400 px-5 py-3 text-sm font-bold text-blue-950 shadow-sm transition hover:bg-amber-300 disabled:opacity-60">
              {submitting ? m.holding : m.book(policy.payment.holdDurationMinutes)}
            </button>
          </>
        )}
        {!(selection?.policyVersionId && policy && session?.signedIn && travelDateValid) && error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      </form>
    </div>
  );
}
