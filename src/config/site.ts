export const siteConfig = {
  name: "Shri Swami Travels",
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  contactNumbers: ["9323923183", "9324923183", "9076024545"],
  primaryContactNumber: "9323923183",
} as const;
