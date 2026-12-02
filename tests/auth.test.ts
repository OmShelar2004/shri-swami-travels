import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  signInWithOtp: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  signOut: vi.fn(),
  getUser: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({ auth }) }));

import { POST as emailLink } from "@/app/api/auth/email-link/route";
import { GET as session } from "@/app/api/auth/session/route";
import { GET as callback } from "@/app/auth/callback/route";
import { safeNextPath } from "@/features/auth/safe-next-path";

function linkRequest(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://localhost:3000/api/auth/email-link", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost:3000", "x-forwarded-for": crypto.randomUUID(), ...headers },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.signInWithOtp.mockResolvedValue({ error: null });
  auth.exchangeCodeForSession.mockResolvedValue({ error: null });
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

describe("email sign-in link", () => {
  it("sends a one-time link that returns to a safe page", async () => {
    const response = await emailLink(linkRequest({ email: " Asha@Example.com ", next: "/book?package=goa" }));
    expect(response.status).toBe(200);
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: "asha@example.com",
      options: { shouldCreateUser: true, emailRedirectTo: "http://localhost:3000/auth/callback?next=%2Fbook%3Fpackage%3Dgoa" },
    });
  });

  it("never redirects off-site after sign-in", async () => {
    await emailLink(linkRequest({ email: "asha@example.com", next: "https://evil.example" }));
    expect(auth.signInWithOtp.mock.calls[0][0].options.emailRedirectTo).toBe("http://localhost:3000/auth/callback?next=%2Faccount%2Fbookings");
  });

  it("rejects invalid emails and cross-site requests", async () => {
    expect((await emailLink(linkRequest({ email: "nope" }))).status).toBe(400);
    expect((await emailLink(linkRequest({ email: "asha@example.com" }, { origin: "https://evil.example" }))).status).toBe(403);
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it("passes through Supabase's email rate limit as 429", async () => {
    auth.signInWithOtp.mockResolvedValue({ error: { status: 429, message: "rate limited" } });
    expect((await emailLink(linkRequest({ email: "asha@example.com" }))).status).toBe(429);
  });
});

describe("sign-in callback", () => {
  it("creates the session and goes to the requested page", async () => {
    const response = await callback(new Request("http://localhost:3000/auth/callback?code=abc&next=%2Fbook"));
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith("abc");
    expect(response.headers.get("location")).toBe("http://localhost:3000/book");
  });

  it("sends expired or missing links back to the login page", async () => {
    auth.exchangeCodeForSession.mockResolvedValue({ error: { message: "expired" } });
    const expired = await callback(new Request("http://localhost:3000/auth/callback?code=old"));
    expect(expired.headers.get("location")).toContain("/login?error=link");
    const missing = await callback(new Request("http://localhost:3000/auth/callback?next=https://evil.example"));
    expect(missing.headers.get("location")).toBe("http://localhost:3000/login?error=link&next=%2Faccount%2Fbookings");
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
