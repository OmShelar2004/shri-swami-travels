"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { useMessages } from "@/context/language-context";
import { authMessages, type AuthMessages } from "@/i18n/messages/auth";

const inputClass =
  "block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-950 focus:ring-1 focus:ring-blue-950";
const labelClass = "block text-xs font-bold tracking-wider text-slate-700 uppercase";
const cardClass = "space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8";
const buttonClass =
  "w-full rounded-lg bg-blue-950 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-blue-900 disabled:opacity-60";
const linkClass = "font-bold text-blue-950 underline underline-offset-2 hover:text-blue-800";

type ErrorKey = keyof AuthMessages["errors"];
type ApiResult = { ok: true; json: Record<string, unknown> } | { ok: false; code: ErrorKey };

async function postJson(url: string, body: object): Promise<ApiResult> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await response.json().catch(() => ({}));
    if (response.ok) return { ok: true, json };
    const code = json?.error?.code;
    return { ok: false, code: typeof code === "string" && code in authMessages.en.errors ? (code as ErrorKey) : "RETRY" };
  } catch {
    return { ok: false, code: "NETWORK" };
  }
}

function withNext(path: string, next: string) {
  return next === "/account/bookings" ? path : `${path}?next=${encodeURIComponent(next)}`;
}

function EmailField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const m = useMessages(authMessages);
  return (
    <div>
      <label htmlFor="email" className={labelClass}>{m.emailLabel}</label>
      <input id="email" type="email" required autoComplete="email" inputMode="email" value={value} onChange={(event) => onChange(event.target.value)} className={`mt-1.5 ${inputClass}`} placeholder={m.emailPlaceholder} />
    </div>
  );
}

function PasswordField({ label, value, onChange, autoComplete, hint }: { label: string; value: string; onChange: (value: string) => void; autoComplete: "current-password" | "new-password"; hint?: string }) {
  const m = useMessages(authMessages);
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <div className="relative mt-1.5">
        <input id={id} type={visible ? "text" : "password"} required autoComplete={autoComplete} value={value} onChange={(event) => onChange(event.target.value)} className={`${inputClass} pr-20`} aria-describedby={hint ? `${id}-hint` : undefined} />
        <button type="button" onClick={() => setVisible((v) => !v)} aria-pressed={visible} className="absolute inset-y-0 right-0 px-3.5 text-xs font-bold text-blue-950 hover:text-blue-800">
          {visible ? m.hidePassword : m.showPassword}
        </button>
      </div>
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function Alert({ text, tone = "error" }: { text: string; tone?: "error" | "info" }) {
  if (!text) return null;
  return tone === "error"
    ? <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{text}</p>
    : <p role="status" className="rounded-lg bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">{text}</p>;
}

/** Checks the password rules in the browser too, so mistakes show before anything is sent. */
function passwordProblem(password: string, confirm: string): ErrorKey | null {
  if (password.length < 8) return "PASSWORD_TOO_SHORT";
  if (new TextEncoder().encode(password).length > 72) return "PASSWORD_TOO_LONG";
  if (password !== confirm) return "PASSWORD_MISMATCH";
  return null;
}

export type LoginNotice = "confirmed" | "confirm-failed" | "link-expired" | null;

export function LoginForm({ next, notice }: { next: string; notice: LoginNotice }) {
  const m = useMessages(authMessages);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [resendState, setResendState] = useState<"idle" | "sending" | "sent">("idle");

  const noticeText = {
    confirmed: m.login.confirmed,
    "confirm-failed": m.login.confirmFailed,
    "link-expired": m.login.linkExpired,
  } as const;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setResendState("idle");
    const result = await postJson("/api/auth/sign-in", { email, password, next });
    if (result.ok) {
      window.location.assign(typeof result.json.next === "string" ? result.json.next : next);
      return;
    }
    setBusy(false);
    setError(result.code);
  }

  async function resend() {
    setResendState("sending");
    const result = await postJson("/api/auth/resend-confirmation", { email, next });
    if (result.ok) {
      setResendState("sent");
    } else {
      setResendState("idle");
      setError(result.code);
    }
  }

  return (
    <form onSubmit={handleSubmit} className={cardClass}>
      {notice && <Alert tone={notice === "confirmed" ? "info" : "error"} text={noticeText[notice]} />}
      <EmailField value={email} onChange={setEmail} />
      <div>
        <PasswordField label={m.passwordLabel} value={password} onChange={setPassword} autoComplete="current-password" />
        <p className="mt-2 text-right text-sm">
          <Link href="/forgot-password" className={linkClass}>{m.login.forgot}</Link>
        </p>
      </div>
      {error && <Alert text={m.errors[error]} />}
      {error === "EMAIL_NOT_CONFIRMED" && resendState !== "sent" && (
        <button type="button" onClick={resend} disabled={resendState === "sending"} className={`text-sm ${linkClass} disabled:opacity-60`}>
          {resendState === "sending" ? m.login.resending : m.login.resend}
        </button>
      )}
      {resendState === "sent" && <Alert tone="info" text={m.login.resent} />}
      <button type="submit" disabled={busy} className={buttonClass}>{busy ? m.login.submitting : m.login.submit}</button>
      <p className="text-center text-sm text-slate-600">
        {m.login.noAccount} <Link href={withNext("/signup", next)} className={linkClass}>{m.login.createAccount}</Link>
      </p>
    </form>
  );
}

