import { createHash } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/** Which form is being limited; each has its own count per visitor. */
export type RateLimitScope = "auth" | "booking" | "enquiry";

export type RateLimitRule = { max: number; windowSeconds: number };

export type RateLimitResult = { allowed: boolean; retryAfterSeconds: number };

/** Calls the database counter; swapped out in tests. */
export type RateLimitStore = (key: string, rule: RateLimitRule) => Promise<RateLimitResult>;

export const RATE_LIMIT_RULES: Record<RateLimitScope, RateLimitRule> = {
  auth: { max: 20, windowSeconds: 10 * 60 },
  booking: { max: 20, windowSeconds: 10 * 60 },
  enquiry: { max: 5, windowSeconds: 10 * 60 },
};

/** The visitor's address as Vercel reports it (Vercel sets x-forwarded-for itself). */
export function clientAddress(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip")?.trim()
    || "unknown";
}

/** "auth:<sha-256 of the address>": the database never stores the address itself. */
export function rateLimitKey(scope: RateLimitScope, request: Request) {
  return `${scope}:${createHash("sha256").update(clientAddress(request)).digest("hex")}`;
}

const databaseStore: RateLimitStore = async (key, rule) => {
  const { data, error } = await createSupabaseAdminClient().rpc("take_rate_limit_token", {
    p_key: key,
    p_max: rule.max,
    p_window_seconds: rule.windowSeconds,
  });
  if (error) throw error;
  const row = (Array.isArray(data) ? data[0] : data) as { allowed: boolean; retry_after_seconds: number } | null;
  if (!row) throw new Error("take_rate_limit_token returned nothing");
  return { allowed: row.allowed, retryAfterSeconds: row.retry_after_seconds };
};

// Backup used only when the database cannot be reached (or before the migration is applied):
// a count kept in this server's memory, as before.
const memory = new Map<string, { count: number; resetAt: number }>();

export function takeMemoryToken(key: string, rule: RateLimitRule, now = Date.now()): RateLimitResult {
  if (memory.size > 10_000) {
    for (const [entryKey, entry] of memory) if (entry.resetAt <= now) memory.delete(entryKey);
  }
  const current = memory.get(key);
  if (!current || current.resetAt <= now) {
    memory.set(key, { count: 1, resetAt: now + rule.windowSeconds * 1000 });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (current.count >= rule.max) return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) };
  current.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

/**
 * Counts one attempt by this visitor at a form. The count is shared by every server through the
 * database, so it cannot be dodged by landing on a fresh server. If the database is unreachable,
 * this server's own memory is used instead, so real customers are never locked out by an outage.
 */
export async function takeRateLimitToken(
  scope: RateLimitScope,
  request: Request,
  store: RateLimitStore = databaseStore,
): Promise<RateLimitResult> {
  const key = rateLimitKey(scope, request);
  const rule = RATE_LIMIT_RULES[scope];
  try {
    return await store(key, rule);
  } catch {
    return takeMemoryToken(key, rule);
  }
}
