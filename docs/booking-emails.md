# Booking confirmation emails

A customer gets an email when a payment is recorded for their booking:

| Email | When |
|---|---|
| Advance received, seats secured | The advance is paid (`BALANCE_PENDING`). Shows the balance and its due date. |
| Booking confirmed | The full amount, or the balance, is paid (`CONFIRMED`). |

Emails are in the language the customer was using when they started paying (English, Hindi or
Marathi). The wording is in `src/i18n/messages/booking-email.ts`. No email is sent for a payment
that needs office review, because those seats are not confirmed.

## Settings

Any provider that offers SMTP works. Put its details in `.env.local` or the hosting provider,
never in the repository.

| Setting | Purpose |
|---|---|
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD` | From the email provider. |
| `SMTP_PORT` | `587` (default) or `465`. The connection is always encrypted. |
| `EMAIL_FROM` | Sender, e.g. `Shri Swami Travels <bookings@your-domain>`. The provider must allow this address. |
| `EMAIL_REPLY_TO` | Optional address for customers' replies. |

`NEXT_PUBLIC_SITE_URL` must be the real site address, because the email links to the ticket.
Until the required settings are present, booking and payment work as normal and no email is sent.
The same SMTP details can be entered in Supabase for its sign-up emails.

## How it works

1. The checkout route and the Razorpay webhook report each recorded payment, and the email is
   sent after the response. An email problem never affects the payment.
2. `claim_booking_email` (migration `20261225180000_booking_emails.sql`) reserves a row in
   `booking_emails`, so repeated reports of one payment send one email.
3. A failed send is tried once more after two seconds, then marked `FAILED` with a short error
   code. A later report of the same payment tries again, up to 5 claims. There is no scheduled
   retry, so check `booking_emails` for rows that stay `FAILED`.

Apply the migration before setting the SMTP details. Without it, no email is sent.

## Testing

- `tests/booking-email.test.ts`: content, languages, escaping, settings, retry.
- `tests/payment-service.test.ts`: which payments lead to an email.
- `supabase/tests/booking_emails.test.sql`: `claim_booking_email` (see `docs/testing.md`).
