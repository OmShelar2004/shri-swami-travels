# Booking architecture

This document records the approved production-booking design before API and UI work begins.

## Defaults

Since policy management, these are the values of the booking **policy**, edited in
`/admin/policies` and stored per version (see `docs/policy-management.md`). The values below
are the approved defaults; the code reads whatever version is published.

- INR integer paise only.
- Full payment: 100%.
- Advance payment: 30%; balance: 70%.
- Advance is unavailable within seven days of departure.
- Temporary seat hold: ten minutes.
- Cancellation and refund decisions require authorized-admin approval.
- All operational timestamps are `timestamptz`; customer-facing deadline calculations use Asia/Kolkata.

## Invariants

- Inventory is authoritative in `departure_inventory`: `held_seats + confirmed_seats <= total_seats`.
- Browser input never supplies price, inventory, payment status, or payment confirmation.
- Booking snapshots preserve the package, departure, pricing, and payment rule in effect at booking time.
- Only trusted server operations will mutate inventory, payment capture, refunds, or administrative state.
- A hold may be converted or released exactly once; expiry cleanup will be idempotent.

## Core booking system (Milestone 3)

### Flow

1. `POST /api/bookings` checks origin, content type and size, then resolves the
   customer with `supabase.auth.getUser()`. No session → `401`. The customer id is
   never read from the body.
2. The body is validated with `bookingRequestSchema`. Unknown keys such as a
   price, amount, customer id or status are stripped and ignored.
3. If the idempotency key was used before, the request must come from the same
   customer with the same details (SHA-256 fingerprint); otherwise `409
   IDEMPOTENCY_CONFLICT`. A valid replay returns the original booking even if prices
   or seats have changed since. A replay whose seat hold has expired returns `409
   SEAT_HOLD_EXPIRED`.
4. For a new request the server reads the departure, package and active pricing
   rule with the service-role client (a departure-specific rule overrides the
   package default) and checks published/open/bookable status and the cutoff.
5. `src/features/bookings/pricing.ts` computes the quote in integer paise.
6. `create_customer_booking` (SQL, service role only) runs everything else in
   one transaction: idempotency lock, expiry sweep, departure lock, re-checks of
   status, cutoff and the pricing rule/departure/package versions, recalculation of
   every amount (any mismatch → `QUOTE_STALE`), booking reference, booking row with
   snapshots, travellers, the Milestone 2 `create_booking_hold` (10-minute hold,
   oversell protection) and a status-history row. Any failure rolls everything back.
7. `201` returns the stored booking. `GET /api/bookings` lists the customer's
   bookings and `GET /api/bookings/{reference}` returns one booking. Both go
   through RLS **and** an explicit `customer_id` filter. Another customer's
   reference returns the same `404` as a reference that does not exist.

### Money and rounding

- Integer paise only; BigInt arithmetic in TypeScript, `bigint` in SQL.
- Total = adults × adult price + children × child price. No taxes, discounts or
  fees are added until the business approves them. If children are booked and no
  child price is configured, the booking is refused rather than priced.
- Advance = `ceil(total × 30 / 100)` to the paisa; balance = total − advance. So
  advance + balance always equals total exactly, and any odd paisa is collected upfront.
- Balance due = departure time − 7 × 24 h (the same as 7 IST calendar days, because
  IST has no daylight saving). If the booking is made at or after that instant,
  only full payment is allowed (`422 ADVANCE_NOT_AVAILABLE`).

### Statuses

Booking status (`booking_status`): `PENDING_PAYMENT`, `CONFIRMED`,
`BALANCE_PENDING`, `COMPLETED`, `PAYMENT_FAILED`, `CANCELLED`, `EXPIRED`,
`CANCELLATION_REQUESTED`, `REFUND_PENDING`, `REFUNDED`. Payment status is a
separate column (`booking_payment_status`: `UNPAID`, `PARTIALLY_PAID`, `PAID`).
Allowed transitions are listed in `src/features/bookings/booking-status.ts`.
Milestone 3 performs only creation (→ `PENDING_PAYMENT`) and hold expiry
(`PENDING_PAYMENT` → `EXPIRED`). Nothing in this milestone marks a booking paid or confirmed.

### Fixes to the Milestone 2 inventory engine

- `create_booking_hold` now refuses a departure that has no `departure_inventory`
  row. Before, it created a hold that was not counted.
- `reallocate_late_payment` now checks the booking before changing inventory,
  accepts `EXPIRED` bookings, and records history.
- All booking/inventory functions are pinned to `timezone = 'UTC'`. They use
  `timezone('utc', now())`, which is only correct in a UTC session. With the
  database timezone set to Asia/Kolkata, holds would otherwise last about 5 h 40 min.
- `bookings.payment_plan` now uses `booking_payment_plan` (`FULL`/`ADVANCE`) instead of
  `payment_kind` (`INITIAL`/`BALANCE`), which describes a single instalment, not a plan.

### Safeguards (`20261202030000_booking_safeguards.sql`)

- Creating a departure creates its `departure_inventory` row automatically, and changes to
  `total_seats` are copied across. The seat total cannot drop below seats already held or confirmed.
- A customer can have at most **3** unpaid (`PENDING_PAYMENT`) bookings and create at most
  **10** bookings per hour (`429`). These limits are enforced in the database, so they apply
  on every server instance. They are technical defaults and can be changed in that migration.
- `POST /api/bookings` also allows 20 attempts per IP address per 10 minutes on each server
  instance, as a best-effort first line of defence.

## Policy terms at checkout

Each booking request must include `policyVersionId` (the version shown to the customer) and
`policyAccepted: true`. The server and the database both check that this version is still in
force (`POLICY_CHANGED` otherwise) and take the payment rules (plans allowed, advance %, balance
due days, full-payment window, hold minutes) from it instead of `package_pricing_rules`, which now
supplies prices only. A copy of the accepted policy is saved in `booking_policy_snapshots`.
New error codes: `POLICY_UNAVAILABLE`, `POLICY_NOT_ACCEPTED`, `POLICY_CHANGED`,
`PAYMENT_PLAN_NOT_AVAILABLE`, `CANCELLATION_NOT_AVAILABLE`, `CANCELLATION_ALREADY_REQUESTED`.

## Payments (Milestone 4)

Razorpay test-mode payments, signature and webhook verification, and the payment-driven
transitions to `BALANCE_PENDING` / `CONFIRMED` are described in `docs/payment-integration.md`.
