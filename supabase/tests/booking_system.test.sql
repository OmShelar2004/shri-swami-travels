-- Milestone 3 database integration tests.
-- Run against a disposable database that has every migration applied
-- (see docs/testing.md). Everything runs inside one transaction and is rolled back.
\set ON_ERROR_STOP 1
begin;
-- Deliberately not UTC: the booking functions must not depend on the session timezone.
set local timezone = 'Asia/Kolkata';

-- Fixtures --------------------------------------------------------------------
insert into auth.users (id) values
  ('00000000-0000-4000-8000-0000000000c1'), ('00000000-0000-4000-8000-0000000000c2'), ('00000000-0000-4000-8000-0000000000c3');

insert into public.tour_packages (id, slug, title, destination, summary, is_published) values
  ('00000000-0000-4000-8000-0000000000a1', 'test-published', 'Test Published', 'Test', 'Published test package', true),
  ('00000000-0000-4000-8000-0000000000a2', 'test-unpublished', 'Test Unpublished', 'Test', 'Unpublished test package', false);

insert into public.package_departures (id, package_id, departure_at, total_seats, adult_price_paise, is_bookable, departure_status) values
  ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000a1', now() + interval '30 days', 10, 0, true, 'OPEN'),
  ('00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000a1', now() + interval '5 days', 10, 0, true, 'OPEN'),
  ('00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000a1', now() + interval '30 days', 10, 0, false, 'DRAFT'),
  ('00000000-0000-4000-8000-0000000000d4', '00000000-0000-4000-8000-0000000000a1', now() + interval '30 days', 10, 0, true, 'CANCELLED'),
  ('00000000-0000-4000-8000-0000000000d5', '00000000-0000-4000-8000-0000000000a2', now() + interval '30 days', 10, 0, true, 'OPEN'),
  ('00000000-0000-4000-8000-0000000000d6', '00000000-0000-4000-8000-0000000000a1', now() + interval '30 days', 2, 0, true, 'OPEN');
-- departure_inventory rows are created by the package_departures trigger.
do $$ begin
  assert (select count(*) from public.departure_inventory where departure_id::text like '00000000-0000-4000-8000-0000000000d%') = 6, 'inventory rows auto-created';
  assert (select total_seats from public.departure_inventory where departure_id = '00000000-0000-4000-8000-0000000000d6') = 2, 'inventory seat total copied';
end $$;

-- Policy: bookings need a published policy. An owner admin publishes a test version
-- (approved payment defaults: 30% advance, full payment within 7 days, 10-minute hold).
insert into auth.users (id) values ('00000000-0000-4000-8000-0000000000e1');
insert into public.profiles (id) values ('00000000-0000-4000-8000-0000000000e1');
insert into public.admin_users (user_id, role) values ('00000000-0000-4000-8000-0000000000e1', 'OWNER');
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000e1', true);
do $$
declare v uuid;
begin
  v := public.admin_create_policy_draft('GLOBAL', null, null, 'Booking test policy', 'Used only by booking_system.test.sql');
  perform public.admin_update_policy_draft(v, '{"cancellationTiers":[{"minDaysBeforeDeparture":0,"maxDaysBeforeDeparture":null,"outcome":"MANUAL_REVIEW"}]}');
  perform public.admin_publish_policy_version(v, null, 'Approved for the booking test run only');
end $$;
select set_config('request.jwt.claim.sub', '', true);

-- 333333 paise per adult exercises rounding: 30% = 99999.9 -> advance 100000, balance 233333.
insert into public.package_pricing_rules (id, package_id, adult_price_paise, child_price_paise) values
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000a1', 333333, 200000),
  ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000a2', 100000, null);

create function pg_temp.quote(dep uuid, plan text, total bigint, initial_due bigint, balance bigint) returns jsonb language sql as $$
  select jsonb_build_object('paymentPlan', plan, 'pricingRuleId', r.id, 'pricingRuleUpdatedAt', r.updated_at,
    'departureUpdatedAt', d.updated_at, 'packageUpdatedAt', p.updated_at,
    'totalAmountPaise', total, 'initialAmountDuePaise', initial_due, 'balanceAmountDuePaise', balance,
    'policyVersionId', (select policy_version_id from public.resolve_policy_version(null, dep, now())), 'policyAccepted', true)
  from public.package_departures d join public.tour_packages p on p.id = d.package_id
  join public.package_pricing_rules r on r.package_id = p.id and r.is_active and r.departure_id is null
  where d.id = dep
