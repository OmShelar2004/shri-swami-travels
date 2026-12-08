-- Milestone 4 database tests: record_razorpay_payment.
-- Run against a database with every migration applied (see docs/testing.md).
-- Everything runs inside one transaction and is rolled back, so it leaves no data behind.
-- Written to work as-is in the Supabase SQL Editor and in psql.
begin;
set local timezone = 'Asia/Kolkata';

-- Fixtures --------------------------------------------------------------------
insert into auth.users (id) values ('00000000-0000-4000-8000-0000000004c1');

insert into public.tour_packages (id, slug, title, destination, summary, is_published) values
  ('00000000-0000-4000-8000-0000000004a1', 'test-payments', 'Test Payments', 'Test', 'Payment test package', true);

insert into public.package_departures (id, package_id, departure_at, total_seats, adult_price_paise, is_bookable, departure_status) values
  ('00000000-0000-4000-8000-0000000004d1', '00000000-0000-4000-8000-0000000004a1', now() + interval '30 days', 10, 0, true, 'OPEN'),
  ('00000000-0000-4000-8000-0000000004d2', '00000000-0000-4000-8000-0000000004a1', now() + interval '30 days', 2, 0, true, 'OPEN');

insert into public.package_pricing_rules (id, package_id, adult_price_paise) values
  ('00000000-0000-4000-8000-0000000004b1', '00000000-0000-4000-8000-0000000004a1', 500000);

-- Bookings need a published policy: an owner admin publishes a test version
-- (approved payment defaults: 30% advance, full payment within 7 days, 10-minute hold).
insert into auth.users (id) values ('00000000-0000-4000-8000-0000000004e1');
insert into public.profiles (id) values ('00000000-0000-4000-8000-0000000004e1');
insert into public.admin_users (user_id, role) values ('00000000-0000-4000-8000-0000000004e1', 'OWNER');
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000004e1', true);
do $$
declare v uuid;
begin
  v := public.admin_create_policy_draft('GLOBAL', null, null, 'Payments test policy', 'Used only by payments.test.sql');
  perform public.admin_update_policy_draft(v, '{"cancellationTiers":[{"minDaysBeforeDeparture":0,"maxDaysBeforeDeparture":null,"outcome":"MANUAL_REVIEW"}]}');
  perform public.admin_publish_policy_version(v, null, 'Approved for the payments test run only');
end $$;
select set_config('request.jwt.claim.sub', '', true);

