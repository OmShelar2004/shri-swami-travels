"use client";

import { useEffect, useState } from "react";
import { PageHero } from "@/components/page-hero";
import { SiteLayout } from "@/components/site-layout";
import { useMessages } from "@/context/language-context";
import { accountMessages } from "@/i18n/messages/account";

const inputClass =
  "mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-950 focus:ring-1 focus:ring-blue-950";

export default function LoginPage() {
  const m = useMessages(accountMessages).login;
  const [email, setEmail] = useState("");
  const [next, setNext] = useState("/account/bookings");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const nextParam = params.get("next");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the URL once after hydration
    if (nextParam) setNext(nextParam);
    if (params.get("error") === "link") setMessage("link-expired");
  }, []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setState("sending");
    setMessage("");
    try {
      const response = await fetch("/api/auth/email-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, next }),
      });
      const json = await response.json();
      if (!response.ok) {
        setState("idle");
        const code = json.error?.code;
        setMessage(code === "INVALID_REQUEST" ? m.invalidEmail : code === "RATE_LIMITED" ? m.rateLimited : code === "UNAVAILABLE" ? m.unavailable : m.retry);
        return;
      }
      setState("sent");
      setMessage(m.sent);
    } catch {
      setState("idle");
      setMessage(m.network);
    }
  }

  return (
    <SiteLayout>
      <PageHero eyebrow={m.eyebrow} title={m.title} copy={m.copy} />
      <main className="bg-slate-50 py-12">
        <div className="mx-auto max-w-md px-5">
          {state === "sent" ? (
            <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-sm leading-6 text-slate-800 sm:p-8">
              <h2 className="text-xl font-bold text-blue-950">{m.checkEmail}</h2>
              <p className="mt-2">{message === "link-expired" ? m.linkExpired : message}</p>
              <p className="mt-2">{m.sameDevice}</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
              <div>
                <label htmlFor="email" className="block text-xs font-bold tracking-wider text-slate-700 uppercase">{m.emailLabel}</label>
                <input id="email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className={inputClass} placeholder={m.emailPlaceholder} />
              </div>
              {message && <p role="alert" className="text-sm text-red-600">{message === "link-expired" ? m.linkExpired : message}</p>}
              <button type="submit" disabled={state === "sending"} className="w-full rounded-lg bg-blue-950 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-blue-900 disabled:opacity-60">
                {state === "sending" ? m.sending : m.submit}
              </button>
            </form>
          )}
        </div>
      </main>
    </SiteLayout>
  );
}
