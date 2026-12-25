# Policy management

Payment, seat-hold, cancellation and refund terms are set by administrators in `/admin/policies`,
not in code. Every change is a new **version**. Once a version is published it can never be
edited, and every booking keeps a copy of the version the customer accepted.

Migrations: `supabase/migrations/20261203010000_policy_management_statuses.sql` and
`supabase/migrations/20261203020000_policy_management.sql`.

## Status of the terms (read this first)

- **Approved by the business:** full payment or a 30% advance; the 70% balance is due 7 days
  before departure; bookings within 7 days of departure pay in full; 10-minute seat hold;
  INR; Asia/Kolkata time; every cancellation is reviewed by an admin; every refund needs
  explicit admin approval.
- **Proposed, not approved:** the cancellation refund table (30+ days 90%, 15–29 days 75%,
  7–14 days 50%, 0–6 days manual review). It exists only in the seeded **draft**
  "Booking policy (initial draft)". Nothing is shown to customers until an owner publishes a
  version, so these percentages stay private until the owner (and legal review) approves them.
- **Not decided:** how many business days to promise for refund processing (left empty, so
  no promise is shown), and which account is the OWNER admin.

Until a GLOBAL version is published, online booking is refused with
`POLICY_UNAVAILABLE`, and the public policy pages show "terms being finalised" wording.

## Who can do what

Admins are rows in `admin_users` (`is_active = true`). The `role` column is `STAFF` (default) or
`OWNER`.

| Action | STAFF | OWNER |
|---|---|---|
| Create and edit drafts | yes | yes |
| Publish a version | no | yes |
| Archive a version | drafts only | yes |
| Approve or reject a cancellation | no | yes |
| Start a company cancellation | no | yes |
| Record the customer's choice after a company cancellation | yes | yes |
| Record a refund and mark it refunded or failed | yes | yes |

To make someone an owner, they first sign in once on the website (so a profile exists), then
run this in the Supabase SQL editor with their user id from **Authentication → Users**:

```sql
insert into public.admin_users (user_id, role) values ('<user-id>', 'OWNER')
on conflict (user_id) do update set role = 'OWNER', is_active = true, revoked_at = null;
```

The admin pages check the role on the server, and every database function checks it again.
The admin area uses the admin's own sign-in (Row Level Security applies), never the
service-role key.

## Versioning design

- `policy_versions`: one row per version. Scope is `GLOBAL` (the default), `PACKAGE` or
  `DEPARTURE`. Status moves `DRAFT → PUBLISHED → ARCHIVED`.
- Rule tables, one set per version: `payment_policy_rules`, `cancellation_policy_rules`
  (one row per window), `refund_policy_rules`.
- **Which version applies:** a published departure version wins over a package version, which
  wins over the global one. Lookup: `resolve_policy_version(package, departure, at)`; the
  booking page uses `resolve_departure_policies(departure_ids, at)` for many dates at once.
- **No overlaps:** two published versions of the same scope and target can never be in force
  at the same time (database exclusion constraint).
- **Publishing** (owner only) needs an approval note, refuses back-dated start times, checks
  the draft is complete (windows from 0 days with no gaps, an open-ended last window), freezes
  the version into `published_document` with a SHA-256 hash, and ends the previous version at
  the new start time.
- **Immutable:** after publishing, the only changes allowed are ending it (`effective_until`,
  never in the past) and archiving. Rule rows of published versions cannot change.
  To change terms, copy the version into a new draft, edit, and publish.
- **Audit:** `policy_change_logs` records draft created/updated, published, superseded and
  archived, with who and when. It is append-only, as is `admin_activity_logs`.
- **Archiving** a published version stops it applying from now; lookups fall back to the next
  scope (departure → package → global). Archiving a *scheduled* version that already ended the
  previous one can leave a gap with no policy; the admin page warns about this.

## What a booking stores

