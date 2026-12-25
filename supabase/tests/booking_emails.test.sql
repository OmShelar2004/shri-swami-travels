-- Database tests for booking confirmation emails: claim_booking_email.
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
  v := public.admin_create_policy_draft('GLOBAL', null, null, 'Emails test policy', 'Used only by booking_emails.test.sql');
  perform public.admin_update_policy_draft(v, '{"cancellationTiers":[{"minDaysBeforeDeparture":0,"maxDaysBeforeDeparture":null,"outcome":"MANUAL_REVIEW"}]}');
  perform public.admin_publish_policy_version(v, null, 'Approved for the emails test run only');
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

-- 1. Nothing is due before payment; one email after full payment, never two ------------
do $$
declare b uuid := pg_temp.book('00000000-0000-4000-8000-0000000004d1', '40000000-0000-4000-8000-000000000001', 'FULL', 1);
  ref text; r record;
begin
  select booking_code into ref from public.bookings where id = b;
  assert (select language from public.bookings where id = b) = 'en', 'English by default';
  assert (select count(*) from public.claim_booking_email(ref)) = 0, 'unpaid booking gets no email';
  assert (select count(*) from public.claim_booking_email('SST-UNKNOWN1')) = 0, 'unknown booking gets no email';

  perform pg_temp.order_for(b, 'INITIAL', 'order_Full1');
  perform pg_temp.pay('order_Full1', 'pay_Full1', 500000);
  select * into r from public.claim_booking_email(ref);
  assert r.email_kind = 'CONFIRMED' and r.email_attempt = 1, 'confirmation is due';
  assert (select count(*) from public.claim_booking_email(ref)) = 0, 'not claimed twice while sending';
  update public.booking_emails set status = 'SENT', sent_at = now() where id = r.email_id;
  assert (select count(*) from public.claim_booking_email(ref)) = 0, 'not sent twice';
  update public.booking_emails set claimed_at = now() - interval '1 day' where id = r.email_id;
  assert (select count(*) from public.claim_booking_email(ref)) = 0, 'not sent again later';
end $$;

-- 2. Advance, then balance: one email for each -----------------------------------
do $$
declare b uuid := pg_temp.book('00000000-0000-4000-8000-0000000004d1', '40000000-0000-4000-8000-000000000002', 'ADVANCE', 1);
  ref text; r record;
begin
  select booking_code into ref from public.bookings where id = b;
  perform pg_temp.order_for(b, 'INITIAL', 'order_Adv1');
  perform pg_temp.pay('order_Adv1', 'pay_Adv1', 150000);
  select * into r from public.claim_booking_email(ref);
  assert r.email_kind = 'ADVANCE_RECEIVED', 'advance email is due';
  perform pg_temp.order_for(b, 'BALANCE', 'order_Bal1');
  perform pg_temp.pay('order_Bal1', 'pay_Bal1', 350000);
  select * into r from public.claim_booking_email(ref);
  assert r.email_kind = 'CONFIRMED', 'confirmation is due after the balance';

  -- 3. A failed or abandoned email can be claimed again, up to 5 times.
  update public.booking_emails set status = 'FAILED' where id = r.email_id;
  select * into r from public.claim_booking_email(ref);
  assert r.email_attempt = 2, 'failed email is retried';
  update public.booking_emails set claimed_at = now() - interval '6 minutes' where id = r.email_id;
  select * into r from public.claim_booking_email(ref);
  assert r.email_attempt = 3, 'abandoned email is retried';
  update public.booking_emails set status = 'FAILED', attempts = 5 where id = r.email_id;
  assert (select count(*) from public.claim_booking_email(ref)) = 0, 'gives up after 5 attempts';
end $$;

-- 4. Browser roles can neither claim nor read emails ------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000004c1', true);
select pg_temp.expect_error($s$ select public.claim_booking_email('SST-ABCD1234') $s$, 'permission denied');
select pg_temp.expect_error($s$ select 1 from public.booking_emails $s$, 'permission denied');
reset role;

rollback;
select 'booking_emails.test.sql: all assertions passed' as result;
