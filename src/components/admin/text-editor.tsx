"use client";

import { useActionState, useEffect, useState } from "react";
import { saveTextAction, type ContentActionState } from "@/app/admin/content/actions";
import { readableTextPath } from "@/features/content/text-labels";
import type { TextEntry } from "@/i18n/editable";
import type { Language } from "@/i18n/language";
import { ContentMessage } from "./tour-editor";

export type TextRow = TextEntry & { groupLabel: string; saved: Partial<Record<Language, string>> };

const idle: ContentActionState = { status: "idle" };
const LANGUAGES: Language[] = ["en", "hi", "mr"];
const TRANSLATIONS: { id: Exclude<Language, "en">; label: string }[] = [
  { id: "hi", label: "हिन्दी (Hindi)" },
  { id: "mr", label: "मराठी (Marathi)" },
];
const field = "mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900";

export function TextEditor({ rows, showGroup }: { rows: TextRow[]; showGroup: boolean }) {
  if (rows.length === 0) return <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">Nothing found. Try a shorter word.</p>;
  return (
    <ul className="space-y-3">
      {rows.map((row) => <TextItem key={row.key} row={row} showGroup={showGroup} />)}
    </ul>
  );
}

function TextItem({ row, showGroup }: { row: TextRow; showGroup: boolean }) {
  const start = (language: Language) => row.saved[language] ?? row.original[language];
  const [values, setValues] = useState<Record<Language, string>>({ en: start("en"), hi: start("hi"), mr: start("mr") });
  const [state, action, saving] = useActionState(saveTextAction, idle);
  const [resetState, resetAction, resetting] = useActionState(saveTextAction, idle);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- show the original wording after a reset
    if (resetState.status === "saved") setValues({ ...row.original });
  }, [resetState, row.original]);

  const edited = Object.keys(row.saved).length > 0;
  const translationsEdited = row.saved.hi !== undefined || row.saved.mr !== undefined;
  const long = Math.max(...Object.values(row.original).map((value) => value.length)) > 90;
  const changed = LANGUAGES.some((language) => values[language] !== start(language));
  const englishChanged = values.en !== start("en");

  const box = (language: Language, id: string) => {
    const props = {
      id,
      value: values[language],
      maxLength: 4000,
      onChange: (event: { target: { value: string } }) => setValues({ ...values, [language]: event.target.value }),
      className: field,
    };
    return long ? <textarea {...props} rows={3} /> : <input {...props} />;
  };

  return (
    <li className={`rounded-2xl border bg-white p-4 shadow-xs ${edited ? "border-green-300" : "border-slate-200"}`}>
      <form action={action} className="space-y-3">
        <input type="hidden" name="payload" value={JSON.stringify({ key: row.key, values })} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={`${row.key}-en`} className="text-sm font-semibold text-slate-800">
            {showGroup && <span className="font-normal text-slate-500">{row.groupLabel} › </span>}
            {readableTextPath(row.path)}
          </label>
          {edited && <span className="rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-semibold text-green-800">Changed by you</span>}
        </div>
        {box("en", `${row.key}-en`)}
        {row.saved.en !== undefined && <p className="text-xs text-slate-500">Original: {row.original.en}</p>}

        <details open={translationsEdited} className="rounded-lg bg-slate-50 px-3 py-2">
          <summary className="cursor-pointer text-xs font-semibold text-slate-600">
            Hindi &amp; Marathi {translationsEdited ? "(changed)" : "(optional)"}
          </summary>
          <div className="mt-2 grid gap-3 md:grid-cols-2">
            {TRANSLATIONS.map(({ id, label }) => (
              <div key={id}>
                <label htmlFor={`${row.key}-${id}`} className="text-xs font-semibold text-slate-700">{label}</label>
                {box(id, `${row.key}-${id}`)}
                {row.saved[id] !== undefined && <p className="mt-1 text-xs text-slate-500">Original: {row.original[id]}</p>}
              </div>
            ))}
          </div>
        </details>
        {englishChanged && <p className="text-xs text-amber-800">You changed the English. Update the Hindi and Marathi too, or they keep the old wording.</p>}

        <div className="flex flex-wrap items-center gap-3">
          {changed && (
            <>
              <button type="submit" disabled={saving || !values.en.trim()} className="rounded-lg bg-amber-400 px-5 py-2 text-sm font-bold text-blue-950 hover:bg-amber-300 disabled:opacity-50">
                {saving ? "Saving…" : "Save"}
              </button>
              <button type="button" disabled={saving} onClick={() => setValues({ en: start("en"), hi: start("hi"), mr: start("mr") })} className="text-sm font-semibold text-slate-600 underline">
                Cancel
              </button>
            </>
          )}
          {edited && !changed && (
            <button type="submit" form={`reset-${row.key}`} disabled={saving || resetting} className="text-sm font-semibold text-slate-600 underline">
              {resetting ? "Working…" : "Back to original wording"}
            </button>
          )}
          {!values.en.trim() && <span className="text-xs text-red-600">English cannot be empty.</span>}
        </div>
        <ContentMessage state={resetState.status !== "idle" && state.status === "idle" ? resetState : state} />
      </form>
      <form id={`reset-${row.key}`} action={resetAction} className="hidden">
        <input type="hidden" name="payload" value={JSON.stringify({ key: row.key, values: { en: "", hi: "", mr: "" } })} />
      </form>
    </li>
  );
}
