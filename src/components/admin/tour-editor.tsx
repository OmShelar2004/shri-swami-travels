"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { resetTourAction, saveTourAction, type ContentActionState } from "@/app/admin/content/actions";
import type { TourEditInput } from "@/features/content/content-schema";
import { TOUR_CATEGORIES, type TourText } from "@/features/content/content-types";
import type { Language } from "@/i18n/language";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

const input = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const label = "block text-sm font-semibold text-slate-800";
const hint = "mt-1 text-xs text-slate-500";
const fieldset = "space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs";
const idle: ContentActionState = { status: "idle" };

const LANGUAGE_TABS: { id: Language; label: string }[] = [
  { id: "en", label: "English (required)" },
  { id: "hi", label: "हिन्दी (optional)" },
  { id: "mr", label: "मराठी (optional)" },
];
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** In the form, lists are edited one item per line. */
type TextForm = Omit<TourText, "highlights" | "inclusions"> & { highlights: string; inclusions: string };

function toForm(text: TourText): TextForm {
  return { ...text, highlights: text.highlights.join("\n"), inclusions: text.inclusions.join("\n") };
}
function fromForm(text: TextForm, dayCount: number): TourText {
  const lines = (value: string) => value.split("\n").map((item) => item.trim()).filter(Boolean);
  const days = Array.from({ length: dayCount }, (_, index) => text.itinerary[index] ?? { day: "", title: "", desc: "" });
  return { ...text, highlights: lines(text.highlights), inclusions: lines(text.inclusions), itinerary: days };
}
const slugFrom = (name: string) =>
  name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);

