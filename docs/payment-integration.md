# Razorpay payments (Milestone 4)

Payments use Razorpay **Test Mode** during development. The server only accepts keys that
start with `rzp_test_`. Live keys are refused unless `RAZORPAY_LIVE_MODE_APPROVED=true`,
which is set only after merchant onboarding and owner approval, with the company's keys.

## Settings (`.env.local`, never committed)

| Setting | Purpose |
|---|---|
| `RAZORPAY_KEY_ID` | API key id. Also sent to the browser by the server to open Checkout (it is public). |
| `RAZORPAY_KEY_SECRET` | API key secret. Server only. Signs and verifies checkout results. |
| `RAZORPAY_WEBHOOK_SECRET` | Secret chosen when creating the webhook in the Razorpay dashboard. Until it is set, the webhook answers 503. |
| `RAZORPAY_LIVE_MODE_APPROVED` | `false` by default. See above. |

## Flow

1. The customer books (Milestone 3): seats are held for 10 minutes and the booking is
   `PENDING_PAYMENT`.
2. **Pay** calls `POST /api/bookings/{reference}/payment-order`. The server finds what the
   stored booking owes now (full amount or 30% advance, or later the balance), creates a
   Razorpay order for exactly that amount and stores it in `payments` (one open order per
   booking instalment; repeat clicks reuse it). Nothing about price comes from the browser.
3. Razorpay Checkout opens. Its timeout is the seat hold time remaining.
4. On success the browser sends the order id, payment id and signature to
   `POST /api/bookings/{reference}/payment`. The server:
   - checks the signature (HMAC-SHA256 of `order_id|payment_id` with the key secret),
   - checks the order belongs to this customer's booking,
   - fetches the payment from Razorpay and checks order id, amount and currency,
   - captures it if it is only authorised,
   - calls the database function `record_razorpay_payment`.
5. `record_razorpay_payment` (migration `20261207010000_razorpay_payments.sql`) does, in one
   transaction: payment → `CAPTURED`, transaction row, amount paid and payment status,
   seat hold → confirmed seats, booking → `CONFIRMED` (full / balance) or `BALANCE_PENDING`
   (advance), status history. Repeating the same payment changes nothing.
6. The Razorpay webhook (`POST /api/payments/razorpay/webhook`) is the backup if the
   customer closes the browser before step 4. It checks `X-Razorpay-Signature` on the raw
   body, stores each event once in `payment_webhook_events`, and applies `payment.captured`,
   `payment.authorized` and `order.paid` through the same database function.

## Edge cases

- **Payment after the hold expired:** if seats are still free they are taken and the booking
  is confirmed (`LATE_PAYMENT_REALLOCATED`). If not, the money is recorded, the booking stays
  `EXPIRED` and history says `PAID_AFTER_HOLD_EXPIRED_NO_SEATS`: the office must arrange
  seats or a refund. The customer sees "our team will confirm".
- **A second successful payment on a paid order** is never applied; history records
  `DUPLICATE_PAYMENT_NEEDS_REFUND`.
- **Amount or currency mismatch** is never applied (`PAYMENT_AMOUNT_MISMATCH`).
- Refunds and cancellations are not automated; they need authorised-admin approval
  (a later milestone).

## Setting up the webhook (later)

In the Razorpay dashboard (Test Mode) → Webhooks → Add: URL
`https://<site>/api/payments/razorpay/webhook`, events `payment.captured`,
`payment.authorized`, `order.paid`, `payment.failed`, and a secret. Put the same secret in
`RAZORPAY_WEBHOOK_SECRET`. A local dev server needs a public tunnel URL for this.

## Testing

- `tests/payment-service.test.ts`: signatures, key rules, orders, verification, webhook.
- `supabase/tests/payments.test.sql`: the database function (see `docs/testing.md`).
- Razorpay test cards and UPI ids: <https://razorpay.com/docs/payments/payments/test-card-details/>.