export function SignUpForm({ next }: { next: string }) {
  const m = useMessages(authMessages);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resendState, setResendState] = useState<"idle" | "sending" | "sent">("idle");

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const problem = passwordProblem(password, confirm);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    const result = await postJson("/api/auth/sign-up", { email, password, next });
    setBusy(false);
    if (!result.ok) {
      setError(result.code);
      return;
    }
    if (result.json.signedIn === true) {
      window.location.assign(typeof result.json.next === "string" ? result.json.next : next);
      return;
    }
    setPassword("");
    setConfirm("");
    setSentTo(email.trim());
  }

  async function resend() {
    if (!sentTo) return;
    setResendState("sending");
    setError(null);
    const result = await postJson("/api/auth/resend-confirmation", { email: sentTo, next });
    if (result.ok) {
      setResendState("sent");
    } else {
      setResendState("idle");
      setError(result.code);
    }
  }

  if (sentTo) {
    return (
      <div role="status" className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-sm leading-6 text-slate-800 sm:p-8">
        <h2 className="text-xl font-bold text-blue-950">{m.signup.checkEmail}</h2>
        <p>{m.signup.sent(sentTo)}</p>
        <p>{m.signup.sameBrowser}</p>
        <p>{m.signup.spam}</p>
        <p>{m.signup.existing}</p>
        {error && <Alert text={m.errors[error]} />}
        {resendState === "sent" ? (
          <Alert tone="info" text={m.signup.resent} />
        ) : (
          <button type="button" onClick={resend} disabled={resendState === "sending"} className={`${linkClass} disabled:opacity-60`}>
            {resendState === "sending" ? m.signup.resending : m.signup.resend}
          </button>
        )}
        <p>
          <Link href={withNext("/login", next)} className={linkClass}>{m.signup.signIn}</Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={cardClass}>
      <EmailField value={email} onChange={setEmail} />
      <PasswordField label={m.passwordLabel} value={password} onChange={setPassword} autoComplete="new-password" hint={m.passwordHint} />
      <PasswordField label={m.confirmPasswordLabel} value={confirm} onChange={setConfirm} autoComplete="new-password" />
      {error && <Alert text={m.errors[error]} />}
      <button type="submit" disabled={busy} className={buttonClass}>{busy ? m.signup.submitting : m.signup.submit}</button>
      <p className="text-center text-sm text-slate-600">
        {m.signup.haveAccount} <Link href={withNext("/login", next)} className={linkClass}>{m.signup.signIn}</Link>
      </p>
    </form>
  );
}

