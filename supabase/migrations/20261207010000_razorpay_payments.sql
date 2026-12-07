-- Milestone 4: Razorpay payments (test mode first).
-- Apply after 20261202030000_booking_safeguards.sql.
--
-- The server creates one Razorpay order per booking instalment (INITIAL or BALANCE)
-- for the amount stored on the booking, and stores it in public.payments. After the
-- payment is verified with Razorpay (checkout signature + payment lookup, or a signed
-- webhook), record_razorpay_payment applies it in one transaction:
--   * marks the payment CAPTURED and adds it to the booking's amount paid,
--   * converts the seat hold into confirmed seats (or, for a payment that arrives after
--     the hold expired, takes free seats if any are left),
--   * moves the booking to CONFIRMED (full payment / balance) or BALANCE_PENDING (advance),
--   * writes a status-history row.
-- Calling it again for the same payment changes nothing, so the checkout callback and
-- the webhook can both report the same payment safely.
begin;

-- At most one unpaid order per booking instalment, and at most one captured payment.
create unique index payments_one_open_order_idx on public.payments (booking_id, payment_kind) where status in ('CREATED', 'PENDING');
create unique index payments_one_captured_idx on public.payments (booking_id, payment_kind) where status = 'CAPTURED';

create or replace function public.record_razorpay_payment(
  p_provider_order_id text,
  p_provider_payment_id text,
  p_amount_paise bigint,
  p_currency text,
  p_payload jsonb,
  p_source text
)
returns table (result_code text, result_booking_code text, result_status public.booking_status)
language plpgsql security definer set search_path = public as $$
declare
  payment_row public.payments%rowtype;
  booking_row public.bookings%rowtype;
  hold_row public.booking_holds%rowtype;
  inventory_row public.departure_inventory%rowtype;
  new_status public.booking_status;
  new_paid bigint;
  seats_secured boolean := false;
  history_reason text;
  now_utc timestamptz := timezone('utc', now());
