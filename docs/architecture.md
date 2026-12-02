# Architecture

Shri Swami Travels is a Next.js App Router application written in TypeScript.

## Boundaries

- `src/app`: routes, layouts, route handlers, and server actions.
- `src/components`: reusable presentation components.
- `src/features`: business-focused UI and application logic.
- `src/services`: server-side use cases and external integrations.
- `src/lib`: shared infrastructure helpers such as Supabase clients and validation.
- `src/config`: non-secret application configuration.
- `supabase/migrations`: version-controlled PostgreSQL schema changes.

Supabase PostgreSQL will be the source of truth for packages, departures, bookings, payments, and vehicles. Browser access will use Supabase Auth and Row Level Security. Privileged operations will run on the server only.

`src/lib/supabase/browser.ts` is the browser-safe Supabase client. `src/lib/supabase/server.ts` creates a cookie-aware server client. `src/lib/supabase/admin.ts` uses the service-role key and is strictly for server-only use.

Razorpay order creation, signature verification, webhook verification, and payment reconciliation will be server-side responsibilities. The browser will never set a booking amount or confirmation status.

## Booking safety principles

- Money is stored as integer paise.
- A database transaction will reserve capacity and create a pending booking together.
- Seat holds will have an expiry timestamp.
- Payment callbacks and webhooks will be idempotent.
- Confirmation happens only after verified payment evidence.

## Content Security Policy

`src/proxy.ts` sends a strict, nonce-based CSP: each request gets a fresh nonce, and only
scripts carrying it may run. Next.js adds the nonce to its own scripts **only when a page is
rendered for that request**. For that reason:

- `src/app/layout.tsx` calls `await headers()`, so every page renders per request.
- `cacheComponents` / `partialPrefetching` are off in `next.config.ts`. They prerender a
  static shell without the nonce, which made the browser block all of the site's JavaScript
  (enquiry form, language switch, hero animation) in production builds before this fix.
- `style-src-attr 'unsafe-inline'` allows `style=""` attributes, which cannot carry a nonce.
- **Expected in development only:** with `npm run dev`, the browser console shows many
  "Applying inline style violates ... style-src" errors. They come from the Next.js dev tools
  overlay, which adds `<style>` blocks (its own "Geist" font) without the nonce. They do not
  affect the site's look or behaviour, and a production build (`npm run build && npm start`)
  shows none. Do not loosen `style-src` to hide them.

The trade-off is that pages are no longer served as static files. If that matters later,
the documented alternative is Next.js's hash-based (SRI) CSP.

`npm run dev` does not show this problem, so check CSP changes with `npm run build && npm start`.
