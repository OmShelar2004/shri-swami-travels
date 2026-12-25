# Customer accounts and online booking UI

## Sign-in (email + password)

- `/signup`: email, password (8–72 characters) and the password again. `POST /api/auth/sign-up`
  creates the account and Supabase emails a confirmation link. The reply is the same whether
  or not the email already has an account, so the form cannot be used to look up customers.
- `/login`: email and password, `POST /api/auth/sign-in`. If the email is not confirmed yet the
  page offers to send the confirmation email again (`POST /api/auth/resend-confirmation`).
- `/forgot-password`: `POST /api/auth/forgot-password` emails a reset link that works in **any**
  browser or phone (Supabase's "implicit" link style, `src/lib/supabase/link-client.ts`): the
  sign-in travels after `#` in the address, which is never sent to a server. The link goes via
  `/auth/callback` (the browser keeps the `#` part through the redirect) to `/reset-password`,
  which reads it once, swaps it for a session cookie with `POST /api/auth/recovery-session`,
  clears it from the address bar, and saves the new password with `POST /api/auth/update-password`.
- `/auth/callback`: every emailed link lands here. It accepts Supabase's default `?code=` links
  and `?token_hash=&type=` links, then sends the customer to a same-site page only
  (`safeNextPath` blocks open redirects). If a link fails it explains why:
  - confirmation link opened in a different browser: the email is already confirmed by
    Supabase, so the page says "confirmed, please sign in";
  - expired confirmation link: sign in, and resend the confirmation if asked;
  - expired or already-used reset link: request a new one.
- `GET /api/auth/session` reports whether the visitor is signed in. `POST /api/auth/sign-out` signs out.
- All form endpoints check the request comes from this site, accept small JSON bodies only and
  have a per-IP limit (20 per 10 minutes) on top of Supabase's own limits.
- Customers who signed up earlier with the old email link have no password: they use
  **Forgot password** once to set one.

### Why the old email-link sign-in was replaced

Supabase's default links only work in the browser that asked for them, so opening the email in
the Gmail app or another browser sent customers back to the sign-in page. Every sign-in also
needed an email, and Supabase's built-in sender allows only a few emails per hour, which caused
"too many requests". With passwords, an email is needed only once (to confirm) and when a
password is forgotten.

### Supabase settings required

1. **Authentication → Sign In / Providers → Email:** enabled, with **Confirm email** on.
2. **Authentication → URL configuration:** set *Site URL* to the live site and add
   `https://<your-domain>/auth/callback` (plus `http://localhost:3000/auth/callback` for
   development) to *Redirect URLs*.
3. **Custom SMTP (before launch):** Supabase's built-in email sender is for testing only and
   sends very few emails per hour. Configure a real SMTP provider for production.
4. **Optional, links that work in any browser or phone:** in *Authentication → Emails*, change
   the link in the "Confirm signup" template to
   `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email&next=/account/bookings`
   and in the "Reset Password" template to
   `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery`.
   The callback already supports both link styles.

## Online booking pages

- `/book` (or `/book?package=<slug>`): choose a package and an open departure (seats left and
  server prices come from `GET /api/departures`), sign in, add travellers, choose full or 30%
  advance payment (advance is disabled within 7 days), see an estimate, and book. The server
  recalculates the final amount; the estimate is only for display.
- `/account/bookings`: the customer's bookings with status, totals, paid/outstanding amounts,
  seat-hold expiry and balance due date.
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
and an active pricing rule. Adding a group date at `/admin/departures` creates all three.
