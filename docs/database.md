# Database schema and security

The initial schema lives in `supabase/migrations/20261031210000_initial_booking_platform.sql`. It is version-controlled. All migrations have been applied to the Supabase test project (see `docs/testing.md`) but not yet to a production project.

## Core relationships

```text
tour_packages ──< package_images
tour_packages ──< departures ──< bookings ──< booking_travellers
                                    └──< payments ──< refunds
profiles ──< bookings
bookings ──1 booking_policy_snapshots >── policy_versions
policy_versions ──< payment_policy_rules / cancellation_policy_rules / refund_policy_rules
policy_versions ──< policy_change_logs
bookings ──< cancellation_requests ──< refunds
vehicles ──< vehicle_rental_enquiries
tour_packages ──< customer_enquiries
```

All monetary values are stored as integer paise. Package-level descriptive information is separate from dated departure capacity and pricing. A booking contains a server-calculated total and an idempotency key; payment status is stored separately from booking status.

## Capacity and booking safety

Seat capacity lives in `departure_inventory` (Milestone 2). Bookings are created only by the `create_customer_booking` function (Milestone 3), which locks the departure, expires stale holds, re-verifies pricing, and places the hold in one transaction. See `docs/booking-architecture.md`.

Browser-submitted totals and confirmation claims will never be accepted.

## Row Level Security

RLS is enabled for every table. Public visitors may only read published packages, visible images, bookable departures, and active vehicles. They may create enquiries, but cannot read enquiry or booking data.

Authenticated customers may read only their own bookings, travellers, payments, accepted policy snapshots and cancellation requests. Customers cannot insert cancellation requests directly; they use the `request_booking_cancellation` function. Administrators are active rows in `admin_users`, with role `STAFF` or `OWNER` (`is_admin()`, `is_owner_admin()`). Policy tables are readable by admins only; visitors read the published policy through `resolve_policy_version`. All admin changes go through database functions that check the role. See `docs/policy-management.md`. The read-only admin dashboard (`/admin`) reads bookings, travellers, payments, history, enquiries, departures and seat counts (`departure_inventory`, readable by admins since `20261203030000_admin_dashboard_access.sql`) with the admin's own session, never the service-role key.

The Supabase service-role client is for server-only payment processing and privileged operations. It must never be imported into a Client Component or exposed through a `NEXT_PUBLIC_` variable.

## Applying the migration

After a Supabase project is created and linked, review the migration with the business owner and apply it using the Supabase CLI or the Supabase SQL editor. Seed only verified package, vehicle, pricing, departure, and policy data.
