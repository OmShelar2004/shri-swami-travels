-- Milestone 3: core booking system.
-- Apply after 20261202010000_booking_lifecycle_statuses.sql.
-- Reuses the Milestone 2 inventory engine (create_booking_hold / expire_booking_holds);
-- it does not add a second inventory mechanism.
begin;

-- 1. Payment plan and booking-level payment status ---------------------------

create type public.booking_payment_plan as enum ('FULL', 'ADVANCE');
create type public.booking_payment_status as enum ('UNPAID', 'PARTIALLY_PAID', 'PAID');

-- bookings.payment_plan was created with payment_kind (INITIAL/BALANCE), which
-- describes a single payment instalment rather than the plan the customer chose.
alter table public.bookings alter column payment_plan drop default;
alter table public.bookings alter column payment_plan type public.booking_payment_plan
  using (case when balance_amount_due_paise > 0 then 'ADVANCE' else 'FULL' end)::public.booking_payment_plan;
alter table public.bookings alter column payment_plan set default 'FULL';

alter table public.bookings
  add column payment_status public.booking_payment_status not null default 'UNPAID',
  add column traveller_count smallint generated always as (adults + children) stored,
  add column outstanding_amount_paise bigint generated always as (total_amount_paise - amount_paid_paise) stored,
  add column request_fingerprint text check (request_fingerprint is null or request_fingerprint ~ '^[a-f0-9]{64}$'),
  add constraint booking_amount_paid_within_total check (amount_paid_paise <= total_amount_paise),
  add constraint booking_full_plan_has_no_balance check (payment_plan = 'ADVANCE' or balance_amount_due_paise = 0),
  add constraint booking_advance_has_balance_due_date check (payment_plan = 'FULL' or balance_due_at is not null);

-- 2. Fix: a departure without an inventory row must never receive a hold ------
-- (Milestone 2 version silently created an uncounted hold in that case.)

create or replace function public.create_booking_hold(p_booking_id uuid, p_departure_id uuid, p_seats smallint, p_hold_minutes smallint default 10)
returns uuid language plpgsql security definer set search_path = public as $$
declare inventory_row public.departure_inventory%rowtype; departure_row public.package_departures%rowtype; hold_id uuid := gen_random_uuid();
begin
  if p_seats <= 0 or p_hold_minutes not between 1 and 60 then raise exception 'invalid hold request'; end if;
  perform public.expire_booking_holds();
  select d.* into departure_row from public.package_departures d where d.id = p_departure_id for update;
  if not found or departure_row.departure_status <> 'OPEN' or not departure_row.is_bookable then raise exception 'departure is not bookable'; end if;
  if coalesce(departure_row.booking_cutoff_at, departure_row.departure_at) <= timezone('utc', now()) then raise exception 'booking cutoff has passed'; end if;
  select * into inventory_row from public.departure_inventory where departure_id = p_departure_id for update;
  if not found then raise exception 'departure inventory is missing'; end if;
  if inventory_row.total_seats - inventory_row.held_seats - inventory_row.confirmed_seats < p_seats then raise exception 'insufficient seats'; end if;
  if exists (select 1 from public.booking_holds where booking_id = p_booking_id and status = 'ACTIVE') then raise exception 'booking already has an active hold'; end if;
  update public.departure_inventory set held_seats = held_seats + p_seats where departure_id = p_departure_id;
  insert into public.booking_holds (id, booking_id, departure_id, seats_held, expires_at)
    values (hold_id, p_booking_id, p_departure_id, p_seats, timezone('utc', now()) + make_interval(mins => p_hold_minutes));
  update public.bookings set hold_expires_at = timezone('utc', now()) + make_interval(mins => p_hold_minutes) where id = p_booking_id;
  return hold_id;
end;
$$;

-- 3. Expire unpaid bookings whose seat hold has lapsed -----------------------

