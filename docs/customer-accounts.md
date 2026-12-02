# Customer accounts and online booking UI

## Sign-in (email one-time link)

- `/login`: the customer enters an email address. `POST /api/auth/email-link` asks Supabase
  Auth to email a one-time link (PKCE flow). The response never reveals whether an
  account already exists. New customers get an account the first time they sign in.
- `/auth/callback`: the link lands here. The one-time code is exchanged for a session cookie,
  then the customer is sent to a same-site page only (`safeNextPath` blocks open redirects).
- `GET /api/auth/session` reports whether the visitor is signed in. `POST /api/auth/sign-out` signs out.
- Session cookies are read and refreshed only in route handlers, which can save refreshed
  tokens. Pages that need the session are client components that call these routes.

### Supabase settings required

1. **Authentication → Providers → Email:** enabled. Passwords are not used.
2. **Authentication → URL configuration:** set *Site URL* to the live site and add
   `https://<your-domain>/auth/callback` (plus `http://localhost:3000/auth/callback` for
   development) to *Redirect URLs*.
3. **Custom SMTP (before launch):** Supabase's built-in email sender is for testing only and
   sends very few emails per hour. Configure a real SMTP provider for production.
4. Optionally adjust the "Magic Link" email template wording/branding.

## Online booking pages

- `/book` (or `/book?package=<slug>`): choose a package and an open departure (seats left and
  server prices come from `GET /api/departures`), sign in, add travellers, choose full or 30%
  advance payment (advance is disabled within 7 days), see an estimate, and book. The server
  recalculates the final amount; the estimate is only for display.
- `/account/bookings`: the customer's bookings with status, totals, paid/outstanding amounts,
  seat-hold expiry and balance due date.
- New pages are in English only; they are not yet in the Hindi/Marathi translation files.
- There is no header link yet. Add one when online booking is switched on.

## Switch: `NEXT_PUBLIC_ONLINE_BOOKING_ENABLED`

Default **off**. While off, `/book` shows "coming soon" with a link to the enquiry form,
`GET /api/departures` returns nothing, and `POST /api/bookings` refuses with
`ONLINE_BOOKING_DISABLED`. Keep it off in production until online payment exists: without
payment every booking simply expires after its 10-minute seat hold. Turn it on in a
development or test environment to try the full flow.

## Package slugs

`/book` lists packages from `src/config/content.ts`. Departures appear only when a
**published** `tour_packages` row in Supabase has the **same slug**, with an open departure
and an active pricing rule.
