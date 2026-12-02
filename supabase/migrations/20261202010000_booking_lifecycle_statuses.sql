-- Milestone 3 booking lifecycle values. Kept in its own migration because
-- PostgreSQL cannot use a new enum value inside the transaction that adds it.
alter type public.booking_status add value if not exists 'BALANCE_PENDING' after 'CONFIRMED';
alter type public.booking_status add value if not exists 'COMPLETED' after 'BALANCE_PENDING';
alter type public.booking_status add value if not exists 'EXPIRED';
alter type public.booking_status add value if not exists 'CANCELLATION_REQUESTED';