create or replace function public.expire_stale_bookings()
returns integer language plpgsql security definer set search_path = public as $$
declare expired_count integer;
begin
  perform public.expire_booking_holds();
  with expired as (
    update public.bookings b set status = 'EXPIRED', hold_expires_at = null
    where b.status = 'PENDING_PAYMENT' and b.amount_paid_paise = 0
      and exists (select 1 from public.booking_holds h where h.booking_id = b.id and h.status = 'EXPIRED')
      and not exists (select 1 from public.booking_holds h where h.booking_id = b.id and h.status in ('ACTIVE', 'CONVERTED'))
    returning b.id
  )
  insert into public.booking_status_history (booking_id, previous_status, next_status, reason)
  select id, 'PENDING_PAYMENT', 'EXPIRED', 'SEAT_HOLD_EXPIRED' from expired;
  get diagnostics expired_count = row_count;
  return expired_count;
end;
$$;

-- Fix: late-payment reallocation must check the booking before touching inventory,
-- and must also accept bookings that expiry has already moved to EXPIRED.
create or replace function public.reallocate_late_payment(p_booking_id uuid, p_departure_id uuid, p_seats smallint)
returns boolean language plpgsql security definer set search_path = public as $$
declare inventory_row public.departure_inventory%rowtype; booking_row public.bookings%rowtype;
begin
  if p_seats <= 0 then return false; end if;
  select * into booking_row from public.bookings where id = p_booking_id and departure_id = p_departure_id for update;
  if not found or booking_row.status not in ('PENDING_PAYMENT', 'EXPIRED') then return false; end if;
  select * into inventory_row from public.departure_inventory where departure_id = p_departure_id for update;
  if not found or inventory_row.total_seats - inventory_row.held_seats - inventory_row.confirmed_seats < p_seats then return false; end if;
  update public.departure_inventory set confirmed_seats = confirmed_seats + p_seats where departure_id = p_departure_id;
  update public.bookings set status = 'CONFIRMED', confirmed_at = timezone('utc', now()) where id = p_booking_id;
  insert into public.booking_status_history (booking_id, previous_status, next_status, reason)
    values (p_booking_id, booking_row.status, 'CONFIRMED', 'LATE_PAYMENT_REALLOCATED');
  return true;
end;
$$;

-- 4. Atomic booking creation ---------------------------------------------------
-- Called only by trusted server code (service_role). The customer id comes from
-- the verified Supabase Auth session, never from the request body. The server
-- computes a quote with the TypeScript pricing engine; this function re-derives
-- every amount from the locked database rows and rejects any mismatch, so the
-- stored booking always reflects trusted records at the moment of booking.

create or replace function public.create_customer_booking(
  p_customer_id uuid,
  p_departure_id uuid,
  p_idempotency_key uuid,
  p_request_fingerprint text,
  p_contact jsonb,
  p_travellers jsonb,
  p_quote jsonb
)
returns table (result_booking_id uuid, result_booking_code text, result_status public.booking_status, result_replayed boolean)
language plpgsql security definer set search_path = public as $$
declare
  existing public.bookings%rowtype;
  dep public.package_departures%rowtype;
  pkg public.tour_packages%rowtype;
  rule public.package_pricing_rules%rowtype;
  new_id uuid := gen_random_uuid();
  new_code text;
  random_bytes bytea;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  adult_count integer;
  child_count integer;
  plan public.booking_payment_plan;
  total bigint;
  initial_due bigint;
  balance_due bigint;
  due_at timestamptz;
  attempt integer;
  byte_index integer;
