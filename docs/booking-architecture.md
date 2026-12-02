# Booking architecture

This document records the approved production-booking design before API and UI work begins.

## Defaults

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

## Next milestone

The inventory functions now exist in migration `20261130020000_inventory_engine.sql`. The next milestone is a Supabase-backed integration-test harness for concurrent holds and expiry behavior. No Razorpay API integration will be added until those tests pass.