export function TourEditor({ initial, isNew, isBuiltIn, isEdited, canSave }: { initial: TourEditInput; isNew: boolean; isBuiltIn: boolean; isEdited: boolean; canSave: boolean }) {
  const router = useRouter();
  const [tour, setTour] = useState(initial);
  const [text, setText] = useState<Record<Language, TextForm>>({
    en: toForm(initial.content.en),
    hi: toForm(initial.content.hi as TourText),
    mr: toForm(initial.content.mr as TourText),
  });
  const [tab, setTab] = useState<Language>("en");
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [uploading, setUploading] = useState<"" | "image" | "poster">("");
  const [uploadError, setUploadError] = useState("");
  const [state, saveAction, saving] = useActionState(saveTourAction, idle);
  const [resetState, resetAction, resetting] = useActionState(resetTourAction, idle);

  const dayCount = text.en.itinerary.length;
  const english = fromForm(text.en, dayCount);
  const payload = JSON.stringify({
    isNew,
    tour: {
      ...tour,
      content: {
        // The photo description is optional in the form; the tour name is a fair fallback.
        en: { ...english, imageAlt: english.imageAlt.trim() || english.name },
        hi: fromForm(text.hi, dayCount),
        mr: fromForm(text.mr, dayCount),
      },
    },
  });

  // Warn before leaving the page with changes that are not saved yet.
  const [savedPayload, setSavedPayload] = useState(payload);
  const [submitted, setSubmitted] = useState(payload);
  const unsaved = payload !== savedPayload;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- what was just saved is the new starting point
    if (state.status === "saved") setSavedPayload(submitted);
  }, [state, submitted]);
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  useEffect(() => {
    if (state.status === "saved" && isNew) router.replace(`/admin/content/tours/${tour.slug}`);
  }, [state, isNew, router, tour.slug]);
  useEffect(() => {
    if (resetState.status === "saved") {
      router.replace(isBuiltIn ? `/admin/content/tours/${tour.slug}` : "/admin/content/tours");
      router.refresh();
    }
  }, [resetState, isBuiltIn, router, tour.slug]);

  const setWords = (language: Language, patch: Partial<TextForm>) => setText((current) => ({ ...current, [language]: { ...current[language], ...patch } }));
  const setDay = (language: Language, index: number, patch: Partial<TourText["itinerary"][number]>) =>
    setText((current) => {
      const days = Array.from({ length: dayCount }, (_, i) => current[language].itinerary[i] ?? { day: "", title: "", desc: "" });
      days[index] = { ...days[index], ...patch };
      return { ...current, [language]: { ...current[language], itinerary: days } };
    });
  const addDay = () =>
    setText((current) => ({
      ...current,
      en: { ...current.en, itinerary: [...current.en.itinerary, { day: `Day ${current.en.itinerary.length + 1}`, title: "", desc: "" }] },
    }));
  const removeDay = (index: number) =>
    setText((current) => {
      const drop = (form: TextForm) => ({ ...form, itinerary: form.itinerary.filter((_, i) => i !== index) });
      return { en: drop(current.en), hi: drop(current.hi), mr: drop(current.mr) };
    });

  async function uploadPhoto(file: File | undefined, kind: "image" | "poster") {
    setUploadError("");
    if (!file) return;
    const extension = PHOTO_TYPES[file.type];
    if (!extension) return setUploadError("Please choose a JPG, PNG or WebP photo.");
    if (file.size > MAX_PHOTO_BYTES) return setUploadError("That photo is larger than 5 MB. Please choose a smaller one.");
    const folder = slugFrom(tour.slug) || "new-tour";
    const path = `tours/${folder}/${kind}-${Date.now()}.${extension}`;
    setUploading(kind);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.storage.from("site-media").upload(path, file, { cacheControl: "31536000", contentType: file.type, upsert: false });
      if (error) return setUploadError("The photo could not be uploaded. Check you are still signed in, then try again.");
      const url = supabase.storage.from("site-media").getPublicUrl(path).data.publicUrl;
      setTour((current) => (kind === "image" ? { ...current, imageUrl: url } : { ...current, posterUrl: url }));
    } catch {
      setUploadError("The photo could not be uploaded. Please check your internet connection.");
    } finally {
      setUploading("");
    }
  }

  const words = text[tab];
  const optional = tab !== "en";
  const en = text.en;
  const onSlider = tour.destinationOrder !== null;

  return (
    <div className="space-y-6">
      <form action={saveAction} onSubmit={() => setSubmitted(payload)} className="space-y-6">
        <input type="hidden" name="payload" value={payload} />

        <Step number={1} title="Main photo">
          <PhotoField note="Shown on the tour card, the Destinations slider and the top of the tour page. A wide landscape photo works best. JPG, PNG or WebP, up to 5 MB."
            url={tour.imageUrl} busy={uploading === "image"} disabled={!canSave} onFile={(file) => uploadPhoto(file, "image")} />
          {uploadError && <p role="alert" className="text-sm font-semibold text-red-600">{uploadError}</p>}
        </Step>

        <Step number={2} title="Tour details">
          <div role="tablist" aria-label="Language" className="flex flex-wrap gap-2">
            {LANGUAGE_TABS.map((item) => (
              <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold ${tab === item.id ? "bg-blue-950 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
                {item.label}
              </button>
            ))}
          </div>
          {optional && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Translation is optional. Any box you leave empty shows the English (the grey text) to visitors who chose this language.
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput id={`name-${tab}`} title="Tour name" required={!optional} max={120} value={words.name} placeholder={optional ? en.name : "e.g. Lonavala Khandala"}
              onChange={(value) => {
                setWords(tab, { name: value });
                if (tab === "en" && isNew && !slugTouched) setTour((current) => ({ ...current, slug: slugFrom(value) }));
              }} />
            <TextInput id={`duration-${tab}`} title="How long" required={!optional} max={120} value={words.duration} placeholder={optional ? en.duration : "e.g. 2 nights / 3 days"} onChange={(value) => setWords(tab, { duration: value })} />
            <TextInput id={`tag-${tab}`} title="Small label above the name" required={!optional} max={80} value={words.tag} placeholder={optional ? en.tag : "e.g. Hill getaway"} onChange={(value) => setWords(tab, { tag: value })} />
            {!optional && (
              <div>
                <label htmlFor="category" className={label}>Type of tour</label>
                <select id="category" value={tour.category} onChange={(event) => setTour({ ...tour, category: event.target.value as TourEditInput["category"] })} className={input}>
                  {TOUR_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
                </select>
              </div>
            )}
          </div>
          <TextArea id={`summary-${tab}`} title="Short description" required={!optional} max={600} rows={3} value={words.summary} placeholder={optional ? en.summary : "One or two sentences about the tour."} onChange={(value) => setWords(tab, { summary: value })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextArea id={`highlights-${tab}`} title="Highlights" note="One per line." rows={5} max={4000} value={words.highlights} placeholder={optional ? en.highlights : "Arthur's Seat viewpoint\nVenna Lake boating"} onChange={(value) => setWords(tab, { highlights: value })} />
            <TextArea id={`inclusions-${tab}`} title="What's included" note="One per line." rows={5} max={6000} value={words.inclusions} placeholder={optional ? en.inclusions : "AC vehicle\nDriver and fuel"} onChange={(value) => setWords(tab, { inclusions: value })} />
          </div>
        </Step>

        <Step number={3} title="Day-by-day plan" note={optional ? "Showing the translation. Add or remove days on the English tab." : "Optional. Leave it empty for tours without a fixed plan."}>
          {en.itinerary.map((englishDay, index) => {
            const day = words.itinerary[index] ?? { day: "", title: "", desc: "" };
            return (
              <div key={index} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-blue-950">{englishDay.day || `Day ${index + 1}`}</p>
                  {!optional && <button type="button" onClick={() => removeDay(index)} className="text-xs font-semibold text-red-700 underline">Remove</button>}
                </div>
                <div className="mt-2 grid gap-3 sm:grid-cols-[9rem_1fr]">
                  <TextInput id={`day-${tab}-${index}`} title="Label" max={40} value={day.day} placeholder={optional ? englishDay.day : "Day 1"} onChange={(value) => setDay(tab, index, { day: value })} />
                  <TextInput id={`title-${tab}-${index}`} title="Title" required={!optional} max={160} value={day.title} placeholder={optional ? englishDay.title : "e.g. Arrival and Venna Lake"} onChange={(value) => setDay(tab, index, { title: value })} />
                </div>
                <TextArea id={`desc-${tab}-${index}`} title="What happens" required={!optional} max={2000} rows={2} value={day.desc} placeholder={optional ? englishDay.desc : ""} onChange={(value) => setDay(tab, index, { desc: value })} />
              </div>
            );
          })}
          {!optional && en.itinerary.length < 30 && (
            <button type="button" onClick={addDay} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-blue-950 hover:bg-slate-50">+ Add a day</button>
          )}
        </Step>

        <Step number={4} title="Where it shows">
          <Toggle checked={!tour.isHidden} onChange={(on) => setTour({ ...tour, isHidden: !on })}
            title="Show this tour on the website" note="Turn off to hide it everywhere for now. You can turn it back on any time." />
          {!tour.isHidden && (
            <>
              <Toggle checked={tour.listOnToursPage} onChange={(on) => setTour({ ...tour, listOnToursPage: on })}
                title="List it on the Tours page" note="When off, it still has its own page (for links and the Destinations slider)." />
              <div className="flex flex-wrap items-center gap-3">
                <Toggle checked={onSlider} onChange={(on) => setTour({ ...tour, destinationOrder: on ? 9 : null })}
                  title="Show it on the Destinations slider" note="The big photo slider on the Destinations page." />
                {onSlider && (
                  <label className="flex items-center gap-2 pl-12 text-sm sm:pl-0">
                    <span className="text-slate-700">Position</span>
                    <input type="number" min={1} max={99} value={tour.destinationOrder ?? 1}
                      onChange={(event) => setTour({ ...tour, destinationOrder: Math.min(99, Math.max(1, Number(event.target.value) || 1)) })}
                      className="w-20 rounded-lg border border-slate-300 px-2 py-1" />
                    <span className="text-xs text-slate-500">1 = first</span>
                  </label>
                )}
              </div>
            </>
          )}
        </Step>

        <details className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <summary className="cursor-pointer font-bold text-blue-950">More options <span className="text-sm font-normal text-slate-500">(not needed for most tours)</span></summary>
          <div className="mt-4 space-y-5">
            <div className="max-w-md">
              <label htmlFor="slug" className={label}>Web address</label>
              <div className="mt-1 flex items-center rounded-lg border border-slate-300 bg-slate-50 text-sm">
                <span className="pl-3 text-slate-500">/packages/</span>
                <input id="slug" disabled={!isNew} value={tour.slug} maxLength={80}
                  onChange={(event) => { setSlugTouched(true); setTour({ ...tour, slug: slugFrom(event.target.value) }); }}
                  className="w-full rounded-r-lg bg-white px-2 py-2 disabled:bg-slate-50 disabled:text-slate-500" />
              </div>
              <p className={hint}>{isNew ? "Made from the English name. It cannot be changed after saving." : "Cannot be changed."}</p>
            </div>
            <TextInput id={`alt-${tab}`} title="Photo description" note="Read out to blind visitors and used by Google. Leave empty to use the tour name." max={300}
              value={words.imageAlt} placeholder={optional ? en.imageAlt || en.name : "e.g. Hills covered in mist at sunrise"} onChange={(value) => setWords(tab, { imageAlt: value })} />
            <TextInput id={`slide-${tab}`} title="Shorter name for the Destinations slider" note="Leave empty to use the tour name." max={60}
              value={words.slideName} placeholder={optional ? en.slideName || en.name : en.name} onChange={(value) => setWords(tab, { slideName: value })} />
            <div className="max-w-md">
              <PhotoField title="Poster" note="A wide 16:9 poster with the tour name on it. Tours with a poster are listed first on the Tours page."
                url={tour.posterUrl} busy={uploading === "poster"} disabled={!canSave} onFile={(file) => uploadPhoto(file, "poster")}
                onRemove={tour.posterUrl ? () => setTour({ ...tour, posterUrl: null }) : undefined} />
            </div>
          </div>
        </details>

        <div className="sticky bottom-0 z-10 -mx-1 space-y-2 border-t border-slate-200 bg-slate-50/95 px-1 py-3 backdrop-blur">
          <ContentMessage state={state} />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <button type="submit" disabled={!canSave || saving || uploading !== "" || !tour.imageUrl}
              className="rounded-lg bg-amber-400 px-6 py-2.5 text-sm font-bold text-blue-950 shadow-sm hover:bg-amber-300 disabled:opacity-60">
              {saving ? "Saving…" : isNew ? "Save and add to the website" : "Save changes"}
            </button>
            {!canSave ? (
              <span className="text-xs text-slate-600">Saving is switched off until the database setup is done.</span>
            ) : !tour.imageUrl ? (
              <span className="text-xs text-slate-600">Add a main photo to save.</span>
            ) : unsaved ? (
              <span className="text-xs font-semibold text-amber-800">You have changes that are not saved yet.</span>
            ) : null}
            {!isNew && !tour.isHidden && <Link href={`/packages/${tour.slug}`} target="_blank" className="ml-auto hidden text-sm font-semibold text-blue-950 underline sm:inline">View on website ↗</Link>}
          </div>
        </div>
      </form>

      {(isEdited || (!isNew && !isBuiltIn)) && (
        <form action={resetAction} onSubmit={(event) => {
          const question = isBuiltIn ? "Undo all your changes to this tour and go back to the original?" : "Delete this tour from the website? This cannot be undone.";
          if (!window.confirm(question)) event.preventDefault();
        }} className="rounded-2xl border border-red-200 bg-white p-5 text-sm">
          <input type="hidden" name="slug" value={tour.slug} />
          <h2 className="font-bold text-red-800">{isBuiltIn ? "Go back to the original" : "Delete this tour"}</h2>
          <p className="mt-1 text-slate-600">
            {isBuiltIn ? "Removes all your changes to this tour. The website shows it as it was built." : "Removes the tour from the website for good. To remove it only for a while, turn off “Show this tour on the website” instead."}
          </p>
          <ContentMessage state={resetState} />
          <button type="submit" disabled={resetting} className="mt-3 rounded-lg border border-red-300 px-4 py-2 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60">
            {resetting ? "Working…" : isBuiltIn ? "Undo my changes" : "Delete tour"}
          </button>
        </form>
      )}
    </div>
  );
}

function Step({ number, title, note, children }: { number: number; title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className={fieldset}>
      <div className="flex items-start gap-3">
        <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-blue-950 text-sm font-bold text-white">{number}</span>
        <div>
          <h2 className="text-lg font-bold text-blue-950">{title}</h2>
          {note && <p className="text-xs text-slate-500">{note}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

function Toggle({ checked, onChange, title, note }: { checked: boolean; onChange: (on: boolean) => void; title: string; note: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm">
      <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} className="peer sr-only" />
      <span aria-hidden className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition peer-focus-visible:ring-2 peer-focus-visible:ring-blue-950 peer-focus-visible:ring-offset-2 ${checked ? "bg-green-600" : "bg-slate-300"}`}>
        <span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-all ${checked ? "left-[1.125rem]" : "left-0.5"}`} />
      </span>
      <span><span className="font-semibold text-slate-900">{title}</span><br /><span className="text-slate-500">{note}</span></span>
    </label>
  );
}

export function ContentMessage({ state }: { state: ContentActionState }) {
  if (state.status === "idle") return null;
  const tone = state.status === "saved" ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-700";
  return (
    <div role={state.status === "error" ? "alert" : "status"} className={`mt-2 rounded-lg border px-4 py-3 text-sm ${tone}`}>
      <p className="font-semibold">{state.message}</p>
      {state.errors && state.errors.length > 0 && <ul className="mt-1 list-disc pl-5">{state.errors.map((error) => <li key={error}>{error}</li>)}</ul>}
    </div>
  );
}

function PhotoField({ title, note, url, busy, disabled, onFile, onRemove }: { title?: string; note: string; url: string | null; busy: boolean; disabled: boolean; onFile: (file: File | undefined) => void; onRemove?: () => void }) {
  return (
    <div className="max-w-xl">
      {title && <p className={label}>{title}</p>}
      <div className="relative mt-2 aspect-video overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-100">
        {url ? <Image src={url} alt="" fill unoptimized className="object-cover" sizes="400px" /> : <span className="absolute inset-0 grid place-items-center text-xs text-slate-500">No photo yet</span>}
        {busy && <span className="absolute inset-0 grid place-items-center bg-white/80 text-sm font-semibold text-blue-950">Uploading…</span>}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <label className={`rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-blue-950 ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-slate-50"}`}>
          {url ? "Change photo" : "Choose a photo"}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy || disabled}
            onChange={(event) => { onFile(event.target.files?.[0]); event.target.value = ""; }} />
        </label>
        {onRemove && <button type="button" onClick={onRemove} className="text-sm font-semibold text-red-700 underline">Remove</button>}
      </div>
      <p className={hint}>{note}</p>
    </div>
  );
}

function TextInput({ id, title, note, value, onChange, placeholder, required, max }: { id: string; title: string; note?: string; value: string; onChange: (value: string) => void; placeholder?: string; required?: boolean; max: number }) {
  return (
    <div>
      <label htmlFor={id} className={label}>{title}</label>
      <input id={id} value={value} required={required} maxLength={max} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} className={input} />
      {note && <p className={hint}>{note}</p>}
    </div>
  );
}

function TextArea({ id, title, note, value, onChange, placeholder, required, max, rows }: { id: string; title: string; note?: string; value: string; onChange: (value: string) => void; placeholder?: string; required?: boolean; max: number; rows: number }) {
  return (
    <div>
      <label htmlFor={id} className={label}>{title}{note && <span className="ml-1 font-normal text-slate-500">{note}</span>}</label>
      <textarea id={id} value={value} required={required} maxLength={max} rows={rows} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} className={input} />
    </div>
  );
}
