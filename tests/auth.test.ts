import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  resend: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
  verifyOtp: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  signOut: vi.fn(),
  getUser: vi.fn(),
  setSession: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({ auth }) }));
vi.mock("@/lib/supabase/link-client", () => ({ createSupabaseLinkClient: () => ({ auth }) }));

import { POST as forgotPassword } from "@/app/api/auth/forgot-password/route";
import { POST as recoverySession } from "@/app/api/auth/recovery-session/route";
import { POST as resendConfirmation } from "@/app/api/auth/resend-confirmation/route";
import { GET as session } from "@/app/api/auth/session/route";
import { POST as signIn } from "@/app/api/auth/sign-in/route";
import { POST as signUp } from "@/app/api/auth/sign-up/route";
import { POST as updatePassword } from "@/app/api/auth/update-password/route";
import { GET as callback } from "@/app/auth/callback/route";
import { mapSupabaseError } from "@/features/auth/auth-http";
import { safeNextPath } from "@/features/auth/safe-next-path";

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request(`http://localhost:3000${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost:3000", "x-forwarded-for": crypto.randomUUID(), ...headers },
    body: JSON.stringify(body),
  });
}

async function errorCode(response: Response) {
  return (await response.json()).error?.code;
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.signInWithPassword.mockResolvedValue({ data: {}, error: null });
  auth.signUp.mockResolvedValue({ data: { user: { id: "u1" }, session: null }, error: null });
  auth.resend.mockResolvedValue({ error: null });
  auth.resetPasswordForEmail.mockResolvedValue({ error: null });
  auth.updateUser.mockResolvedValue({ error: null });
  auth.verifyOtp.mockResolvedValue({ error: null });
  auth.exchangeCodeForSession.mockResolvedValue({ error: null });
  auth.getUser.mockResolvedValue({ data: { user: { id: "u1", email: "asha@example.com" } }, error: null });
  auth.setSession.mockResolvedValue({ data: { user: { id: "u1" }, session: {} }, error: null });
});

describe("safeNextPath", () => {
  it("keeps same-site paths", () => {
    expect(safeNextPath("/book?package=goa")).toBe("/book?package=goa");
    expect(safeNextPath("/account/bookings")).toBe("/account/bookings");
  });

  it.each(["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "", null, "/a\nb"])(
    "falls back for %s",
    (value) => expect(safeNextPath(value)).toBe("/account/bookings"),
  );
});

describe("password sign-in", () => {
  it("signs in with a normalised email and returns a safe next page", async () => {
    const response = await signIn(post("/api/auth/sign-in", { email: " Asha@Example.com ", password: "secret-pass", next: "https://evil.example" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, next: "/account/bookings" });
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "asha@example.com", password: "secret-pass" });
  });

  it("explains wrong passwords and unconfirmed emails", async () => {
    auth.signInWithPassword.mockResolvedValue({ data: {}, error: { status: 400, code: "invalid_credentials" } });
    expect(await errorCode(await signIn(post("/api/auth/sign-in", { email: "a@b.co", password: "x" })))).toBe("INVALID_CREDENTIALS");
    auth.signInWithPassword.mockResolvedValue({ data: {}, error: { status: 400, code: "email_not_confirmed" } });
    const response = await signIn(post("/api/auth/sign-in", { email: "a@b.co", password: "x" }));
    expect(response.status).toBe(403);
    expect(await errorCode(response)).toBe("EMAIL_NOT_CONFIRMED");
  });

  it("rejects cross-site requests and bad input before calling Supabase", async () => {
    expect((await signIn(post("/api/auth/sign-in", { email: "a@b.co", password: "x" }, { origin: "https://evil.example" }))).status).toBe(403);
    expect((await signIn(post("/api/auth/sign-in", { email: "nope", password: "x" }))).status).toBe(400);
    expect((await signIn(post("/api/auth/sign-in", { email: "a@b.co", password: "" }))).status).toBe(400);
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("limits repeated attempts from one address", async () => {
    const ip = { "x-forwarded-for": "203.0.113.9" };
    for (let i = 0; i < 20; i += 1) await signIn(post("/api/auth/sign-in", { email: "a@b.co", password: "x" }, ip));
    expect(await errorCode(await signIn(post("/api/auth/sign-in", { email: "a@b.co", password: "x" }, ip)))).toBe("RATE_LIMITED");
  });
});

describe("sign-up", () => {
  it("creates the account and emails a confirmation link back to this site", async () => {
    const response = await signUp(post("/api/auth/sign-up", { email: "Asha@Example.com", password: "long-enough", next: "/book?package=goa" }));
    expect(await response.json()).toEqual({ ok: true, confirmationSent: true });
    expect(auth.signUp).toHaveBeenCalledWith({
      email: "asha@example.com",
      password: "long-enough",
      options: { emailRedirectTo: "http://localhost:3000/auth/callback?next=%2Fbook%3Fpackage%3Dgoa&flow=signup" },
    });
  });

  it("checks the password rules on the server too", async () => {
    expect(await errorCode(await signUp(post("/api/auth/sign-up", { email: "a@b.co", password: "short" })))).toBe("PASSWORD_TOO_SHORT");
    expect(await errorCode(await signUp(post("/api/auth/sign-up", { email: "a@b.co", password: "x".repeat(73) })))).toBe("PASSWORD_TOO_LONG");
    expect(auth.signUp).not.toHaveBeenCalled();
    auth.signUp.mockResolvedValue({ data: {}, error: { status: 422, code: "weak_password" } });
    expect(await errorCode(await signUp(post("/api/auth/sign-up", { email: "a@b.co", password: "password1" })))).toBe("WEAK_PASSWORD");
  });

  it("gives the same answer for existing accounts", async () => {
    auth.signUp.mockResolvedValue({ data: {}, error: { status: 422, code: "user_already_exists" } });
    expect(await (await signUp(post("/api/auth/sign-up", { email: "a@b.co", password: "long-enough" }))).json()).toEqual({ ok: true, confirmationSent: true });
  });

  it("signs straight in when Supabase does not require email confirmation", async () => {
    auth.signUp.mockResolvedValue({ data: { user: { id: "u1" }, session: { access_token: "t" } }, error: null });
    expect(await (await signUp(post("/api/auth/sign-up", { email: "a@b.co", password: "long-enough" }))).json()).toEqual({ ok: true, signedIn: true, next: "/account/bookings" });
  });

  it("explains Supabase's email sending limit", async () => {
    auth.signUp.mockResolvedValue({ data: {}, error: { status: 429, code: "over_email_send_rate_limit" } });
    const response = await signUp(post("/api/auth/sign-up", { email: "a@b.co", password: "long-enough" }));
    expect(response.status).toBe(429);
    expect(await errorCode(response)).toBe("EMAIL_RATE_LIMITED");
  });
});

describe("confirmation and reset emails", () => {
  it("resends the confirmation email without revealing whether the account exists", async () => {
    auth.resend.mockResolvedValue({ error: { status: 400, code: "validation_failed" } });
    expect((await resendConfirmation(post("/api/auth/resend-confirmation", { email: "a@b.co" }))).status).toBe(200);
    expect(auth.resend).toHaveBeenCalledWith({ type: "signup", email: "a@b.co", options: { emailRedirectTo: "http://localhost:3000/auth/callback?next=%2Faccount%2Fbookings&flow=signup" } });
  });

  it("sends a reset link that lands on the new-password page", async () => {
    expect((await forgotPassword(post("/api/auth/forgot-password", { email: "a@b.co" }))).status).toBe(200);
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("a@b.co", { redirectTo: "http://localhost:3000/auth/callback?next=%2Freset-password&flow=recovery" });
    auth.resetPasswordForEmail.mockResolvedValue({ error: { status: 429, code: "over_email_send_rate_limit" } });
    expect(await errorCode(await forgotPassword(post("/api/auth/forgot-password", { email: "a@b.co" })))).toBe("EMAIL_RATE_LIMITED");
  });
});

describe("reset links that work in any browser", () => {
  const tokens = { access_token: "eyJhbGciOi.payload_part.signature-x", refresh_token: "r3fr3sh" };

  it("turns the link's sign-in into a session cookie", async () => {
    expect((await recoverySession(post("/api/auth/recovery-session", tokens))).status).toBe(200);
    expect(auth.setSession).toHaveBeenCalledWith(tokens);
  });

  it("refuses invalid or expired tokens", async () => {
    auth.setSession.mockResolvedValue({ data: { user: null, session: null }, error: { status: 401, code: "bad_jwt" } });
    expect(await errorCode(await recoverySession(post("/api/auth/recovery-session", tokens)))).toBe("SESSION_MISSING");
    expect((await recoverySession(post("/api/auth/recovery-session", { access_token: "<script>", refresh_token: "x" }))).status).toBe(400);
    expect((await recoverySession(post("/api/auth/recovery-session", tokens, { origin: "https://evil.example" }))).status).toBe(403);
  });

  it("sends reset links with the sign-in after # on to the reset page", async () => {
    expect((await callback(new Request("http://localhost:3000/auth/callback?next=%2Freset-password&flow=recovery"))).headers.get("location")).toBe("http://localhost:3000/reset-password");
  });
});

describe("choosing a new password", () => {
  it("saves it for the signed-in customer", async () => {
    expect((await updatePassword(post("/api/auth/update-password", { password: "brand-new-pass" }))).status).toBe(200);
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "brand-new-pass" });
  });

  it("refuses without a session from the reset link", async () => {
    auth.getUser.mockResolvedValue({ data: { user: null }, error: { status: 401, code: "session_not_found" } });
    expect(await errorCode(await updatePassword(post("/api/auth/update-password", { password: "brand-new-pass" })))).toBe("SESSION_MISSING");
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("explains a reused password", async () => {
    auth.updateUser.mockResolvedValue({ error: { status: 422, code: "same_password" } });
    expect(await errorCode(await updatePassword(post("/api/auth/update-password", { password: "brand-new-pass" })))).toBe("SAME_PASSWORD");
  });
});

describe("email link landing page", () => {
  const land = (query: string) => callback(new Request(`http://localhost:3000/auth/callback?${query}`));

  it("signs in from a confirmation link and goes to the requested page", async () => {
    const response = await land("code=abc&next=%2Fbook&flow=signup");
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith("abc");
    expect(response.headers.get("location")).toBe("http://localhost:3000/book");
  });

  it("accepts token-hash links, which work in any browser", async () => {
    const response = await land("token_hash=h1&type=recovery");
    expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: "h1", type: "recovery" });
    expect(response.headers.get("location")).toBe("http://localhost:3000/reset-password");
  });

  it("tells customers their email is confirmed when opened in another browser", async () => {
    auth.exchangeCodeForSession.mockResolvedValue({ error: { message: "code verifier missing" } });
    expect((await land("code=abc&flow=signup")).headers.get("location")).toBe("http://localhost:3000/login?notice=confirmed&next=%2Faccount%2Fbookings");
  });

  it("explains expired links", async () => {
    expect((await land("error_code=otp_expired&flow=signup")).headers.get("location")).toBe("http://localhost:3000/login?notice=confirm-failed&next=%2Faccount%2Fbookings");
    auth.exchangeCodeForSession.mockResolvedValue({ error: { message: "expired" } });
    expect((await land("code=old&flow=recovery")).headers.get("location")).toBe("http://localhost:3000/forgot-password?error=link");
    expect((await land("next=https://evil.example")).headers.get("location")).toBe("http://localhost:3000/login?error=link&next=%2Faccount%2Fbookings");
  });
});

describe("mapSupabaseError", () => {
  it("treats a general 429 on email endpoints as the email limit", () => {
    expect(mapSupabaseError({ status: 429 }, { sendsEmail: true })).toBe("EMAIL_RATE_LIMITED");
    expect(mapSupabaseError({ status: 429 })).toBe("RATE_LIMITED");
    expect(mapSupabaseError(null)).toBeNull();
    expect(mapSupabaseError({ status: 500, code: "unexpected_failure" })).toBe("UNAVAILABLE");
  });
});

describe("session status", () => {
  it("reports signed-out users without an error", async () => {
    auth.getUser.mockResolvedValue({ data: { user: null }, error: { message: "Auth session missing" } });
    expect(await (await session()).json()).toEqual({ signedIn: false });
    auth.getUser.mockResolvedValue({ data: { user: { id: "u1", email: "asha@example.com" } }, error: null });
    expect(await (await session()).json()).toEqual({ signedIn: true, email: "asha@example.com" });
  });
});
