-- Database tests: tour_booking_settings, create_customer_date_booking and the custom "pay now" amount.
-- Run against a database with every migration applied (see docs/testing.md).
-- Everything runs inside one transaction and is rolled back, so it leaves no data behind.
-- Written to work as-is in the Supabase SQL Editor and in psql.
begin;
set local timezone = 'Asia/Kolkata';

-- Fixtures --------------------------------------------------------------------
insert into auth.users (id) values ('00000000-0000-4000-8000-0000000005c1'), ('00000000-0000-4000-8000-0000000005e1');
insert into public.profiles (id) values ('00000000-0000-4000-8000-0000000005e1');
insert into public.admin_users (user_id, role) values ('00000000-0000-4000-8000-0000000005e1', 'OWNER');

-- A published policy (approved payment defaults for tests: 30% advance, full payment within 7 days).
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000005e1', true);
do $$
declare v uuid;
begin
  v := public.admin_create_policy_draft('GLOBAL', null, null, 'Own-date test policy', 'Used only by customer_date_booking.test.sql');
  perform public.admin_update_policy_draft(v, '{"cancellationTiers":[{"minDaysBeforeDeparture":0,"maxDaysBeforeDeparture":null,"outcome":"MANUAL_REVIEW"}]}');
  perform public.admin_publish_policy_version(v, null, 'Approved for the own-date booking test run only');
end $$;

-- The admin sets an online price: ₹5,000 per adult, ₹2,000 per child, 3 days' notice, up to 4 travellers.
set local role authenticated;
insert into public.tour_booking_settings (slug, adult_price_paise, child_price_paise, min_notice_days, max_travellers)
  values ('test-own-date', 500000, 200000, 3, 4);
reset role;
select set_config('request.jwt.claim.sub', '', true);

create function pg_temp.expect_error(statement text, expected text) returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'expected % but statement succeeded', expected;
exception when others then
  if position(expected in sqlerrm) = 0 then raise exception 'expected %, got: %', expected, sqlerrm; end if;
end $$;

-- Books the test tour on a date `days` from today for `adults` adults and `children` children.
create function pg_temp.book(idem uuid, days integer, adults integer, children integer, plan text, pay_now bigint)
returns uuid language sql as $$
  select (public.create_customer_date_booking('00000000-0000-4000-8000-0000000005c1',
    '{"slug":"test-own-date","title":"Test Own Date","destination":"Test","summary":"Own date booking test tour"}'::jsonb,
    (now() at time zone 'Asia/Kolkata')::date + days, idem, repeat('c', 64),
    '{"fullName":"Asha Patil","email":"asha@example.com","mobileNumber":"+91 9323923183"}'::jsonb,
    (select jsonb_agg(t) from (
       select jsonb_build_object('type', 'ADULT', 'fullName', 'Adult ' || g) t from generate_series(1, adults) g
       union all
       select jsonb_build_object('type', 'CHILD', 'fullName', 'Child ' || g) from generate_series(1, children) g) x),
    jsonb_build_object('paymentPlan', plan,
      'settingsUpdatedAt', (select updated_at from public.tour_booking_settings where slug = 'test-own-date'),
      'totalAmountPaise', 500000 * adults + 200000 * children,
      'initialAmountDuePaise', pay_now,
      'balanceAmountDuePaise', 500000 * adults + 200000 * children - pay_now,
      'policyVersionId', (select policy_version_id from public.resolve_policy_version(null, null, now())),
      'policyAccepted', true))).result_booking_id
$$;

-- 1. Full payment on the customer's own date ---------------------------------------
do $$
declare b uuid := pg_temp.book('50000000-0000-4000-8000-000000000001', 10, 2, 1, 'FULL', 1200000);
  bk public.bookings%rowtype; dep public.package_departures%rowtype;
