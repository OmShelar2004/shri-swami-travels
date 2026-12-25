-- 1. Refunds split across a booking's payments automatically (a customer who paid an advance and
--    a balance has two payments, and Razorpay refunds each payment separately).
-- 2. The booking's payment status follows completed refunds.
-- Requires 20261225190000_refund_payment_statuses.sql.

-- Records one approved refund amount as one pending refund per payment needed, or nothing at all.
-- Uses the payment with the most money left first, so a refund that fits in one payment stays whole.
-- admin_create_refund checks every part, so the approved amount can never be exceeded.
create or replace function public.admin_create_split_refund(p_cancellation_request_id uuid, p_amount_paise bigint)
returns integer language plpgsql security definer set search_path = public as $$
declare
  request_row public.cancellation_requests%rowtype;
  payment_row record;
  remaining bigint := p_amount_paise;
  part bigint;
  parts integer := 0;
begin
  if not public.is_admin() then raise exception 'SST_FORBIDDEN'; end if;
  if p_amount_paise is null or p_amount_paise <= 0 then raise exception 'SST_INVALID_REFUND_AMOUNT'; end if;
  -- The lock makes a double click wait, then fail the approved-amount check.
  select * into request_row from public.cancellation_requests where id = p_cancellation_request_id for update;
  if not found then raise exception 'SST_CANCELLATION_NOT_FOUND'; end if;

  for payment_row in
    select p.id, p.amount_paise - coalesce((select sum(r.amount_paise) from public.refunds r
                                            where r.payment_id = p.id and r.status <> 'FAILED'), 0) as available
    from public.payments p
    where p.booking_id = request_row.booking_id and p.status = 'CAPTURED'
    order by available desc, p.created_at, p.id
  loop
    exit when remaining = 0 or payment_row.available <= 0;
    part := least(remaining, payment_row.available);
    perform public.admin_create_refund(request_row.id, payment_row.id, part);
    remaining := remaining - part;
    parts := parts + 1;
  end loop;
  -- Not enough captured money: undo every part.
  if remaining > 0 then raise exception 'SST_REFUND_EXCEEDS_PAYMENT'; end if;
  return parts;
end;
$$;
revoke all on function public.admin_create_split_refund(uuid, bigint) from public, anon;
grant execute on function public.admin_create_split_refund(uuid, bigint) to authenticated;

create or replace function public.sync_booking_refund_payment_status()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  target_booking uuid;
  refunded bigint;
begin
  select booking_id into target_booking from public.payments where id = new.payment_id;
  -- Lock first, so two refunds completed together are both counted.
  perform 1 from public.bookings where id = target_booking for update;
  select coalesce(sum(r.amount_paise), 0) into refunded
    from public.refunds r join public.payments p on p.id = r.payment_id
    where p.booking_id = target_booking and r.status = 'REFUNDED';
  update public.bookings
    set payment_status = case when refunded >= amount_paid_paise then 'REFUNDED'::public.booking_payment_status
                              else 'PARTIALLY_REFUNDED'::public.booking_payment_status end
    where id = target_booking and refunded > 0;
  return null;
end;
$$;
revoke all on function public.sync_booking_refund_payment_status() from public, anon, authenticated;

create trigger refunds_sync_booking_payment_status
  after update of status on public.refunds
  for each row when (new.status = 'REFUNDED' and old.status is distinct from new.status)
  execute function public.sync_booking_refund_payment_status();

-- Correct bookings refunded before this migration.
update public.bookings b
  set payment_status = case when t.refunded >= b.amount_paid_paise then 'REFUNDED'::public.booking_payment_status
                            else 'PARTIALLY_REFUNDED'::public.booking_payment_status end
  from (select p.booking_id, sum(r.amount_paise) as refunded
        from public.refunds r join public.payments p on p.id = r.payment_id
        where r.status = 'REFUNDED' group by p.booking_id) t
  where t.booking_id = b.id;
