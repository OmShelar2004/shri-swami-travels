# Testing

Run the baseline checks with:

```bash
npm run lint
npm run test
npm run build
```

Vitest provides unit and component-test support. Playwright end-to-end tests will be introduced when the customer booking UI exists.

## Booking tests

- `tests/booking-pricing.test.ts`: full and 30% advance amounts, 7-day rule, rounding, integer-only money.
- `tests/booking-schema.test.ts`: request validation; browser-supplied prices and ids are ignored.
- `tests/booking-service.test.ts`: booking flow, departure checks, seats, idempotency, expired holds,
  price snapshots, ownership. Uses `tests/support/in-memory-booking-repository.ts`, which mirrors the database contract.
- `tests/booking-routes.test.ts`: HTTP status codes, 401 without a session, 404 for another customer's booking,
  rate limiting, and the online-booking switch.
- `tests/auth.test.ts`: email sign-in link, safe redirects after sign-in, callback and session status.
- `tests/booking-display.test.ts`: rupee/IST formatting and which departures the booking page may show,
  including the policy terms attached to each date.

## Policy management tests

- `tests/policy-model.test.ts`: cancellation-window checks (gaps, overlaps, open-ended last window),
  draft form parsing, IST date input, rupees→paise, friendly database error messages.
- `tests/admin-actions.test.ts`: signed-out visitors, customers, inactive admins and STAFF cannot
  publish or decide cancellations; owners must tick the approval box.
- `tests/booking-service.test.ts` and `tests/booking-routes.test.ts`: booking refused without
  acceptance, with changed terms or with no published policy; the accepted version is saved;
  customer cancellation requests, duplicates, and other customers' bookings (404).
- `tests/booking-pricing.test.ts`: payment terms (advance %, due dates, disabled plans) come from the policy.
- `tests/public-policy.test.tsx`: public pages show only the published policy and fall back safely.
- `tests/admin-dashboard.test.ts`: admin search text is cleaned before it reaches a database filter
  (including Hindi/Marathi names), India-time day boundaries, lapsed holds, filters and paging.

- `tests/admin-departures.test.ts`: the "add a group date" form checks, friendly errors, and who may use the actions.

## Database integration tests

`supabase/tests/admin_group_departures.test.sql` covers group dates added in the admin area: who may
add them, limits, duplicates, the seat row and price they create, closing and reopening, and a
customer booking at the added price. Run it like the other files.

`supabase/tests/policy_management.test.sql` covers policy versioning: drafts never apply, only
admins edit and only owners publish, publishing checks (approval note, no back-dating, complete
windows, no overlaps), immutability, acceptance and snapshots, the 7-day full-payment rule,
package/departure overrides and archive fallback, supersede history, cancellation windows at the
IST day boundary, customer cancellation (including another customer's booking), single decisions,
refunds that cannot exceed the approved amount, manual review, company cancellations, audit logs
and read access. Run it after `booking_system.test.sql` in the same way.

`supabase/tests/booking_system.test.sql` runs the real migrations and SQL functions: booking
creation, rounding, unpublished/cancelled departures, insufficient seats with full rollback,
the 7-day rule, stale quotes, idempotent replay and conflicts, snapshot preservation, hold
expiry, RLS isolation between customers, and that browser roles cannot run the booking function.
It runs in one transaction and rolls back.

Against a **disposable** plain PostgreSQL 15+ database:

```bash
psql "$TEST_DATABASE_URL" -f supabase/tests/local-auth-stub.sql   # plain PostgreSQL only
for f in supabase/migrations/*.sql; do psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f "$f"; done
psql "$TEST_DATABASE_URL" -f supabase/tests/booking_system.test.sql
psql "$TEST_DATABASE_URL" -f supabase/tests/split_refunds.test.sql
psql "$TEST_DATABASE_URL" -f supabase/tests/payments.test.sql
psql "$TEST_DATABASE_URL" -f supabase/tests/policy_management.test.sql
psql "$TEST_DATABASE_URL" -f supabase/tests/booking_emails.test.sql
```

Against a Supabase **test** project (never production), skip the stub.

On 2026-12-03 all six migrations were applied to the Supabase test project
`shri-swami-travels-test` and `booking_system.test.sql` passed ("all assertions passed").
Both were run in the dashboard **SQL Editor**, which needs no database password. The editor
does not understand psql commands, so remove the `\set ON_ERROR_STOP 1` line and change the
final `\echo` into `select '...';` before pasting the test file. The migrations have not
been applied to a production project yet.

`supabase/tests/payments.test.sql` (Milestone 4) tests `record_razorpay_payment`: full and
advance payments, repeats, duplicates, wrong amounts, late payments with and without free
seats, and that browser roles cannot call it. It needs no edits before pasting into the SQL Editor.

On 2026-12-03 all nine migrations (including the two policy-management ones and the
admin-dashboard one) and both test files also passed on an in-memory PostgreSQL (PGlite) run.
These three migrations have **not** yet been applied to the Supabase test project: after applying them, an owner must
publish a policy before online booking works there (see `docs/policy-management.md`).