begin
  select * into bk from public.bookings where id = b;
  assert bk.status = 'PENDING_PAYMENT' and bk.total_amount_paise = 1200000 and bk.initial_amount_due_paise = 1200000, 'priced from the admin settings';
  select * into dep from public.package_departures where id = bk.departure_id;
  assert dep.is_customer_date and dep.departure_status = 'OPEN', 'private departure created';
  assert (dep.departure_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date + 10, 'on the chosen date';
  assert (select total_seats || '/' || held_seats from public.departure_inventory where departure_id = dep.id) = '3/3', 'exactly the seats needed, held';
  assert (select count(*) from public.tour_packages where slug = 'test-own-date') = 1, 'tour record created once';
  assert exists (select 1 from public.booking_policy_snapshots where booking_id = b), 'terms recorded';
end $$;

-- 2. A repeated request returns the same booking and creates nothing new -----------
do $$
declare departures_before integer := (select count(*) from public.package_departures);
  b uuid := pg_temp.book('50000000-0000-4000-8000-000000000001', 10, 2, 1, 'FULL', 1200000);
begin
  assert b = (select id from public.bookings where idempotency_key = '50000000-0000-4000-8000-000000000001'), 'same booking';
  assert (select count(*) from public.package_departures) = departures_before, 'no extra departure';
end $$;

-- 3. Advance and a custom amount between the advance and the total ------------------
do $$
declare advance uuid := pg_temp.book('50000000-0000-4000-8000-000000000002', 20, 1, 0, 'ADVANCE', 150000);
  custom uuid := pg_temp.book('50000000-0000-4000-8000-000000000003', 20, 1, 0, 'ADVANCE', 300000);
begin
  assert (select initial_amount_due_paise || '/' || balance_amount_due_paise from public.bookings where id = advance) = '150000/350000', '30% advance';
  assert (select initial_amount_due_paise || '/' || balance_amount_due_paise from public.bookings where id = custom) = '300000/200000', 'custom amount now, rest later';
  assert (select (payment_rule_snapshot ->> 'minimumAdvancePaise')::bigint from public.bookings where id = custom) = 150000, 'minimum advance recorded';
end $$;

-- 4. Rules the customer cannot get around --------------------------------------------
-- Less than the advance: the quote does not match.
select pg_temp.expect_error($s$ select pg_temp.book('50000000-0000-4000-8000-000000000004', 20, 1, 0, 'ADVANCE', 100000) $s$, 'SST_QUOTE_STALE');
-- The whole amount is the FULL plan, not an advance.
select pg_temp.expect_error($s$ select pg_temp.book('50000000-0000-4000-8000-000000000005', 20, 1, 0, 'ADVANCE', 500000) $s$, 'SST_INVALID_PAYMENT_AMOUNT');
-- Too soon (3 days' notice), too far ahead, or too many travellers.
select pg_temp.expect_error($s$ select pg_temp.book('50000000-0000-4000-8000-000000000006', 2, 1, 0, 'FULL', 500000) $s$, 'SST_INVALID_TRAVEL_DATE');
select pg_temp.expect_error($s$ select pg_temp.book('50000000-0000-4000-8000-000000000007', 400, 1, 0, 'FULL', 500000) $s$, 'SST_INVALID_TRAVEL_DATE');
select pg_temp.expect_error($s$ select pg_temp.book('50000000-0000-4000-8000-000000000008', 20, 5, 0, 'FULL', 2500000) $s$, 'SST_TOO_MANY_TRAVELLERS');
-- A wrong price in the quote.
select pg_temp.expect_error($s$ select pg_temp.book('50000000-0000-4000-8000-000000000009', 20, 1, 0, 'FULL', 400000) $s$, 'SST_QUOTE_STALE');
-- A failed booking leaves no departure behind.
do $$
begin
  assert not exists (select 1 from public.bookings where idempotency_key = '50000000-0000-4000-8000-000000000009'), 'no booking';
  assert (select count(*) from public.package_departures where is_customer_date) = 3, 'only the three good bookings made departures';
end $$;

-- 5. The admin changed the price after the customer saw it ---------------------------
do $$
declare seen timestamptz := (select updated_at from public.tour_booking_settings where slug = 'test-own-date');
begin
  -- (Inside one test transaction the clock does not move, so the customer's view is made older instead.)
  update public.tour_booking_settings set adult_price_paise = 550000 where slug = 'test-own-date';
  seen := seen - interval '1 second';
  begin
    perform public.create_customer_date_booking('00000000-0000-4000-8000-0000000005c1',
      '{"slug":"test-own-date","title":"Test Own Date","summary":"Own date booking test tour"}'::jsonb,
      (now() at time zone 'Asia/Kolkata')::date + 20, '50000000-0000-4000-8000-00000000000a', repeat('c', 64),
      '{"fullName":"Asha Patil","email":"asha@example.com","mobileNumber":"+91 9323923183"}'::jsonb,
      '[{"type":"ADULT","fullName":"Adult 1"}]'::jsonb,
      jsonb_build_object('paymentPlan', 'FULL', 'settingsUpdatedAt', seen, 'totalAmountPaise', 500000,
        'initialAmountDuePaise', 500000, 'balanceAmountDuePaise', 0, 'policyAccepted', true,
        'policyVersionId', (select policy_version_id from public.resolve_policy_version(null, null, now()))));
    raise exception 'expected SST_QUOTE_STALE';
  exception when others then
    assert position('SST_QUOTE_STALE' in sqlerrm) > 0, 'old price refused: ' || sqlerrm;
  end;
  -- Switched off: no online booking at all.
  update public.tour_booking_settings set is_enabled = false where slug = 'test-own-date';
end $$;
select pg_temp.expect_error($s$ select pg_temp.book('50000000-0000-4000-8000-00000000000b', 20, 1, 0, 'FULL', 550000) $s$, 'SST_PRICING_UNAVAILABLE');

-- 6. Who may do what -----------------------------------------------------------------
set local role anon;
do $$ begin assert (select count(*) from public.tour_booking_settings) = 1, 'anyone can read prices'; end $$;
select pg_temp.expect_error($s$ insert into public.tour_booking_settings (slug, adult_price_paise) values ('x-tour', 100) $s$, 'row-level security');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000005c1', true);
select pg_temp.expect_error($s$ insert into public.tour_booking_settings (slug, adult_price_paise) values ('x-tour', 100) $s$, 'row-level security');
do $$ begin
  update public.tour_booking_settings set adult_price_paise = 100 where slug = 'test-own-date';
  assert (select adult_price_paise from public.tour_booking_settings where slug = 'test-own-date') = 550000, 'customers cannot change prices';
end $$;
select pg_temp.expect_error($s$ select public.create_customer_date_booking(null, '{}'::jsonb, current_date, gen_random_uuid(), '', '{}'::jsonb, '[]'::jsonb, '{}'::jsonb) $s$, 'permission denied');
reset role;

-- Price changes are logged for the admin area.
do $$ begin
  assert (select count(*) from public.site_content_changes where table_name = 'tour_booking_settings') >= 3, 'changes logged';
end $$;

rollback;
select 'customer_date_booking.test.sql: all assertions passed' as result;
