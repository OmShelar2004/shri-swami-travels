/**
 * Only same-site relative paths may be used as a post-login destination.
 * Blocks open redirects such as "//evil.example", "/\\evil.example" or "https://…".
 */
export function safeNextPath(value: string | null | undefined, fallback = "/account/bookings"): string {
  if (!value || value.length > 300) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  if (/[\u0000-\u001f]/.test(value)) return fallback;
  try {
    const parsed = new URL(value, "https://placeholder.invalid");
    if (parsed.origin !== "https://placeholder.invalid") return fallback;
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return fallback;
  }
}
