-- Refund split and payment status tests: admin_create_split_refund and the refunds trigger.
-- Run against a database with every migration applied (see docs/testing.md).
-- Everything runs inside one transaction and is rolled back, so it leaves no data behind.
-- Written to work as-is in the Supabase SQL Editor and in psql.
begin;
set local timezone = 'Asia/Kolkata';

-- Fixtures --------------------------------------------------------------------
insert into auth.users (id) values ('00000000-0000-4000-8000-0000000009c1');

insert into public.tour_packages (id, slug, title, destination, summary, is_published) values
  ('00000000-0000-4000-8000-0000000009a1', 'test-split-refunds', 'Test Split Refunds', 'Test', 'Refund test package', true);

insert into public.package_departures (id, package_id, departure_at, total_seats, adult_price_paise, is_bookable, departure_status) values
  ('00000000-0000-4000-8000-0000000009d1', '00000000-0000-4000-8000-0000000009a1', now() + interval '30 days', 10, 0, true, 'OPEN'),
  ('00000000-0000-4000-8000-0000000009d2', '00000000-0000-4000-8000-0000000009a1', now() + interval '30 days', 2, 0, true, 'OPEN');

insert into public.package_pricing_rules (id, package_id, adult_price_paise) values
  ('00000000-0000-4000-8000-0000000009b1', '00000000-0000-4000-8000-0000000009a1', 500000);

-- Bookings need a published policy: an owner admin publishes a test version
-- (approved payment defaults: 30% advance, full payment within 7 days, 10-minute hold).
insert into auth.users (id) values ('00000000-0000-4000-8000-0000000009e1');
insert into public.profiles (id) values ('00000000-0000-4000-8000-0000000009e1');
insert into public.admin_users (user_id, role) values ('00000000-0000-4000-8000-0000000009e1', 'OWNER');
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000009e1', true);
do $$
declare v uuid;
begin
  v := public.admin_create_policy_draft('GLOBAL', null, null, 'Refunds test policy', 'Used only by split_refunds.test.sql');
  perform public.admin_update_policy_draft(v, '{"cancellationTiers":[{"minDaysBeforeDeparture":0,"maxDaysBeforeDeparture":null,"outcome":"MANUAL_REVIEW"}]}');
  perform public.admin_publish_policy_version(v, null, 'Approved for the refund test run only');
end $$;
select set_config('request.jwt.claim.sub', '', true);

-- Books one or two adults; returns the booking id.
create function pg_temp.book(dep uuid, idem uuid, plan text, adults integer) returns uuid language sql as $$
  select (public.create_customer_booking('00000000-0000-4000-8000-0000000009c1', dep, idem, repeat('b', 64),
    '{"fullName":"Asha Patil","email":"asha@example.com","mobileNumber":"+91 9323923183"}'::jsonb,
    (select jsonb_agg(jsonb_build_object('type', 'ADULT', 'fullName', 'Adult ' || g)) from generate_series(1, adults) g),
    (select jsonb_build_object('paymentPlan', plan, 'pricingRuleId', r.id, 'pricingRuleUpdatedAt', r.updated_at,
       'departureUpdatedAt', d.updated_at, 'packageUpdatedAt', p.updated_at,
       'totalAmountPaise', 500000 * adults,
       'initialAmountDuePaise', case when plan = 'FULL' then 500000 * adults else ceil(500000 * adults * 30 / 100.0)::bigint end,
       'balanceAmountDuePaise', case when plan = 'FULL' then 0 else 500000 * adults - ceil(500000 * adults * 30 / 100.0)::bigint end,
       'policyVersionId', (select policy_version_id from public.resolve_policy_version(null, dep, now())), 'policyAccepted', true)
     from public.package_departures d join public.tour_packages p on p.id = d.package_id
     join public.package_pricing_rules r on r.package_id = p.id where d.id = dep))).result_booking_id
$$;
-- Stores the Razorpay order the server would create for an instalment.
create function pg_temp.order_for(booking uuid, kind public.payment_kind, order_id text) returns void language sql as $$
  insert into public.payments (booking_id, provider_order_id, amount_paise, payment_kind)
  select id, order_id, case when kind = 'INITIAL' then initial_amount_due_paise else balance_amount_due_paise end, kind
  from public.bookings where id = booking
$$;
create function pg_temp.pay(order_id text, payment_id text, amount bigint, source text default 'CHECKOUT')
returns table (code text, booking_code text, status public.booking_status) language sql as $$
  select * from public.record_razorpay_payment(order_id, payment_id, amount, 'INR', '{}'::jsonb, source)
