"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Props = { mode: "setup" | "code"; next: string };
type Enrolment = { factorId: string; qrCode: string; secret: string };

const inputClass = "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-center font-mono text-2xl tracking-[0.5em] text-blue-950 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200";
const buttonClass = "mt-4 w-full rounded-lg bg-blue-950 px-4 py-2.5 font-semibold text-white transition hover:bg-blue-900 disabled:opacity-60";

/** Sets up an authenticator app (once) or checks its 6-digit code, then opens the admin area. */
export function TwoStepForm({ mode, next }: Props) {
  const router = useRouter();
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function startSetup() {
    setBusy(true);
    setError(null);
    const supabase = createSupabaseBrowserClient();
    // Clear any half-finished set-up from an earlier visit, so a fresh QR code can be made.
    const { data: factors } = await supabase.auth.mfa.listFactors();
    for (const factor of factors?.all ?? []) {
      if (factor.factor_type === "totp" && factor.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: factor.id });
    }
    const { data, error: enrolError } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `SST admin ${Date.now()}` });
    setBusy(false);
    if (enrolError || !data) {
      setError("Could not start the set-up. Please refresh the page and try again.");
      return;
    }
    setEnrolment({ factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret });
  }

  async function verify(event: React.FormEvent) {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setError("Please type the 6 digits shown in your app.");
      return;
    }
    setBusy(true);
    setError(null);
    const supabase = createSupabaseBrowserClient();
    let factorId = enrolment?.factorId;
    if (!factorId) {
      const { data } = await supabase.auth.mfa.listFactors();
      factorId = data?.totp?.[0]?.id;
    }
    if (!factorId) {
      setBusy(false);
      setError("No authenticator is set up for this account. Please refresh the page.");
      return;
    }
    const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    if (verifyError) {
      setBusy(false);
      setCode("");
      setError(verifyError.status === 429
        ? "Too many tries. Please wait a minute and try again."
        : "That code did not match. Codes change every 30 seconds, so type the one showing now.");
      return;
    }
    router.replace(next);
    router.refresh();
  }

  async function signOut() {
    await fetch("/api/auth/sign-out", { method: "POST" }).catch(() => undefined);
    router.push("/login");
    router.refresh();
  }

  const codeForm = (
    <form onSubmit={verify} className="mt-5">
      <label htmlFor="two-step-code" className="text-sm font-semibold text-slate-700">6-digit code</label>
      <input
        id="two-step-code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={code}
        onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
        className={inputClass}
        autoFocus
      />
      <button type="submit" disabled={busy} className={buttonClass}>{busy ? "Checking…" : "Continue"}</button>
    </form>
  );

  return (
    <div>
      {mode === "setup" && !enrolment ? (
        <>
          <ol className="mt-5 list-decimal space-y-1.5 pl-5 text-sm text-slate-700">
            <li>Have an authenticator app ready: your iPhone&apos;s Passwords app, Google Authenticator or Microsoft Authenticator.</li>
            <li>Press the button below to show a QR code, and scan it with the app.</li>
            <li>Type the 6-digit code the app shows.</li>
          </ol>
          <button type="button" onClick={startSetup} disabled={busy} className={buttonClass}>{busy ? "Preparing…" : "Show my QR code"}</button>
        </>
      ) : null}

      {mode === "setup" && enrolment ? (
        <div className="mt-5">
          {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL made by Supabase, not a file to optimise */}
          <img src={enrolment.qrCode} alt="QR code to scan with your authenticator app" className="mx-auto h-48 w-48 rounded-lg border border-slate-200 bg-white p-2" />
          <p className="mt-3 text-center text-xs text-slate-500">Can&apos;t scan? Enter this key in the app instead:</p>
          <p className="mt-1 break-all rounded-md bg-slate-100 px-3 py-2 text-center font-mono text-sm text-slate-800 select-all">{enrolment.secret}</p>
          {codeForm}
        </div>
      ) : null}

      {mode === "code" ? codeForm : null}

      {error ? <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}

      <div className="mt-6 border-t border-slate-100 pt-4 text-xs text-slate-500">
        <p>Lost your phone? The owner can remove your authenticator in Supabase (Authentication → Users → your account), then you set it up again here.</p>
        <button type="button" onClick={signOut} className="mt-2 font-semibold text-blue-950 hover:underline">Sign out</button>
      </div>
    </div>
  );
}
