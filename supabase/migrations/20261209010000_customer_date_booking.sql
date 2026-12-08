-- Online booking for any tour on any date the customer chooses, and a custom "pay now" amount.
-- Apply after 20261208010000_site_content.sql.
--
-- * tour_booking_settings: the online price an admin sets for each tour (by its website slug):
--   price per adult and child, how many days' notice is needed and the most travellers per booking.
-- * create_customer_date_booking(): the customer picks their own travel date. It creates a private
--   departure (is_customer_date) just for that booking, at the admin's price, then books it with
--   create_customer_booking(), so seat holds, booking terms, expiry and Razorpay payments all work
--   exactly as for the owner's fixed group dates.
-- * create_customer_booking(): an ADVANCE booking may now pay any amount from the policy advance up
--   to (not including) the total; the rest is the balance.
begin;

-- 1. Online prices per tour ------------------------------------------------------------------
create table public.tour_booking_settings (
  slug text primary key check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and char_length(slug) between 2 and 80),
  is_enabled boolean not null default true,
  adult_price_paise bigint not null check (adult_price_paise between 100 and 100000000),
  child_price_paise bigint check (child_price_paise is null or child_price_paise between 0 and 100000000),
  min_notice_days smallint not null default 3 check (min_notice_days between 0 and 60),
  max_travellers smallint not null default 20 check (max_travellers between 1 and 40),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default timezone('utc', now())
);
create trigger tour_booking_settings_updated_at before update on public.tour_booking_settings
  for each row execute function public.set_updated_at();

-- Changes are listed with the other website-content changes in the admin area.
create or replace function public.log_tour_booking_settings_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.site_content_changes (table_name, record_key, action, changed_by, before_value, after_value)
  values (tg_table_name, coalesce(new.slug, old.slug), tg_op, auth.uid(),
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end);
  return coalesce(new, old);
end;
$$;
create trigger tour_booking_settings_log after insert or update or delete on public.tour_booking_settings
  for each row execute function public.log_tour_booking_settings_change();
revoke all on function public.log_tour_booking_settings_change() from public, anon, authenticated;

alter table public.tour_booking_settings enable row level security;
-- Prices are shown to everyone on the booking page.
create policy "tour prices are public" on public.tour_booking_settings for select using (true);
create policy "admins add tour prices" on public.tour_booking_settings for insert to authenticated with check (public.is_admin());
create policy "admins edit tour prices" on public.tour_booking_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins remove tour prices" on public.tour_booking_settings for delete to authenticated using (public.is_admin());

-- 2. Departures created for one customer's own date ------------------------------------------
alter table public.package_departures add column is_customer_date boolean not null default false;