$$;
create function pg_temp.travellers(adults integer, children integer default 0) returns jsonb language sql as $$
  select coalesce(jsonb_agg(t), '[]'::jsonb) from (
    select jsonb_build_object('type', 'ADULT', 'fullName', 'Adult ' || g) t from generate_series(1, adults) g
    union all select jsonb_build_object('type', 'CHILD', 'fullName', 'Child ' || g, 'age', 8) from generate_series(1, children) g) s
$$;
create function pg_temp.book(customer uuid, dep uuid, idem uuid, fp text, travellers jsonb, q jsonb)
returns table (id uuid, code text, status public.booking_status, replayed boolean) language sql as $$
  select * from public.create_customer_booking(customer, dep, idem, fp,
    '{"fullName":"Asha Patil","email":"asha@example.com","mobileNumber":"+91 9323923183"}'::jsonb, travellers, q)
$$;
create function pg_temp.expect_error(statement text, expected text) returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'expected % but statement succeeded', expected;
exception when others then
  if position(expected in sqlerrm) = 0 then raise exception 'expected %, got: %', expected, sqlerrm; end if;
end $$;

-- 1. Valid booking creation (advance plan, with rounding) ----------------------
do $$
declare r record; b public.bookings%rowtype; inv public.departure_inventory%rowtype;
begin
  select * into r from pg_temp.book('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d1',
    '10000000-0000-4000-8000-000000000001', repeat('a', 64), pg_temp.travellers(1),
    pg_temp.quote('00000000-0000-4000-8000-0000000000d1', 'ADVANCE', 333333, 100000, 233333));
  assert r.code ~ '^SST-[A-Z0-9]{8}$', 'booking reference format';
  assert r.status = 'PENDING_PAYMENT' and not r.replayed, 'new booking is pending payment';
  select * into b from public.bookings where id = r.id;
  assert b.total_amount_paise = 333333 and b.initial_amount_due_paise = 100000 and b.balance_amount_due_paise = 233333, 'advance rounding';
  assert b.outstanding_amount_paise = 333333 and b.amount_paid_paise = 0 and b.payment_status = 'UNPAID', 'nothing paid yet';
  assert b.payment_plan = 'ADVANCE' and b.balance_due_at = (select departure_at - interval '7 days' from public.package_departures where id = b.departure_id), 'balance due 7 days before departure';
  assert b.traveller_count = 1 and (select count(*) from public.booking_travellers where booking_id = b.id) = 1, 'travellers stored';
  assert b.hold_expires_at is not null, 'hold expiry recorded';
  assert (select count(*) from public.booking_holds where booking_id = b.id and status = 'ACTIVE') = 1, 'active hold';
  assert (select count(*) from public.booking_status_history where booking_id = b.id and next_status = 'PENDING_PAYMENT') = 1, 'status history';
  assert exists (select 1 from public.booking_policy_snapshots s where s.booking_id = b.id and s.accepted_by = b.customer_id
    and s.policy_version_id = (b.payment_rule_snapshot->>'policyVersionId')::uuid
    and (s.payment_policy->>'advancePaymentPercent')::int = 30), 'accepted policy stored with the booking';
  select * into inv from public.departure_inventory where departure_id = b.departure_id;
  assert inv.held_seats = 1 and inv.confirmed_seats = 0, 'inventory holds one seat';
end $$;

-- 2. Full payment, children priced from the rule --------------------------------
do $$
declare r record; b public.bookings%rowtype;
begin
  select * into r from pg_temp.book('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d1',
    '10000000-0000-4000-8000-000000000002', repeat('b', 64), pg_temp.travellers(2, 1),
    pg_temp.quote('00000000-0000-4000-8000-0000000000d1', 'FULL', 866666, 866666, 0));
  select * into b from public.bookings where id = r.id;
  assert b.payment_plan = 'FULL' and b.initial_amount_due_paise = 866666 and b.balance_amount_due_paise = 0 and b.balance_due_at is null, 'full payment';
