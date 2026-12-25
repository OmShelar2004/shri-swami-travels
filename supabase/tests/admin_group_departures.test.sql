-- Database tests: admin_add_group_departure and admin_set_departure_open.
-- Run against a database with every migration applied (see docs/testing.md).
-- Everything runs inside one transaction and is rolled back, so it leaves no data behind.
-- Written to work as-is in the Supabase SQL Editor and in psql.
begin;
set local timezone = 'Asia/Kolkata';

insert into auth.users (id) values ('00000000-0000-4000-8000-0000000006c1'), ('00000000-0000-4000-8000-0000000006a1'), ('00000000-0000-4000-8000-0000000006e1');
insert into public.profiles (id) values ('00000000-0000-4000-8000-0000000006a1'), ('00000000-0000-4000-8000-0000000006e1');
insert into public.admin_users (user_id, role) values ('00000000-0000-4000-8000-0000000006a1', 'STAFF'), ('00000000-0000-4000-8000-0000000006e1', 'OWNER');

create function pg_temp.expect_error(statement text, expected text) returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'expected % but statement succeeded', expected;
exception when others then
  if position(expected in sqlerrm) = 0 then raise exception 'expected %, got: %', expected, sqlerrm; end if;
end $$;

-- Adds a date `days` from now, with the same named arguments the website sends.
create function pg_temp.add(days integer, seats integer default 10, adult bigint default 500000, child bigint default 200000,
  return_days integer default null, cutoff_days integer default null) returns uuid language sql as $$
  select public.admin_add_group_departure(
    p_package => '{"slug":"test-group-date","title":"Test Group Date","destination":"Test","summary":"Group date test tour"}'::jsonb,
    p_departure_at => now() + make_interval(days => days),
    p_return_at => now() + make_interval(days => return_days),
    p_booking_cutoff_at => now() + make_interval(days => cutoff_days),
    p_total_seats => seats, p_adult_price_paise => adult, p_child_price_paise => child,
    p_pickup_information => '  Main office, 6 am ')
$$;
create function pg_temp.dep(days integer) returns uuid language sql security definer as $$
  select d.id from public.package_departures d join public.tour_packages p on p.id = d.package_id
  where p.slug = 'test-group-date' and d.departure_at = now() + make_interval(days => days) and not d.is_customer_date
$$;

-- 1. Who may add a date --------------------------------------------------------------
set local role anon;
select pg_temp.expect_error('select pg_temp.add(20)', 'permission denied');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000006c1', true);
select pg_temp.expect_error('select pg_temp.add(20)', 'SST_FORBIDDEN');
select pg_temp.expect_error('select public.admin_set_departure_open(gen_random_uuid(), false)', 'SST_FORBIDDEN');
-- An admin who has not entered the two-step code.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000006a1', true);
select set_config('request.jwt.claims', '{"aal":"aal1"}', true);
select pg_temp.expect_error('select pg_temp.add(20)', 'SST_FORBIDDEN');
select set_config('request.jwt.claims', '', true);

-- 2. Staff add dates; the tour record, seats and price are created -----------------------
select pg_temp.add(20, 10, 500000, 200000, 23, 18);
select pg_temp.add(30, 5, 600000, null);
reset role;
do $$
declare d public.package_departures%rowtype;
begin
  select * into d from public.package_departures where id = pg_temp.dep(20);
  assert d.departure_status = 'OPEN' and d.is_bookable and not d.is_customer_date, 'open group date';
  assert d.pickup_information = 'Main office, 6 am', 'pickup trimmed';
  assert d.return_at = now() + interval '23 days' and d.booking_cutoff_at = now() + interval '18 days', 'dates kept';
  assert (select total_seats || '/' || held_seats || '/' || confirmed_seats from public.departure_inventory where departure_id = d.id) = '10/0/0', 'seats ready';
  assert (select adult_price_paise || '/' || child_price_paise from public.package_pricing_rules where departure_id = d.id and is_active) = '500000/200000', 'price ready';
  assert (select count(*) from public.tour_packages where slug = 'test-group-date' and is_published) = 1, 'one tour record';
  assert (select count(*) from public.admin_activity_logs where action = 'DEPARTURE_ADDED' and actor_id = '00000000-0000-4000-8000-0000000006a1') = 2, 'logged';
end $$;

-- 3. Refused values ------------------------------------------------------------------
set local role authenticated;
select pg_temp.expect_error('select pg_temp.add(20)', 'SST_DEPARTURE_EXISTS');
select pg_temp.expect_error('select pg_temp.add(-1)', 'SST_INVALID_DEPARTURE_DATES');
select pg_temp.expect_error('select pg_temp.add(800)', 'SST_INVALID_DEPARTURE_DATES');
select pg_temp.expect_error('select pg_temp.add(40, return_days => 39)', 'SST_INVALID_DEPARTURE_DATES');
select pg_temp.expect_error('select pg_temp.add(40, cutoff_days => 41)', 'SST_INVALID_DEPARTURE_DATES');
select pg_temp.expect_error('select pg_temp.add(40, 0)', 'SST_INVALID_REQUEST');
select pg_temp.expect_error('select pg_temp.add(40, 10, 0)', 'SST_INVALID_REQUEST');
-- Direct writes stay blocked, even for admins.
select pg_temp.expect_error($s$ insert into public.package_departures (package_id, departure_at, total_seats, adult_price_paise)
  select id, now() + interval '50 days', 5, 100 from public.tour_packages where slug = 'test-group-date' $s$, 'row-level security');
