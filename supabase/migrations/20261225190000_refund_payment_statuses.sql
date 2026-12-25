-- Booking payment status after a refund: PARTIALLY_REFUNDED (some money returned) or REFUNDED (all of it).
-- Kept in its own migration because PostgreSQL cannot use a new enum value inside the
-- transaction that adds it. Apply before 20261225191000_split_refunds.sql.
alter type public.booking_payment_status add value if not exists 'PARTIALLY_REFUNDED' after 'PAID';
alter type public.booking_payment_status add value if not exists 'REFUNDED' after 'PARTIALLY_REFUNDED';