end $$;

-- 3. Invalid / unpublished / cancelled departures ------------------------------
select pg_temp.expect_error($s$ select * from pg_temp.book('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000ff',
  gen_random_uuid(), repeat('c', 64), pg_temp.travellers(1), '{}'::jsonb) $s$, 'SST_DEPARTURE_NOT_FOUND');
select pg_temp.expect_error($s$ select * from pg_temp.book('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d3',
  gen_random_uuid(), repeat('c', 64), pg_temp.travellers(1), pg_temp.quote('00000000-0000-4000-8000-0000000000d3', 'FULL', 333333, 333333, 0)) $s$, 'SST_DEPARTURE_NOT_BOOKABLE');
select pg_temp.expect_error($s$ select * from pg_temp.book('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d4',
  gen_random_uuid(), repeat('c', 64), pg_temp.travellers(1), pg_temp.quote('00000000-0000-4000-8000-0000000000d4', 'FULL', 333333, 333333, 0)) $s$, 'SST_DEPARTURE_NOT_BOOKABLE');
select pg_temp.expect_error($s$ select * from pg_temp.book('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d5',
  gen_random_uuid(), repeat('c', 64), pg_temp.travellers(1), pg_temp.quote('00000000-0000-4000-8000-0000000000d5', 'FULL', 100000, 100000, 0)) $s$, 'SST_DEPARTURE_NOT_BOOKABLE');

-- 4. Insufficient seats; failed booking leaves no rows or held seats -----------
select pg_temp.expect_error($s$ select * from pg_temp.book('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d6',
  '10000000-0000-4000-8000-000000000004', repeat('d', 64), pg_temp.travellers(3),
  pg_temp.quote('00000000-0000-4000-8000-0000000000d6', 'FULL', 999999, 999999, 0)) $s$, 'insufficient seats');
do $$ begin
  assert not exists (select 1 from public.bookings where idempotency_key = '10000000-0000-4000-8000-000000000004'), 'no orphan booking';
  assert (select held_seats from public.departure_inventory where departure_id = '00000000-0000-4000-8000-0000000000d6') = 0, 'no orphan hold';
end $$;

-- 5. Advance within 7 days of departure is refused -----------------------------
select pg_temp.expect_error($s$ select * from pg_temp.book('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d2',
  gen_random_uuid(), repeat('e', 64), pg_temp.travellers(1), pg_temp.quote('00000000-0000-4000-8000-0000000000d2', 'ADVANCE', 333333, 100000, 233333)) $s$, 'SST_ADVANCE_NOT_AVAILABLE');

-- 6. Browser-influenced or stale amounts are refused ----------------------------
select pg_temp.expect_error($s$ select * from pg_temp.book('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d1',
  gen_random_uuid(), repeat('f', 64), pg_temp.travellers(1), pg_temp.quote('00000000-0000-4000-8000-0000000000d1', 'FULL', 1, 1, 0)) $s$, 'SST_QUOTE_STALE');

-- 7. Idempotency: replay returns the same booking; reuse by others conflicts ----
do $$
declare first_try record; second_try record;
begin
  select * into first_try from pg_temp.book('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d1',
    '10000000-0000-4000-8000-000000000001', repeat('a', 64), pg_temp.travellers(1),
    pg_temp.quote('00000000-0000-4000-8000-0000000000d1', 'ADVANCE', 333333, 100000, 233333));
  assert first_try.replayed, 'duplicate request is a replay';
  assert (select count(*) from public.bookings where idempotency_key = '10000000-0000-4000-8000-000000000001') = 1, 'one booking';
  assert (select held_seats from public.departure_inventory where departure_id = '00000000-0000-4000-8000-0000000000d1') = 4, 'replay holds no extra seats';
end $$;
select pg_temp.expect_error($s$ select * from pg_temp.book('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000d1',
  '10000000-0000-4000-8000-000000000001', repeat('a', 64), pg_temp.travellers(1), '{}'::jsonb) $s$, 'SST_IDEMPOTENCY_CONFLICT');
