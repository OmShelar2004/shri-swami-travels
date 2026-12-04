"use client";

import { useState } from "react";
import { packages as englishPackages, vehicleDetails as englishVehicles } from "@/config/content";
import { useContent, useLanguage, useMessages } from "@/context/language-context";
import { enquiryFormMessages } from "@/i18n/messages/enquiry-form";
import { siteConfig } from "@/config/site";
import { PhoneIcon, WhatsAppIcon, CheckCircleIcon } from "@/components/icons";

const englishPackageNames = new Map(englishPackages.map((pkg) => [pkg.slug, pkg.name]));
const englishVehicleNames = englishVehicles.map((vehicle) => vehicle.name);

interface EnquiryFormProps {
  initialService?: "tour" | "vehicle" | "general";
  initialSelection?: string;
  compact?: boolean;
}

export function EnquiryForm({ initialService = "tour", initialSelection = "", compact = false }: EnquiryFormProps) {
  const m = useMessages(enquiryFormMessages);
  const { language } = useLanguage();
  const { packages, vehicleDetails } = useContent();
  const [serviceType, setServiceType] = useState<"tour" | "vehicle" | "general">(initialService);
  const [selection, setSelection] = useState(initialSelection);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [travelDate, setTravelDate] = useState("");
  const [travellers, setTravellers] = useState("");
  const [notes, setNotes] = useState("");
  const [website, setWebsite] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setErrorMessage(m.nameRequired);
      return;
    }
    const cleanPhone = phone.replace(/\D/g, "");
    if (cleanPhone.length < 10) {
      setErrorMessage(m.phoneInvalid);
      return;
    }
    setErrorMessage("");
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, phone, serviceType, selection, travelDate, travellers, notes, website }),
      });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) {
        // Server messages are in English, so other languages show the general message.
        setErrorMessage((language === "en" ? result?.error : undefined) ?? m.sendFailed);
        return;
      }
      setSubmitted(true);
    } catch {
      setErrorMessage(m.networkFailed);
    } finally {
      setIsSubmitting(false);
    }
  };

  const getWhatsAppMessage = () => {
    const lines = [
      `*New Travel Enquiry - Shri Swami Travels*`,
      `*Name:* ${fullName || "Traveller"}`,
      `*Phone:* ${phone}`,
      `*Service:* ${serviceType === "tour" ? "Tour Package" : serviceType === "vehicle" ? "Vehicle Rental" : "General Enquiry"}`,
      selection ? `*Preferred:* ${selection}` : "",
      travelDate ? `*Date:* ${travelDate}` : "",
      travellers ? `*Travellers / Capacity:* ${travellers}` : "",
      notes ? `*Notes:* ${notes}` : "",
    ].filter(Boolean);
    return encodeURIComponent(lines.join("\n"));
  };

  const handleWhatsAppRedirect = () => {
    const text = getWhatsAppMessage();
    const url = `https://wa.me/91${siteConfig.primaryContactNumber}?text=${text}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  if (submitted) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-center text-slate-900 sm:p-8">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-emerald-700">
          <CheckCircleIcon className="h-8 w-8" />
        </div>
        <h3 className="mt-4 text-xl font-bold text-blue-950">{m.thanks(fullName)}</h3>
        <p className="mt-2 text-sm leading-6 text-slate-700">
          {m.receivedBefore}{" "}
          <span className="font-semibold text-blue-950">{phone}</span> {m.receivedAfter}
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={handleWhatsAppRedirect}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"
          >
            <WhatsAppIcon className="h-4 w-4" /> {m.connectWhatsApp}
          </button>
          <a
            href={`tel:${siteConfig.primaryContactNumber}`}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-950 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-blue-900"
          >
            <PhoneIcon className="h-4 w-4" /> {m.call(siteConfig.primaryContactNumber)}
          </a>
        </div>

        <button
          type="button"
          onClick={() => setSubmitted(false)}
          className="mt-5 text-xs font-semibold text-slate-500 underline hover:text-slate-800"
        >
          {m.submitAnother}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <div>
        <h3 className="text-xl font-bold text-blue-950">{m.title}</h3>
        <p className="mt-1 text-xs text-slate-600">
          {m.intro}
        </p>
      </div>

      <input
        type="text"
        name="website"
        value={website}
        onChange={(event) => setWebsite(event.target.value)}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
      />

      {/* Service Type Selector */}
      <div>
        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">{m.lookingFor}</label>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {(
            [
              ["tour", m.tour],
              ["vehicle", m.vehicle],
              ["general", m.general],
            ] as const
          ).map(([type, label]) => (
            <button
              key={type}
              type="button"
              onClick={() => {
                setServiceType(type);
                setSelection("");
              }}
              className={`rounded-lg border px-3 py-2 text-xs font-bold transition ${
                serviceType === type
                  ? "border-blue-950 bg-blue-950 text-white shadow-sm"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Selection Dropdown */}
      {serviceType === "tour" && (
        <div>
          <label htmlFor="package-select" className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
            {m.selectPackage}
          </label>
          <select
            id="package-select"
            value={selection}
            onChange={(e) => setSelection(e.target.value)}
            className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-950 focus:ring-1 focus:ring-blue-950"
          >
            <option value="">{m.choosePackage}</option>
            {packages.map((pkg) => (
              // The value stays in English so the team receives the tour's usual name.
              <option key={pkg.slug} value={englishPackageNames.get(pkg.slug) ?? pkg.name}>
                {pkg.name} ({pkg.tag})
              </option>
            ))}
          </select>
        </div>
      )}

      {serviceType === "vehicle" && (
        <div>
          <label htmlFor="vehicle-select" className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
            {m.selectVehicle}
          </label>
          <select
            id="vehicle-select"
            value={selection}
            onChange={(e) => setSelection(e.target.value)}
            className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-950 focus:ring-1 focus:ring-blue-950"
          >
            <option value="">{m.chooseVehicle}</option>
            {vehicleDetails.map((v, index) => (
              <option key={v.image} value={englishVehicleNames[index]}>
                {v.name} ({v.capacity})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Name and Mobile */}
      <div className={`grid gap-4 ${compact ? "grid-cols-1" : "sm:grid-cols-2"}`}>
        <div>
          <label htmlFor="fullName" className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
            {m.fullName} <span className="text-red-500">*</span>
          </label>
          <input
            id="fullName"
            type="text"
            required
            placeholder={m.fullNamePlaceholder}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-950 focus:ring-1 focus:ring-blue-950"
          />
        </div>

        <div>
          <label htmlFor="phone" className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
            {m.mobile} <span className="text-red-500">*</span>
          </label>
          <input
            id="phone"
            type="tel"
            required
            placeholder={m.mobilePlaceholder}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-950 focus:ring-1 focus:ring-blue-950"
          />
        </div>
      </div>

      {/* Date & Travellers */}
      <div className={`grid gap-4 ${compact ? "grid-cols-1" : "sm:grid-cols-2"}`}>
        <div>
          <label htmlFor="travelDate" className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
            {m.travelDate}
          </label>
          <input
            id="travelDate"
            type="text"
            placeholder={m.travelDatePlaceholder}
            value={travelDate}
            onChange={(e) => setTravelDate(e.target.value)}
            className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-950 focus:ring-1 focus:ring-blue-950"
          />
        </div>

        <div>
          <label htmlFor="travellers" className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
            {m.travellers}
          </label>
          <input
            id="travellers"
            type="text"
            placeholder={m.travellersPlaceholder}
            value={travellers}
            onChange={(e) => setTravellers(e.target.value)}
            className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-950 focus:ring-1 focus:ring-blue-950"
          />
        </div>
      </div>

      {/* Notes / Special requirements */}
      <div>
        <label htmlFor="notes" className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
          {m.notes}
        </label>
        <textarea
          id="notes"
          rows={compact ? 2 : 3}
          placeholder={m.notesPlaceholder}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-950 focus:ring-1 focus:ring-blue-950"
        />
      </div>

      {errorMessage && (
        <p className="rounded-lg bg-red-50 p-3 text-xs font-semibold text-red-700">{errorMessage}</p>
      )}

      {/* Actions */}
      <div className="flex flex-col gap-3 pt-2 sm:flex-row">
        <button
          type="submit"
          disabled={isSubmitting}
          className="flex-1 rounded-lg bg-amber-400 px-6 py-3 text-center text-sm font-bold text-blue-950 shadow transition hover:bg-amber-300"
        >
          {isSubmitting ? m.sending : m.submit}
        </button>
        <button
          type="button"
          onClick={handleWhatsAppRedirect}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-600 bg-emerald-50 px-5 py-3 text-sm font-bold text-emerald-800 transition hover:bg-emerald-100"
        >
          <WhatsAppIcon className="h-4 w-4 text-emerald-600" /> {m.chatWhatsApp}
        </button>
      </div>

      <p className="text-center text-[11px] text-slate-500">
        {m.privacy}
      </p>
    </form>
  );
}