-- 3. Custom "pay now" amount -----------------------------------------------------------------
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
  policy_row record;
  pay jsonb;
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

  -- Policy: the published version in force now must be the one the customer accepted.
  select * into policy_row from public.resolve_policy_version(null, dep.id, now());
  if policy_row.policy_version_id is null then raise exception 'SST_POLICY_UNAVAILABLE'; end if;
  if (p_quote ->> 'policyAccepted') is distinct from 'true' then raise exception 'SST_POLICY_NOT_ACCEPTED'; end if;
  if policy_row.policy_version_id is distinct from (p_quote ->> 'policyVersionId')::uuid then raise exception 'SST_POLICY_CHANGED'; end if;
  pay := policy_row.document -> 'payment';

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
    if not (pay ->> 'advancePaymentEnabled')::boolean then raise exception 'SST_PAYMENT_PLAN_NOT_AVAILABLE'; end if;
    if now() >= dep.departure_at - make_interval(days => (pay ->> 'fullPaymentRequiredWithinDays')::integer) then
      raise exception 'SST_ADVANCE_NOT_AVAILABLE';
    end if;
    due_at := dep.departure_at - make_interval(days => (pay ->> 'balanceDueDaysBeforeDeparture')::integer);
    initial_due := (total * (pay ->> 'advancePaymentPercent')::integer + 99) / 100;
    -- The customer may choose to pay more than the advance now, but less than the total
    -- (paying the total is the FULL plan). The rest is the balance, paid later.
    if (p_quote ->> 'initialAmountDuePaise') is not null and (p_quote ->> 'initialAmountDuePaise')::bigint > initial_due then
      if (p_quote ->> 'initialAmountDuePaise')::bigint >= total then raise exception 'SST_INVALID_PAYMENT_AMOUNT'; end if;
      initial_due := (p_quote ->> 'initialAmountDuePaise')::bigint;
    end if;
    balance_due := total - initial_due;
  else
    if not (pay ->> 'fullPaymentEnabled')::boolean then raise exception 'SST_PAYMENT_PLAN_NOT_AVAILABLE'; end if;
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
    jsonb_build_object('paymentPlan', plan, 'policyVersionId', policy_row.policy_version_id,
      'advancePaymentPercent', (pay ->> 'advancePaymentPercent')::integer,
      'balanceDueDaysBeforeDeparture', (pay ->> 'balanceDueDaysBeforeDeparture')::integer,
      'fullPaymentRequiredWithinDays', (pay ->> 'fullPaymentRequiredWithinDays')::integer,
      'holdDurationMinutes', (pay ->> 'holdDurationMinutes')::integer,
      'initialAmountDuePaise', initial_due, 'balanceAmountDuePaise', balance_due, 'balanceDueAt', due_at,
      'minimumAdvancePaise', case when plan = 'ADVANCE' then (total * (pay ->> 'advancePaymentPercent')::integer + 99) / 100 end,
      'roundingRule', 'ADVANCE_CEIL_TO_PAISE_BALANCE_IS_REMAINDER', 'businessTimezone', 'Asia/Kolkata'),
    p_idempotency_key, p_request_fingerprint
  );

  insert into public.booking_travellers (booking_id, traveller_type, full_name, age)
  select new_id, t->>'type', t->>'fullName', nullif(t->>'age', '')::smallint from jsonb_array_elements(p_travellers) t;

  insert into public.booking_policy_snapshots (booking_id, policy_version_id, policy_scope, policy_version_number,
    payment_policy, cancellation_policy, refund_policy, policy_document, policy_document_sha256,
    accepted_at, accepted_by, acceptance_method)
  values (new_id, policy_row.policy_version_id, policy_row.scope, policy_row.version_number,
    policy_row.document -> 'payment', policy_row.document -> 'cancellation', policy_row.document -> 'refund',
    policy_row.document, policy_row.document_sha256, now(), p_customer_id, 'CHECKOUT_CHECKBOX');

  -- Milestone 2 engine: locks inventory, rejects oversell, and rolls back this whole booking on failure.
  perform public.create_booking_hold(new_id, dep.id, (adult_count + child_count)::smallint,
    (pay ->> 'holdDurationMinutes')::smallint);

  insert into public.booking_status_history (booking_id, previous_status, next_status, changed_by, reason)
    values (new_id, null, 'PENDING_PAYMENT', p_customer_id, 'BOOKING_CREATED');

  return query select new_id, new_code, 'PENDING_PAYMENT'::public.booking_status, false;
end;
$$;

