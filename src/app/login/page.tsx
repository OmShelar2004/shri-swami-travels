"use client";

import { useEffect, useState } from "react";
import { PageHero } from "@/components/page-hero";
import { SiteLayout } from "@/components/site-layout";

const inputClass =
  "mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-950 focus:ring-1 focus:ring-blue-950";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [next, setNext] = useState("/account/bookings");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const nextParam = params.get("next");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the URL once after hydration
    if (nextParam) setNext(nextParam);
    if (params.get("error") === "link") setMessage("That sign-in link has expired or was already used. Please request a new one.");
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
        setMessage(json.error?.message ?? "Please try again.");
        return;
      }
      setState("sent");
      setMessage(json.message);
    } catch {
      setState("idle");
      setMessage("Network error. Please check your connection and try again.");
    }
  }

  return (
    <SiteLayout>
      <PageHero eyebrow="Your account" title="Sign in" copy="We'll email you a one-time link. No password needed." />
      <main className="bg-slate-50 py-12">
        <div className="mx-auto max-w-md px-5">
          {state === "sent" ? (
            <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-sm leading-6 text-slate-800 sm:p-8">
              <h2 className="text-xl font-bold text-blue-950">Check your email</h2>
              <p className="mt-2">{message}</p>
              <p className="mt-2">Open the link on this device to finish signing in.</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
              <div>
                <label htmlFor="email" className="block text-xs font-bold tracking-wider text-slate-700 uppercase">Email address</label>
                <input id="email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className={inputClass} placeholder="you@example.com" />
              </div>
              {message && <p role="alert" className="text-sm text-red-600">{message}</p>}
              <button type="submit" disabled={state === "sending"} className="w-full rounded-lg bg-blue-950 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-blue-900 disabled:opacity-60">
                {state === "sending" ? "Sending…" : "Email me a sign-in link"}
              </button>
            </form>
          )}
        </div>
      </main>
    </SiteLayout>
  );
}
