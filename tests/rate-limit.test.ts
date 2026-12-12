import { describe, expect, it, vi } from "vitest";
import { RATE_LIMIT_RULES, rateLimitKey, takeMemoryToken, takeRateLimitToken, type RateLimitStore } from "@/lib/rate-limit";

const requestFrom = (address: string) => new Request("https://example.test/api/enquiries", {
  method: "POST",
  headers: { "x-forwarded-for": `${address}, 10.0.0.1` },
});

describe("shared rate limits", () => {
  it("never puts the visitor's address in the key", () => {
    const key = rateLimitKey("enquiry", requestFrom("203.0.113.7"));
    expect(key).toMatch(/^enquiry:[0-9a-f]{64}$/);
    expect(key).not.toContain("203.0.113.7");
    expect(rateLimitKey("auth", requestFrom("203.0.113.7"))).not.toBe(key);
  });

  it("asks the database with the form's rule and returns its answer", async () => {
    const store = vi.fn<RateLimitStore>().mockResolvedValue({ allowed: false, retryAfterSeconds: 42 });
    const result = await takeRateLimitToken("enquiry", requestFrom("203.0.113.8"), store);
    expect(result).toEqual({ allowed: false, retryAfterSeconds: 42 });
    expect(store).toHaveBeenCalledWith(rateLimitKey("enquiry", requestFrom("203.0.113.8")), RATE_LIMIT_RULES.enquiry);
  });

  it("falls back to this server's memory when the database is unreachable", async () => {
    const broken: RateLimitStore = () => Promise.reject(new Error("offline"));
    const request = requestFrom("203.0.113.9");
    for (let i = 0; i < RATE_LIMIT_RULES.enquiry.max; i += 1) {
      expect((await takeRateLimitToken("enquiry", request, broken)).allowed).toBe(true);
    }
    const refused = await takeRateLimitToken("enquiry", request, broken);
    expect(refused.allowed).toBe(false);
    expect(refused.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("starts a new count in memory once the window has passed", () => {
    const rule = { max: 1, windowSeconds: 60 };
    expect(takeMemoryToken("memory-test", rule, 0).allowed).toBe(true);
    expect(takeMemoryToken("memory-test", rule, 1_000).allowed).toBe(false);
    expect(takeMemoryToken("memory-test", rule, 61_000).allowed).toBe(true);
  });
});
