import type { NextConfig } from "next";

const isProduction = process.env.NODE_ENV === "production";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // payment: Razorpay Checkout may use the browser Payment Request API (e.g. Google Pay).
  { key: "Permissions-Policy", value: 'camera=(), microphone=(), geolocation=(), payment=(self "https://api.razorpay.com"), usb=()' },
  // same-origin-allow-popups: bank 3-D Secure and UPI pages opened by Razorpay Checkout must
  // be able to report back to this page.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  ...(isProduction ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }] : []),
];

const nextConfig: NextConfig = {
  // Development only: lets phones and tablets open the dev server for testing, either on
  // the same home Wi-Fi (192.168.x.x) or through a temporary Cloudflare test link.
  // It has no effect on the live website.
  allowedDevOrigins: ["192.168.*.*", "*.trycloudflare.com"],
  // cacheComponents / partialPrefetching are intentionally off: they prerender a static
  // shell whose scripts cannot carry the per-request CSP nonce set in src/proxy.ts, so the
  // browser would block all JavaScript. See docs/architecture.md ("Content Security Policy").
  images: {
    // Tour photos and posters uploaded in the admin area (Supabase Storage, public bucket site-media).
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/site-media/**" }],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
