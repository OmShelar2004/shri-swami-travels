-- Policy management: new cancellation-request status for company-initiated cancellations.
-- Kept in its own migration because PostgreSQL cannot use a new enum value inside the
-- transaction that adds it. Apply before 20261203020000_policy_management.sql.
alter type public.cancellation_request_status add value if not exists 'AWAITING_CUSTOMER_DECISION' after 'REQUESTED';