export function ForgotPasswordForm({ linkExpired }: { linkExpired: boolean }) {
  const m = useMessages(authMessages);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [sent, setSent] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await postJson("/api/auth/forgot-password", { email });
    setBusy(false);
    if (result.ok) setSent(true);
    else setError(result.code);
  }

  if (sent) {
    return (
      <div role="status" className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-sm leading-6 text-slate-800 sm:p-8">
        <h2 className="text-xl font-bold text-blue-950">{m.forgot.checkEmail}</h2>
        <p>{m.forgot.sent}</p>
        <p>{m.forgot.sameBrowser}</p>
        <p>{m.signup.spam}</p>
        <p><Link href="/login" className={linkClass}>{m.forgot.back}</Link></p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={cardClass}>
      {linkExpired && <Alert text={m.forgot.linkExpired} />}
      <EmailField value={email} onChange={setEmail} />
      {error && <Alert text={m.errors[error]} />}
      <button type="submit" disabled={busy} className={buttonClass}>{busy ? m.forgot.submitting : m.forgot.submit}</button>
      <p className="text-center text-sm"><Link href="/login" className={linkClass}>{m.forgot.back}</Link></p>
    </form>
  );
}

export function ResetPasswordForm() {
  const m = useMessages(authMessages);
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [done, setDone] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const problem = passwordProblem(password, confirm);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    const result = await postJson("/api/auth/update-password", { password });
    if (result.ok) {
      setDone(true);
      router.replace("/account/bookings");
      router.refresh();
      return;
    }
    setBusy(false);
    setError(result.code);
  }

  if (done) return <Alert tone="info" text={m.reset.done} />;

  return (
    <form onSubmit={handleSubmit} className={cardClass}>
      <PasswordField label={m.newPasswordLabel} value={password} onChange={setPassword} autoComplete="new-password" hint={m.passwordHint} />
      <PasswordField label={m.confirmPasswordLabel} value={confirm} onChange={setConfirm} autoComplete="new-password" />
      {error && <Alert text={m.errors[error]} />}
      {error === "SESSION_MISSING" && <p className="text-sm"><Link href="/forgot-password" className={linkClass}>{m.reset.requestNew}</Link></p>}
      <button type="submit" disabled={busy} className={buttonClass}>{busy ? m.reset.submitting : m.reset.submit}</button>
    </form>
  );
}

/**
 * Password-reset links carry the sign-in after "#" in the address, so they work in any
 * browser. This reads it once, hands it to the server to set the session cookie, removes it
 * from the address bar, then shows the new-password form.
 */
export function ResetPasswordGate({ signedIn }: { signedIn: boolean }) {
  const m = useMessages(authMessages);
  const [state, setState] = useState<"checking" | "ready" | "expired">("checking");
  const started = useRef(false);

  useEffect(() => {
    // The link can be used only once, so never read it twice (React re-runs effects in development).
    if (started.current) return;
    started.current = true;
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = fragment.get("access_token");
    const refreshToken = fragment.get("refresh_token");
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);

    if (accessToken && refreshToken) {
      postJson("/api/auth/recovery-session", { access_token: accessToken, refresh_token: refreshToken })
        .then((result) => setState(result.ok ? "ready" : "expired"));
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the address once after hydration
    setState(signedIn && !fragment.get("error") ? "ready" : "expired");
  }, [signedIn]);

  if (state === "checking") return <p role="status" className="text-center text-sm text-slate-600">{m.reset.checking}</p>;
  if (state === "ready") return <ResetPasswordForm />;
  return (
    <div role="alert" className="space-y-3 rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800 sm:p-8">
      <p>{m.reset.expired}</p>
      <Link href="/forgot-password" className="inline-block rounded-lg bg-blue-950 px-5 py-3 font-bold text-white hover:bg-blue-900">{m.reset.requestNew}</Link>
    </div>
  );
}