$$;
create function pg_temp.expect_error(statement text, expected text) returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'expected % but statement succeeded', expected;
exception when others then
  if position(expected in sqlerrm) = 0 then raise exception 'expected %, got: %', expected, sqlerrm; end if;
end $$;

-- A paid and cancelled booking with the given refund approved; returns the cancellation request.
create function pg_temp.approved(booking uuid, refund bigint) returns uuid language plpgsql as $$
declare request uuid;
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000009c1', true);
  request := public.request_booking_cancellation((select b.booking_code from public.bookings b where b.id = booking), 'Refund test');
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000009e1', true);
  perform public.admin_decide_cancellation(request, true, refund, 'Refund test approval');
  return request;
end $$;

-- 1. Advance (1,500.00) + balance (3,500.00), refund 3,750.00: split over both payments ----------
do $$
declare
  b uuid := pg_temp.book('00000000-0000-4000-8000-0000000009d1', '90000000-0000-4000-8000-000000000001', 'ADVANCE', 1);
  request uuid; ref record; n integer := 0;
begin
  perform pg_temp.order_for(b, 'INITIAL', 'order_Split1');
  perform pg_temp.pay('order_Split1', 'pay_Split1', 150000);
  perform pg_temp.order_for(b, 'BALANCE', 'order_Split2');
  perform pg_temp.pay('order_Split2', 'pay_Split2', 350000);
  request := pg_temp.approved(b, 375000);

  -- Customers cannot record refunds.
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000009c1', true);
  perform pg_temp.expect_error(format('select public.admin_create_split_refund(%L, 375000)', request), 'SST_FORBIDDEN');
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000009e1', true);

  -- More than approved: nothing at all is recorded, not even the first part.
  perform pg_temp.expect_error(format('select public.admin_create_split_refund(%L, 375001)', request), 'SST_REFUND_EXCEEDS_APPROVED');
  assert (select count(*) from public.refunds where cancellation_request_id = request) = 0, 'a refused split leaves nothing behind';

  assert public.admin_create_split_refund(request, 375000) = 2, 'two parts';
  assert (select r.amount_paise from public.refunds r join public.payments p on p.id = r.payment_id
          where r.cancellation_request_id = request and p.provider_order_id = 'order_Split2') = 350000, 'larger payment used in full';
  assert (select r.amount_paise from public.refunds r join public.payments p on p.id = r.payment_id
          where r.cancellation_request_id = request and p.provider_order_id = 'order_Split1') = 25000, 'rest from the other payment';
  perform pg_temp.expect_error(format('select public.admin_create_split_refund(%L, 375000)', request), 'SST_REFUND_EXCEEDS_APPROVED');
  assert (select payment_status from public.bookings where id = b) = 'PAID', 'pending refunds do not change the payment status';

  for ref in select id from public.refunds where cancellation_request_id = request order by amount_paise loop
    n := n + 1;
    perform public.admin_update_refund_status(ref.id, 'REFUNDED', 'rfnd_split_' || n, null);
    assert (select payment_status from public.bookings where id = b) = 'PARTIALLY_REFUNDED', 'part of the money returned';
  end loop;
  assert (select status from public.bookings where id = b) = 'REFUNDED', 'booking refund complete';
end $$;

-- 2. A refund that fits one payment stays whole; a failed part can be recorded again; full refund -> REFUNDED
do $$
declare
  b uuid := pg_temp.book('00000000-0000-4000-8000-0000000009d1', '90000000-0000-4000-8000-000000000002', 'ADVANCE', 1);
  request uuid; failed_id uuid; ref record; n integer := 0;
begin
  perform pg_temp.order_for(b, 'INITIAL', 'order_Split3');
  perform pg_temp.pay('order_Split3', 'pay_Split3', 150000);
  perform pg_temp.order_for(b, 'BALANCE', 'order_Split4');
  perform pg_temp.pay('order_Split4', 'pay_Split4', 350000);
  request := pg_temp.approved(b, 500000);

  assert public.admin_create_split_refund(request, 200000) = 1, 'fits in the larger payment';
  select id into failed_id from public.refunds where cancellation_request_id = request;
  perform public.admin_update_refund_status(failed_id, 'FAILED', null, 'Bank refused');
  assert (select payment_status from public.bookings where id = b) = 'PAID', 'a failed refund returns nothing';

  assert public.admin_create_split_refund(request, 500000) = 2, 'failed refund no longer counts';
  for ref in select id from public.refunds where cancellation_request_id = request and status = 'PENDING' loop
    n := n + 1;
    perform public.admin_update_refund_status(ref.id, 'REFUNDED', 'rfnd_full_' || n, null);
  end loop;
  assert (select payment_status from public.bookings where id = b) = 'REFUNDED', 'all money returned';
end $$;

rollback;