-- Books one or two adults; returns the booking id.
create function pg_temp.book(dep uuid, idem uuid, plan text, adults integer) returns uuid language sql as $$
  select (public.create_customer_booking('00000000-0000-4000-8000-0000000004c1', dep, idem, repeat('b', 64),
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

-- 1. Full payment confirms the booking and converts the seat hold ----------------
do $$
declare b uuid := pg_temp.book('00000000-0000-4000-8000-0000000004d1', '40000000-0000-4000-8000-000000000001', 'FULL', 1);
  r record; bk public.bookings%rowtype;
begin
  perform pg_temp.order_for(b, 'INITIAL', 'order_Full1');
  select * into r from pg_temp.pay('order_Full1', 'pay_Full1', 500000);
  assert r.code = 'RECORDED' and r.status = 'CONFIRMED', 'full payment confirms';
  select * into bk from public.bookings where id = b;
  assert bk.amount_paid_paise = 500000 and bk.payment_status = 'PAID' and bk.confirmed_at is not null and bk.hold_expires_at is null, 'booking marked paid';
  assert (select status from public.booking_holds where booking_id = b) = 'CONVERTED', 'hold converted';
  assert (select held_seats || '/' || confirmed_seats from public.departure_inventory where departure_id = '00000000-0000-4000-8000-0000000004d1') = '0/1', 'seat moved from held to confirmed';
  assert (select status from public.payments where provider_order_id = 'order_Full1') = 'CAPTURED', 'payment captured';
  assert (select count(*) from public.payment_transactions where provider_order_id = 'order_Full1') = 1, 'transaction stored';
  assert exists (select 1 from public.booking_status_history where booking_id = b and next_status = 'CONFIRMED' and reason = 'PAYMENT_CAPTURED'), 'history written';

  -- 2. The same payment reported again (checkout retry or repeated webhook) changes nothing.
  select * into r from pg_temp.pay('order_Full1', 'pay_Full1', 500000, 'WEBHOOK');
  assert r.code = 'ALREADY_RECORDED' and r.status = 'CONFIRMED', 'repeat is a no-op';
  assert (select amount_paid_paise from public.bookings where id = b) = 500000, 'not counted twice';
  assert (select confirmed_seats from public.departure_inventory where departure_id = '00000000-0000-4000-8000-0000000004d1') = 1, 'seats not counted twice';

  -- 3. A different payment for an already-paid order is never applied.
  select * into r from pg_temp.pay('order_Full1', 'pay_Full2', 500000, 'WEBHOOK');
  assert r.code = 'DUPLICATE_PAYMENT', 'second payment flagged';
  assert (select amount_paid_paise from public.bookings where id = b) = 500000, 'second payment not added';
  assert exists (select 1 from public.booking_status_history where booking_id = b and reason = 'DUPLICATE_PAYMENT_NEEDS_REFUND'), 'flagged for refund';
end $$;

-- 4. Advance then balance ------------------------------------------------------------
do $$
declare b uuid := pg_temp.book('00000000-0000-4000-8000-0000000004d1', '40000000-0000-4000-8000-000000000002', 'ADVANCE', 1);
  r record; bk public.bookings%rowtype;
begin
  perform pg_temp.order_for(b, 'INITIAL', 'order_Adv1');
  select * into r from pg_temp.pay('order_Adv1', 'pay_Adv1', 150000);
  assert r.code = 'RECORDED' and r.status = 'BALANCE_PENDING', 'advance secures seats, balance pending';
  select * into bk from public.bookings where id = b;
  assert bk.amount_paid_paise = 150000 and bk.payment_status = 'PARTIALLY_PAID' and bk.outstanding_amount_paise = 350000 and bk.confirmed_at is null, 'advance recorded';

  perform pg_temp.order_for(b, 'BALANCE', 'order_Bal1');
  select * into r from pg_temp.pay('order_Bal1', 'pay_Bal1', 350000, 'WEBHOOK');
  assert r.code = 'RECORDED' and r.status = 'CONFIRMED', 'balance confirms';
  select * into bk from public.bookings where id = b;
  assert bk.amount_paid_paise = 500000 and bk.payment_status = 'PAID' and bk.confirmed_at is not null, 'fully paid';
  assert (select confirmed_seats from public.departure_inventory where departure_id = '00000000-0000-4000-8000-0000000004d1') = 2, 'balance does not take extra seats';
end $$;

-- 5. Wrong amount, wrong currency and unknown orders are refused --------------------
do $$
declare b uuid := pg_temp.book('00000000-0000-4000-8000-0000000004d1', '40000000-0000-4000-8000-000000000003', 'FULL', 1);
  r record;
begin
  perform pg_temp.order_for(b, 'INITIAL', 'order_Wrong1');
  select * into r from pg_temp.pay('order_Wrong1', 'pay_Wrong1', 100);
  assert r.code = 'AMOUNT_MISMATCH', 'amount must match the order';
  select * into r from public.record_razorpay_payment('order_Wrong1', 'pay_Wrong1', 500000, 'USD', '{}'::jsonb, 'CHECKOUT');
  assert r.result_code = 'AMOUNT_MISMATCH', 'currency must be INR';
  assert (select status from public.payments where provider_order_id = 'order_Wrong1') = 'CREATED', 'order still unpaid';
  assert (select amount_paid_paise from public.bookings where id = b) = 0, 'nothing applied';
  select * into r from pg_temp.pay('order_Unknown', 'pay_Unknown', 500000);
  assert r.code = 'UNKNOWN_ORDER', 'unknown order';
  perform pg_temp.expect_error($s$ select pg_temp.order_for((select booking_id from public.payments where provider_order_id = 'order_Wrong1'), 'INITIAL', 'order_Wrong2') $s$, 'payments_one_open_order_idx');
end $$;

-- 6. Late payment: hold expired, seats still free -> seats reallocated -----------
do $$
declare b uuid := pg_temp.book('00000000-0000-4000-8000-0000000004d1', '40000000-0000-4000-8000-000000000004', 'FULL', 1);
  r record;
begin
  perform pg_temp.order_for(b, 'INITIAL', 'order_Late1');
  update public.booking_holds set created_at = now() - interval '20 minutes', expires_at = now() - interval '10 minutes' where booking_id = b;
  perform public.expire_stale_bookings();
  assert (select status from public.bookings where id = b) = 'EXPIRED', 'booking expired before payment arrived';
  select * into r from pg_temp.pay('order_Late1', 'pay_Late1', 500000, 'WEBHOOK');
  assert r.code = 'RECORDED' and r.status = 'CONFIRMED', 'late payment confirmed when seats are free';
  assert exists (select 1 from public.booking_status_history where booking_id = b and reason = 'LATE_PAYMENT_REALLOCATED'), 'late reallocation recorded';
end $$;

-- 7. Late payment: seats taken meanwhile -> money recorded, flagged for the office -----
do $$
declare first_booking uuid := pg_temp.book('00000000-0000-4000-8000-0000000004d2', '40000000-0000-4000-8000-000000000005', 'FULL', 2);
  second_booking uuid; r record; bk public.bookings%rowtype;
begin
  perform pg_temp.order_for(first_booking, 'INITIAL', 'order_NoSeats1');
  update public.booking_holds set created_at = now() - interval '20 minutes', expires_at = now() - interval '10 minutes' where booking_id = first_booking;
  perform public.expire_stale_bookings();
  second_booking := pg_temp.book('00000000-0000-4000-8000-0000000004d2', '40000000-0000-4000-8000-000000000006', 'FULL', 2);
  select * into r from pg_temp.pay('order_NoSeats1', 'pay_NoSeats1', 1000000, 'WEBHOOK');
  assert r.code = 'NEEDS_REVIEW' and r.status = 'EXPIRED', 'no seats: flagged, booking stays expired';
  select * into bk from public.bookings where id = first_booking;
  assert bk.amount_paid_paise = 1000000 and bk.payment_status = 'PAID', 'money is still recorded';
  assert (select total_seats - held_seats - confirmed_seats from public.departure_inventory where departure_id = '00000000-0000-4000-8000-0000000004d2') = 0, 'no overselling';
  assert exists (select 1 from public.booking_status_history where booking_id = first_booking and reason = 'PAID_AFTER_HOLD_EXPIRED_NO_SEATS'), 'office review recorded';
end $$;

-- 8. Browser roles can never record payments --------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000004c1', true);
select pg_temp.expect_error($s$ select public.record_razorpay_payment('order_Full1', 'pay_X', 1, 'INR', '{}'::jsonb, 'CHECKOUT') $s$, 'permission denied');
reset role;

rollback;
select 'payments.test.sql: all assertions passed' as result;