-- 4. Booking on the customer's own date ------------------------------------------------------
-- p_package: {slug, title, destination, summary} from the website's content (trusted server code).
-- p_quote: as for create_customer_booking, plus settingsUpdatedAt (the price the customer saw).
create or replace function public.create_customer_date_booking(
  p_customer_id uuid,
  p_package jsonb,
  p_travel_date date,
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
  settings public.tour_booking_settings%rowtype;
  pkg public.tour_packages%rowtype;
  dep public.package_departures%rowtype;
  rule public.package_pricing_rules%rowtype;
  seats integer;
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if p_customer_id is null or jsonb_typeof(p_package) is distinct from 'object'
     or jsonb_typeof(p_travellers) is distinct from 'array' or p_travel_date is null then
    raise exception 'SST_INVALID_REQUEST';
  end if;

  -- A repeated request returns the booking it created the first time.
  perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key::text, 0));
  select * into existing from public.bookings where idempotency_key = p_idempotency_key;
  if found then
    return query select * from public.create_customer_booking(p_customer_id, existing.departure_id, p_idempotency_key,
      p_request_fingerprint, p_contact, p_travellers, p_quote);
    return;
  end if;

  select * into settings from public.tour_booking_settings where slug = p_package ->> 'slug' for share;
  if not found or not settings.is_enabled then raise exception 'SST_PRICING_UNAVAILABLE'; end if;
  if settings.updated_at is distinct from (p_quote ->> 'settingsUpdatedAt')::timestamptz then raise exception 'SST_QUOTE_STALE'; end if;
  seats := jsonb_array_length(p_travellers);
  if seats < 1 then raise exception 'SST_INVALID_REQUEST'; end if;
  if seats > settings.max_travellers then raise exception 'SST_TOO_MANY_TRAVELLERS'; end if;
  if p_travel_date < today + settings.min_notice_days or p_travel_date > today + 365 then
    raise exception 'SST_INVALID_TRAVEL_DATE';
  end if;

  -- The booking system's own record of the tour; created the first time a tour is booked online.
  select * into pkg from public.tour_packages where slug = settings.slug for update;
  if not found then
    if char_length(coalesce(p_package ->> 'title', '')) not between 2 and 160
       or char_length(coalesce(p_package ->> 'summary', '')) < 2 then
      raise exception 'SST_INVALID_REQUEST';
    end if;
    insert into public.tour_packages (slug, title, destination, summary, is_published)
    values (settings.slug, p_package ->> 'title',
      left(coalesce(nullif(p_package ->> 'destination', ''), p_package ->> 'title'), 160),
      left(p_package ->> 'summary', 500), true)
    returning * into pkg;
  elsif not pkg.is_published or pkg.archived_at is not null then
    raise exception 'SST_DEPARTURE_NOT_BOOKABLE';
  end if;

  -- A private departure with exactly the seats this booking needs (it never shows as a group date).
  insert into public.package_departures (package_id, departure_at, total_seats, adult_price_paise, child_price_paise,
    is_bookable, departure_status, is_customer_date)
  values (pkg.id, (p_travel_date + time '07:00') at time zone 'Asia/Kolkata', seats, settings.adult_price_paise,
    settings.child_price_paise, true, 'OPEN', true)
  returning * into dep;
  insert into public.package_pricing_rules (package_id, departure_id, adult_price_paise, child_price_paise)
  values (pkg.id, dep.id, settings.adult_price_paise, settings.child_price_paise)
  returning * into rule;

  -- Same checks, terms, seat hold and history as any other booking. If anything fails, the
  -- whole call rolls back, including the departure created above.
  return query select * from public.create_customer_booking(p_customer_id, dep.id, p_idempotency_key, p_request_fingerprint,
    p_contact, p_travellers,
    p_quote || jsonb_build_object('pricingRuleId', rule.id, 'pricingRuleUpdatedAt', rule.updated_at,
      'departureUpdatedAt', dep.updated_at, 'packageUpdatedAt', pkg.updated_at));
end;
$$;

revoke all on function public.create_customer_date_booking(uuid, jsonb, date, uuid, text, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.create_customer_date_booking(uuid, jsonb, date, uuid, text, jsonb, jsonb, jsonb) to service_role;
alter function public.create_customer_date_booking(uuid, jsonb, date, uuid, text, jsonb, jsonb, jsonb) set timezone = 'UTC';
revoke all on function public.create_customer_booking(uuid, uuid, uuid, text, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.create_customer_booking(uuid, uuid, uuid, text, jsonb, jsonb, jsonb) to service_role;
alter function public.create_customer_booking(uuid, uuid, uuid, text, jsonb, jsonb, jsonb) set timezone = 'UTC';

commit;