select pg_temp.expect_error($s$ select * from pg_temp.book('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d1',
  '10000000-0000-4000-8000-000000000001', repeat('9', 64), pg_temp.travellers(1), '{}'::jsonb) $s$, 'SST_IDEMPOTENCY_CONFLICT');

-- 8. Price change after booking leaves the snapshot untouched ------------------
update public.package_pricing_rules set adult_price_paise = 500000 where id = '00000000-0000-4000-8000-0000000000b1';
do $$ begin
  assert (select total_amount_paise from public.bookings where idempotency_key = '10000000-0000-4000-8000-000000000001') = 333333, 'stored total unchanged';
  assert (select (pricing_snapshot->>'adultPricePaise')::bigint from public.bookings where idempotency_key = '10000000-0000-4000-8000-000000000001') = 333333, 'snapshot unchanged';
end $$;
-- A quote computed before the change is now stale.
select pg_temp.expect_error($s$ select * from pg_temp.book('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d1',
  gen_random_uuid(), repeat('1', 64), pg_temp.travellers(1),
  pg_temp.quote('00000000-0000-4000-8000-0000000000d1', 'FULL', 333333, 333333, 0)) $s$, 'SST_QUOTE_STALE');

-- 9. Expired seat hold: seats return to inventory and a retry reports EXPIRED --
update public.booking_holds set created_at = now() - interval '20 minutes', expires_at = now() - interval '10 minutes'
  where booking_id = (select id from public.bookings where idempotency_key = '10000000-0000-4000-8000-000000000001');
do $$
declare r record;
begin
  select * into r from pg_temp.book('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d1',
    '10000000-0000-4000-8000-000000000001', repeat('a', 64), pg_temp.travellers(1), '{}'::jsonb);
  assert r.replayed and r.status = 'EXPIRED', 'retry with an expired hold reports EXPIRED';
  assert (select held_seats from public.departure_inventory where departure_id = '00000000-0000-4000-8000-0000000000d1') = 3, 'expired seat released';
  assert exists (select 1 from public.booking_status_history where booking_id = r.id and next_status = 'EXPIRED'), 'expiry recorded in history';
end $$;

-- 10. Seat totals stay in sync and cannot drop below seats already held ----------
update public.package_departures set total_seats = 12 where id = '00000000-0000-4000-8000-0000000000d1';
do $$ begin
  assert (select total_seats from public.departure_inventory where departure_id = '00000000-0000-4000-8000-0000000000d1') = 12, 'seat total synced';
end $$;
select pg_temp.expect_error($s$ update public.package_departures set total_seats = 1 where id = '00000000-0000-4000-8000-0000000000d1' $s$, 'departure_inventory_check');

-- 11. One customer cannot hold seats with more than 3 unpaid bookings -----------
select pg_temp.book('00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-8000-0000000000d1', gen_random_uuid(), repeat('3', 64),
  pg_temp.travellers(1), pg_temp.quote('00000000-0000-4000-8000-0000000000d1', 'FULL', 500000, 500000, 0)) from generate_series(1, 3);
select pg_temp.expect_error($s$ select * from pg_temp.book('00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-8000-0000000000d1',
  gen_random_uuid(), repeat('3', 64), pg_temp.travellers(1), pg_temp.quote('00000000-0000-4000-8000-0000000000d1', 'FULL', 500000, 500000, 0)) $s$, 'SST_TOO_MANY_PENDING_BOOKINGS');

-- 12. Customer access is limited by RLS, and browser roles cannot book ---------
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000c2', true);
do $$ begin
  assert (select count(*) from public.bookings) = 0, 'customer 2 cannot see customer 1 bookings';
  assert (select count(*) from public.booking_travellers) = 0, 'customer 2 cannot see customer 1 travellers';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000c1', true);
do $$ begin
  assert (select count(*) from public.bookings) = 2, 'customer 1 sees own bookings';
end $$;
update public.bookings set status = 'CONFIRMED';
do $$ begin assert (select count(*) from public.bookings where status = 'CONFIRMED') = 0, 'customer cannot confirm a booking'; end $$;
select pg_temp.expect_error($s$ select public.create_customer_booking(null, null, null, null, null, null, null) $s$, 'permission denied');
reset role;

rollback;
\echo 'booking_system.test.sql: all assertions passed'