`create_customer_booking` (database) refuses a booking unless the request carries
`policyAccepted = true` and the `policyVersionId` that is in force at that moment
(`POLICY_NOT_ACCEPTED`, `POLICY_CHANGED`, `POLICY_UNAVAILABLE`). Payment amounts, the
advance %, balance due date and hold time all come from that version, and the server
recalculates them. It then writes one row to `booking_policy_snapshots` with the whole policy
document, its hash, when and by whom it was accepted. Snapshots are append-only.
Customers can read only their own snapshot.

## Cancellations and refunds

- **Customer cancellation** (`request_booking_cancellation`, from "My bookings → Booking terms &
  cancellation"): only for the customer's own `CONFIRMED` or `BALANCE_PENDING` booking, one open
  request at a time. The refund is calculated from the booking's **snapshot**, never the
  latest policy: days are counted in India calendar days from when the request is received to
  the departure date; the percentage applies to the amount paid and is rounded up to the paisa.
  Windows marked "manual review" get no automatic amount. The booking moves to
  `CANCELLATION_REQUESTED`; nothing is cancelled or refunded yet.
- **Owner decision** (`admin_decide_cancellation`): approve with a refund amount (0 up to the
  amount paid, with a reason) or reject. Approving releases the seats and sets the booking to
  `REFUND_PENDING` (or `CANCELLED` for a zero refund). Rejecting restores the previous status.
  A request can be decided only once.
- **Company cancellation** (`admin_start_company_cancellation`): customer deductions never
  apply. The customer may choose a full refund or, if offered, an alternative departure;
  travel credit is never forced. Staff record the choice. Moving a booking to the alternative
  departure is still a manual step.
- **Refunds** (`admin_create_refund`, `admin_update_refund_status`): recorded against a captured
  payment, never more than the approved amount or the payment (so a double click cannot refund
  twice), then marked refunded (with the provider reference) or failed (with a reason).
  `admin_create_split_refund` records the whole amount in one step: when the customer paid an
  advance and a balance, it creates one refund per payment, using the payment with the most
  money left first. Recording never sends money: make the refunds in the Razorpay dashboard.
  When a refund is marked refunded, the booking's payment status becomes `PARTIALLY_REFUNDED`,
  or `REFUNDED` once everything paid has been returned.

## Where customers see the terms

- `/book`: a summary plus the full terms for the chosen date, and an "I accept" checkbox. The
  Book button stays off until it is ticked. If the terms change in the meantime, the form
  reloads them and asks again.
- `/account/bookings/{reference}`: the exact version the customer accepted, cancellation status,
  and the "Request cancellation" form.
- `/payment-policy`, `/cancellation-policy`, `/terms`: generated from the published GLOBAL
  version (`src/components/published-policy.tsx`). All wording comes from
  `src/features/policies/policy-terms.tsx`, which only shows the stored values. While
  `NEXT_PUBLIC_ONLINE_BOOKING_ENABLED` is not `true`, these pages show the fallback wording
  instead, so a site connected to a test database never presents test terms as real.

## Code map

| Area | Files |
|---|---|
| Admin pages | `src/app/admin/` (policies, cancellations), `src/components/admin/` |
| Admin session and roles | `src/features/admin/admin-session.ts` |
| Policy types, form parsing, messages | `src/features/policies/policy-model.ts` |
| Admin data reads | `src/features/policies/policy-admin-data.ts`, `cancellation-admin-data.ts` |
| Customer wording | `src/features/policies/policy-terms.tsx`, `public-policy.ts` |
| Checkout and booking | `src/components/online-booking-form.tsx`, `src/features/bookings/` |
| Customer APIs | `src/app/api/bookings/[reference]/terms`, `.../cancellation` |

## Publishing the first version (owner checklist)

1. Make sure the right account is `OWNER` (see above).
2. Open `/admin/policies`, open "Booking policy (initial draft)", and check every value.
   Change the cancellation table to the approved one, and fill in the refund processing
   estimate if one has been decided.
3. Read the customer preview on the same page.
4. Publish with a start time and an approval note (for example who approved it and when).
5. Check `/cancellation-policy` and `/payment-policy` show the new terms.