begin
  if p_customer_id is null or p_request_fingerprint is null or p_request_fingerprint !~ '^[a-f0-9]{64}$'
     or jsonb_typeof(p_travellers) is distinct from 'array' or jsonb_typeof(p_contact) is distinct from 'object' then
    raise exception 'SST_INVALID_REQUEST';
  end if;

  -- Serialise duplicate submissions of the same request.
  perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key::text, 0));
  perform public.expire_stale_bookings();

  select * into existing from public.bookings where idempotency_key = p_idempotency_key;
  if found then
    if existing.customer_id is distinct from p_customer_id or existing.request_fingerprint is distinct from p_request_fingerprint then
      raise exception 'SST_IDEMPOTENCY_CONFLICT';
    end if;
    return query select existing.id, existing.booking_code, existing.status, true;
    return;
  end if;

  select count(*) filter (where t->>'type' = 'ADULT'), count(*) filter (where t->>'type' = 'CHILD')
    into adult_count, child_count from jsonb_array_elements(p_travellers) t;
  if adult_count < 1 or adult_count + child_count <> jsonb_array_length(p_travellers) or adult_count + child_count > 40 then
    raise exception 'SST_INVALID_REQUEST';
  end if;

  select * into dep from public.package_departures where id = p_departure_id for update;
  if not found then raise exception 'SST_DEPARTURE_NOT_FOUND'; end if;
  select * into pkg from public.tour_packages where id = dep.package_id;
  if not pkg.is_published or pkg.archived_at is not null or dep.departure_status <> 'OPEN' or not dep.is_bookable then
    raise exception 'SST_DEPARTURE_NOT_BOOKABLE';
  end if;
  if coalesce(dep.booking_cutoff_at, dep.departure_at) <= now() then raise exception 'SST_BOOKING_CLOSED'; end if;

  select * into rule from public.package_pricing_rules where id = (p_quote->>'pricingRuleId')::uuid;
  if not found or not rule.is_active or rule.package_id <> pkg.id
     or (rule.departure_id is not null and rule.departure_id <> dep.id)
     or rule.valid_from > now() or (rule.valid_to is not null and rule.valid_to <= now())
     or (rule.departure_id is null and exists (
           select 1 from public.package_pricing_rules r where r.departure_id = dep.id and r.is_active
             and r.valid_from <= now() and (r.valid_to is null or r.valid_to > now())))
     or rule.updated_at is distinct from (p_quote->>'pricingRuleUpdatedAt')::timestamptz
     or dep.updated_at is distinct from (p_quote->>'departureUpdatedAt')::timestamptz
     or pkg.updated_at is distinct from (p_quote->>'packageUpdatedAt')::timestamptz then
    raise exception 'SST_QUOTE_STALE';
  end if;
  if child_count > 0 and rule.child_price_paise is null then raise exception 'SST_PRICING_UNAVAILABLE'; end if;

  -- Money is integer paise. Advance = ceil(total * percent / 100); balance = total - advance.
  plan := (p_quote->>'paymentPlan')::public.booking_payment_plan;
  total := adult_count * rule.adult_price_paise + child_count * coalesce(rule.child_price_paise, 0);
  if plan = 'ADVANCE' then
    due_at := dep.departure_at - make_interval(days => rule.full_payment_window_days);
    if now() >= due_at then raise exception 'SST_ADVANCE_NOT_AVAILABLE'; end if;
    initial_due := (total * rule.advance_payment_percent + 99) / 100;
    balance_due := total - initial_due;
  else
    due_at := null;
    initial_due := total;
    balance_due := 0;
  end if;
  if total is distinct from (p_quote->>'totalAmountPaise')::bigint
     or initial_due is distinct from (p_quote->>'initialAmountDuePaise')::bigint
     or balance_due is distinct from (p_quote->>'balanceAmountDuePaise')::bigint then
    raise exception 'SST_QUOTE_STALE';
  end if;

  insert into public.profiles (id) values (p_customer_id) on conflict (id) do nothing;

  for attempt in 1..5 loop
    random_bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    new_code := 'SST-';
    -- Bytes 6 and 8 of a v4 UUID carry version/variant bits, so use only fully random bytes.
    foreach byte_index in array array[0, 1, 2, 3, 4, 5, 10, 11] loop
      new_code := new_code || substr(alphabet, (get_byte(random_bytes, byte_index) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.bookings b where b.booking_code = new_code);
    if attempt = 5 then raise exception 'SST_REFERENCE_UNAVAILABLE'; end if;
  end loop;

  insert into public.bookings (
    id, booking_code, customer_id, departure_id, status, payment_status,
    full_name, email, mobile_number, adults, children, pickup_location, special_requirements,
    total_amount_paise, payment_plan, initial_amount_due_paise, balance_amount_due_paise, amount_paid_paise, balance_due_at,
    package_snapshot, departure_snapshot, pricing_snapshot, payment_rule_snapshot,
    idempotency_key, request_fingerprint
  ) values (
    new_id, new_code, p_customer_id, dep.id, 'PENDING_PAYMENT', 'UNPAID',
    p_contact->>'fullName', p_contact->>'email', p_contact->>'mobileNumber', adult_count, child_count,
    nullif(p_contact->>'pickupLocation', ''), nullif(p_contact->>'specialRequirements', ''),
    total, plan, initial_due, balance_due, 0, due_at,
    jsonb_build_object('packageId', pkg.id, 'slug', pkg.slug, 'title', pkg.title, 'destination', pkg.destination,
      'durationDays', pkg.duration_days, 'durationNights', pkg.duration_nights, 'inclusions', pkg.inclusions,
      'exclusions', pkg.exclusions, 'cancellationInformation', pkg.cancellation_information, 'capturedFromUpdatedAt', pkg.updated_at),
    jsonb_build_object('departureId', dep.id, 'departureAt', dep.departure_at, 'returnAt', dep.return_at,
      'pickupInformation', dep.pickup_information, 'businessTimezone', dep.business_timezone, 'capturedFromUpdatedAt', dep.updated_at),
    jsonb_build_object('pricingRuleId', rule.id, 'currency', 'INR', 'adultPricePaise', rule.adult_price_paise,
      'childPricePaise', rule.child_price_paise, 'adults', adult_count, 'children', child_count,
      'totalAmountPaise', total, 'taxesPaise', 0, 'discountPaise', 0, 'capturedFromUpdatedAt', rule.updated_at),
    jsonb_build_object('paymentPlan', plan, 'advancePaymentPercent', rule.advance_payment_percent,
      'fullPaymentWindowDays', rule.full_payment_window_days, 'holdDurationMinutes', rule.hold_duration_minutes,
      'initialAmountDuePaise', initial_due, 'balanceAmountDuePaise', balance_due, 'balanceDueAt', due_at,
      'roundingRule', 'ADVANCE_CEIL_TO_PAISE_BALANCE_IS_REMAINDER', 'businessTimezone', 'Asia/Kolkata'),
    p_idempotency_key, p_request_fingerprint
  );

  insert into public.booking_travellers (booking_id, traveller_type, full_name, age)
  select new_id, t->>'type', t->>'fullName', nullif(t->>'age', '')::smallint from jsonb_array_elements(p_travellers) t;

  -- Milestone 2 engine: locks inventory, rejects oversell, and rolls back this whole booking on failure.
  perform public.create_booking_hold(new_id, dep.id, (adult_count + child_count)::smallint, rule.hold_duration_minutes);

  insert into public.booking_status_history (booking_id, previous_status, next_status, changed_by, reason)
    values (new_id, null, 'PENDING_PAYMENT', p_customer_id, 'BOOKING_CREATED');

  return query select new_id, new_code, 'PENDING_PAYMENT'::public.booking_status, false;
end;
$$;

revoke all on function public.expire_stale_bookings() from public, anon, authenticated;
revoke all on function public.create_customer_booking(uuid, uuid, uuid, text, jsonb, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.create_booking_hold(uuid, uuid, smallint, smallint) from public, anon, authenticated;
revoke all on function public.reallocate_late_payment(uuid, uuid, smallint) from public, anon, authenticated;
grant execute on function public.expire_stale_bookings(), public.create_customer_booking(uuid, uuid, uuid, text, jsonb, jsonb, jsonb),
  public.create_booking_hold(uuid, uuid, smallint, smallint), public.reallocate_late_payment(uuid, uuid, smallint) to service_role;

-- Fix: the inventory functions use timezone('utc', now()), which yields a timestamp
-- without time zone. Compared with timestamptz columns it is only correct when the
-- session TimeZone is UTC. Pin every booking/inventory function to UTC so holds
-- still expire after ten minutes if the database timezone is ever set to Asia/Kolkata.
alter function public.release_booking_hold(uuid, text) set timezone = 'UTC';
alter function public.expire_booking_holds() set timezone = 'UTC';
alter function public.create_booking_hold(uuid, uuid, smallint, smallint) set timezone = 'UTC';
alter function public.convert_booking_hold(uuid) set timezone = 'UTC';
alter function public.reallocate_late_payment(uuid, uuid, smallint) set timezone = 'UTC';
alter function public.expire_stale_bookings() set timezone = 'UTC';
alter function public.create_customer_booking(uuid, uuid, uuid, text, jsonb, jsonb, jsonb) set timezone = 'UTC';

create index bookings_pending_hold_idx on public.bookings (status, hold_expires_at) where status = 'PENDING_PAYMENT';

commit;