reset role;

-- 4. A customer books the added date at its price ----------------------------------------
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000006e1', true);
do $$
declare v uuid;
begin
  v := public.admin_create_policy_draft('GLOBAL', null, null, 'Group date test policy', 'Used only by admin_group_departures.test.sql');
  perform public.admin_update_policy_draft(v, '{"cancellationTiers":[{"minDaysBeforeDeparture":0,"maxDaysBeforeDeparture":null,"outcome":"MANUAL_REVIEW"}]}');
  perform public.admin_publish_policy_version(v, null, 'Approved for the group date test run only');
end $$;
create function pg_temp.book(d uuid, idem uuid) returns uuid language sql as $$
  select (public.create_customer_booking('00000000-0000-4000-8000-0000000006c1', d, idem, repeat('d', 64),
    '{"fullName":"Asha Patil","email":"asha@example.com","mobileNumber":"+91 9323923183"}'::jsonb,
    '[{"type":"ADULT","fullName":"Adult 1"},{"type":"CHILD","fullName":"Child 1"}]'::jsonb,
    (select jsonb_build_object('paymentPlan', 'FULL', 'totalAmountPaise', 700000, 'initialAmountDuePaise', 700000, 'balanceAmountDuePaise', 0,
        'pricingRuleId', r.id, 'pricingRuleUpdatedAt', r.updated_at, 'departureUpdatedAt', x.updated_at, 'packageUpdatedAt', p.updated_at,
        'policyVersionId', (select policy_version_id from public.resolve_policy_version(null, d, now())), 'policyAccepted', true)
      from public.package_departures x join public.tour_packages p on p.id = x.package_id
        join public.package_pricing_rules r on r.departure_id = x.id where x.id = d))).result_booking_id
$$;
do $$
declare b uuid := pg_temp.book(pg_temp.dep(20), '60000000-0000-4000-8000-000000000001');
begin
  assert (select total_amount_paise from public.bookings where id = b) = 700000, 'charged the added price';
  assert (select held_seats from public.departure_inventory where departure_id = pg_temp.dep(20)) = 2, 'seats held';
end $$;

-- 5. Closing stops new bookings and keeps existing ones; reopening allows them again ---------
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000006a1', true);
select public.admin_set_departure_open(p_departure_id => pg_temp.dep(20), p_open => false);
select public.admin_set_departure_open(p_departure_id => pg_temp.dep(20), p_open => false);
reset role;
do $$ begin
  assert (select departure_status = 'CLOSED' and not is_bookable from public.package_departures where id = pg_temp.dep(20)), 'closed';
  assert (select status from public.bookings where idempotency_key = '60000000-0000-4000-8000-000000000001') = 'PENDING_PAYMENT', 'existing booking untouched';
  assert (select count(*) from public.admin_activity_logs where action = 'DEPARTURE_CLOSED') = 1, 'logged once';
end $$;
select pg_temp.expect_error($s$ select pg_temp.book(pg_temp.dep(20), '60000000-0000-4000-8000-000000000002') $s$, 'SST_DEPARTURE_NOT_BOOKABLE');
set local role authenticated;
select public.admin_set_departure_open(pg_temp.dep(20), true);
reset role;
do $$ begin
  assert pg_temp.book(pg_temp.dep(20), '60000000-0000-4000-8000-000000000003') is not null, 'bookable again';
end $$;

-- A customer's own date and a cancelled date cannot be changed here.
update public.package_departures set is_customer_date = true where id = pg_temp.dep(30);
do $$
declare own uuid := (select id from public.package_departures where departure_at = now() + interval '30 days' and is_customer_date);
begin
  perform pg_temp.expect_error(format('select public.admin_set_departure_open(%L, false)', own), 'SST_DEPARTURE_NOT_FOUND');
  update public.package_departures set is_customer_date = false, departure_status = 'CANCELLED' where id = own;
  perform pg_temp.expect_error(format('select public.admin_set_departure_open(%L, true)', own), 'SST_DEPARTURE_NOT_FOUND');
end $$;

-- A tour switched off in the booking system gets no new dates.
update public.tour_packages set is_published = false where slug = 'test-group-date';
select pg_temp.expect_error('select pg_temp.add(60)', 'SST_TOUR_NOT_AVAILABLE');

rollback;
select 'admin_group_departures.test.sql: all assertions passed' as result;