begin
  if p_provider_order_id is null or p_provider_payment_id is null or p_source not in ('CHECKOUT', 'WEBHOOK') then
    raise exception 'SST_INVALID_REQUEST';
  end if;

  select * into payment_row from public.payments where provider_order_id = p_provider_order_id for update;
  if not found then
    return query select 'UNKNOWN_ORDER'::text, null::text, null::public.booking_status;
    return;
  end if;

  select * into booking_row from public.bookings where id = payment_row.booking_id for update;

  -- Already recorded: a retry from checkout or a repeated webhook. Nothing changes.
  if payment_row.status = 'CAPTURED' then
    if payment_row.provider_payment_id = p_provider_payment_id then
      return query select 'ALREADY_RECORDED'::text, booking_row.booking_code, booking_row.status;
    else
      -- A second successful payment for an order that is already paid. Never apply it;
      -- it is logged for the office to refund.
      insert into public.booking_status_history (booking_id, previous_status, next_status, reason, metadata)
        values (booking_row.id, booking_row.status, booking_row.status, 'DUPLICATE_PAYMENT_NEEDS_REFUND',
          jsonb_build_object('provider_order_id', p_provider_order_id, 'provider_payment_id', p_provider_payment_id, 'amount_paise', p_amount_paise, 'source', p_source));
      return query select 'DUPLICATE_PAYMENT'::text, booking_row.booking_code, booking_row.status;
    end if;
    return;
  end if;

  -- The amount Razorpay captured must be exactly the amount this order was created for.
  if p_amount_paise <> payment_row.amount_paise or upper(coalesce(p_currency, '')) <> payment_row.currency then
    insert into public.booking_status_history (booking_id, previous_status, next_status, reason, metadata)
      values (booking_row.id, booking_row.status, booking_row.status, 'PAYMENT_AMOUNT_MISMATCH',
        jsonb_build_object('provider_order_id', p_provider_order_id, 'provider_payment_id', p_provider_payment_id, 'amount_paise', p_amount_paise, 'expected_paise', payment_row.amount_paise, 'source', p_source));
    return query select 'AMOUNT_MISMATCH'::text, booking_row.booking_code, booking_row.status;
    return;
  end if;

  update public.payments set status = 'CAPTURED', provider_payment_id = p_provider_payment_id, captured_at = now_utc,
    provider_payload = p_payload, updated_at = now_utc
    where id = payment_row.id;

  insert into public.payment_transactions (payment_id, provider_payment_id, provider_order_id, amount_paise, currency, status, provider_payload, captured_at)
    values (payment_row.id, p_provider_payment_id, p_provider_order_id, p_amount_paise, payment_row.currency, 'CAPTURED', p_payload, now_utc)
    on conflict (provider_order_id) where provider_order_id is not null
    do update set provider_payment_id = excluded.provider_payment_id, status = 'CAPTURED', provider_payload = excluded.provider_payload,
      captured_at = excluded.captured_at, updated_at = now_utc;

  new_paid := least(booking_row.amount_paid_paise + p_amount_paise, booking_row.total_amount_paise);
  new_status := booking_row.status;

  if payment_row.payment_kind = 'INITIAL' then
    if booking_row.status in ('PENDING_PAYMENT', 'EXPIRED', 'PAYMENT_FAILED') then
      -- Seats: convert the booking's hold. A hold that has run out but was not yet swept
      -- still counts its seats as held, so converting it is safe.
      select * into hold_row from public.booking_holds where booking_id = booking_row.id and status = 'ACTIVE' for update;
      if found then
        update public.departure_inventory set held_seats = held_seats - hold_row.seats_held, confirmed_seats = confirmed_seats + hold_row.seats_held
          where departure_id = hold_row.departure_id and held_seats >= hold_row.seats_held;
        if not found then raise exception 'inventory hold counter is inconsistent'; end if;
        update public.booking_holds set status = 'CONVERTED', converted_at = now_utc where id = hold_row.id;
        seats_secured := true;
      else
        -- The hold was released (payment arrived late). Take free seats if any remain.
        select * into inventory_row from public.departure_inventory where departure_id = booking_row.departure_id for update;
        if found and inventory_row.total_seats - inventory_row.held_seats - inventory_row.confirmed_seats >= booking_row.traveller_count then
          update public.departure_inventory set confirmed_seats = confirmed_seats + booking_row.traveller_count
            where departure_id = booking_row.departure_id;
          seats_secured := true;
        end if;
      end if;

      if seats_secured then
        new_status := case when booking_row.payment_plan = 'FULL' then 'CONFIRMED' else 'BALANCE_PENDING' end;
        history_reason := case when hold_row.id is null then 'LATE_PAYMENT_REALLOCATED' else 'PAYMENT_CAPTURED' end;
      else
        -- Paid, but the seats were taken after the hold expired. The money is recorded;
        -- the office must arrange seats or a refund.
        history_reason := 'PAID_AFTER_HOLD_EXPIRED_NO_SEATS';
      end if;
    else
      history_reason := 'PAYMENT_RECEIVED_IN_UNEXPECTED_STATE';
    end if;
  else
    if booking_row.status = 'BALANCE_PENDING' then
      new_status := 'CONFIRMED';
      history_reason := 'BALANCE_CAPTURED';
    else
      history_reason := 'PAYMENT_RECEIVED_IN_UNEXPECTED_STATE';
    end if;
  end if;

  update public.bookings set
    amount_paid_paise = new_paid,
    payment_status = case when new_paid >= total_amount_paise then 'PAID'::public.booking_payment_status
                          when new_paid > 0 then 'PARTIALLY_PAID'::public.booking_payment_status
                          else 'UNPAID'::public.booking_payment_status end,
    status = new_status,
    hold_expires_at = case when seats_secured then null else hold_expires_at end,
    confirmed_at = case when new_status = 'CONFIRMED' and confirmed_at is null then now_utc else confirmed_at end,
    updated_at = now_utc
    where id = booking_row.id;

  insert into public.booking_status_history (booking_id, previous_status, next_status, reason, metadata)
    values (booking_row.id, booking_row.status, new_status, history_reason,
      jsonb_build_object('provider_order_id', p_provider_order_id, 'provider_payment_id', p_provider_payment_id,
        'amount_paise', p_amount_paise, 'payment_kind', payment_row.payment_kind, 'source', p_source));

  return query select
    case when history_reason in ('PAID_AFTER_HOLD_EXPIRED_NO_SEATS', 'PAYMENT_RECEIVED_IN_UNEXPECTED_STATE') then 'NEEDS_REVIEW' else 'RECORDED' end,
    booking_row.booking_code, new_status;
end;
$$;

revoke all on function public.record_razorpay_payment(text, text, bigint, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.record_razorpay_payment(text, text, bigint, text, jsonb, text) to service_role;
alter function public.record_razorpay_payment(text, text, bigint, text, jsonb, text) set timezone = 'UTC';

commit;
