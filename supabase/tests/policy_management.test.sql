-- Policy management database tests (versioning, snapshots, cancellations, refunds, security).
-- Run against a disposable database that has every migration applied (see docs/testing.md).
-- Everything runs inside one transaction and is rolled back.
\set ON_ERROR_STOP 1
begin;
-- Deliberately not UTC: nothing may depend on the session time zone.
set local timezone = 'Asia/Kolkata';

-- Fixtures --------------------------------------------------------------------------
-- e1 = owner admin, e2 = staff admin, c1..c3 = customers.
insert into auth.users (id) values
  ('00000000-0000-4000-8000-0000000000e1'), ('00000000-0000-4000-8000-0000000000e2'),
  ('00000000-0000-4000-8000-0000000000c1'), ('00000000-0000-4000-8000-0000000000c2'), ('00000000-0000-4000-8000-0000000000c3');
insert into public.profiles (id) values
  ('00000000-0000-4000-8000-0000000000e1'), ('00000000-0000-4000-8000-0000000000e2');
insert into public.admin_users (user_id, role) values
  ('00000000-0000-4000-8000-0000000000e1', 'OWNER'), ('00000000-0000-4000-8000-0000000000e2', 'STAFF');

insert into public.tour_packages (id, slug, title, destination, summary, is_published) values
  ('00000000-0000-4000-8000-0000000000a1', 'policy-test-a', 'Policy Test A', 'Test', 'Policy test package A', true),
  ('00000000-0000-4000-8000-0000000000a2', 'policy-test-b', 'Policy Test B', 'Test', 'Policy test package B', true);
insert into public.package_departures (id, package_id, departure_at, total_seats, adult_price_paise, is_bookable, departure_status) values
  ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000a1', now() + interval '40 days', 20, 0, true, 'OPEN'),
  ('00000000-0000-4000-8000-0000000000d3', '00000000-0000-4000-8000-0000000000a1', now() + interval '10 days', 20, 0, true, 'OPEN'),
  ('00000000-0000-4000-8000-0000000000d4', '00000000-0000-4000-8000-0000000000a1', now() + interval '3 days', 20, 0, true, 'OPEN'),
  ('00000000-0000-4000-8000-0000000000d5', '00000000-0000-4000-8000-0000000000a2', now() + interval '40 days', 20, 0, true, 'OPEN'),
  ('00000000-0000-4000-8000-0000000000d6', '00000000-0000-4000-8000-0000000000a1', now() + interval '60 days', 20, 0, true, 'OPEN'),
  ('00000000-0000-4000-8000-0000000000d7', '00000000-0000-4000-8000-0000000000a2', now() + interval '40 days', 20, 0, true, 'OPEN');
insert into public.package_pricing_rules (package_id, adult_price_paise) values
  ('00000000-0000-4000-8000-0000000000a1', 333333), ('00000000-0000-4000-8000-0000000000a2', 100000);

-- This test controls which versions are in force: retire any published ones (allowed change).
update public.policy_versions set status = 'ARCHIVED', archived_at = now(),
  effective_until = case when effective_until is null or effective_until > now() then greatest(now(), effective_from) else effective_until end
where status = 'PUBLISHED';

create function pg_temp.as_user(id text) returns void language sql as $$ select set_config('request.jwt.claim.sub', id, true) $$;
create function pg_temp.expect_error(statement text, expected text) returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'expected % but statement succeeded', expected;
exception when others then
  if position(expected in sqlerrm) = 0 then raise exception 'expected %, got: %', expected, sqlerrm; end if;
end $$;
create function pg_temp.quote(dep uuid, plan text, total bigint, initial_due bigint, balance bigint, accepted boolean default true,
                              version_id uuid default null) returns jsonb language sql as $$
  select jsonb_build_object('paymentPlan', plan, 'pricingRuleId', r.id, 'pricingRuleUpdatedAt', r.updated_at,
    'departureUpdatedAt', d.updated_at, 'packageUpdatedAt', p.updated_at,
    'totalAmountPaise', total, 'initialAmountDuePaise', initial_due, 'balanceAmountDuePaise', balance,
    'policyVersionId', coalesce(version_id, (select policy_version_id from public.resolve_policy_version(null, dep, now()))),
    'policyAccepted', accepted)
  from public.package_departures d join public.tour_packages p on p.id = d.package_id
  join public.package_pricing_rules r on r.package_id = p.id and r.is_active and r.departure_id is null
  where d.id = dep
$$;
create function pg_temp.book(customer uuid, dep uuid, q jsonb) returns uuid language sql as $$
  select result_booking_id from public.create_customer_booking(customer, dep, gen_random_uuid(), repeat('a', 64),
    '{"fullName":"Asha Patil","email":"asha@example.com","mobileNumber":"+91 9323923183"}'::jsonb,
    '[{"type":"ADULT","fullName":"Asha Patil"}]'::jsonb, q)
$$;
-- Stand-in for Milestone 4: confirm the booking and record a captured payment of the full amount.
create function pg_temp.mark_paid(b uuid) returns void language plpgsql as $$
declare total bigint;
begin
  perform public.convert_booking_hold((select id from public.booking_holds where booking_id = b and status = 'ACTIVE'));
  select total_amount_paise into total from public.bookings where id = b;
  update public.bookings set amount_paid_paise = total, payment_status = 'PAID' where id = b;
  insert into public.payments (booking_id, provider_order_id, status, amount_paise, captured_at)
    values (b, 'order_test_' || b, 'CAPTURED', total, now());
end $$;
-- now() is fixed inside one transaction, so move a published version's start into the past
-- to simulate time passing. Test-only: bypasses the immutability guard on purpose.
create function pg_temp.backdate(v uuid, by_interval interval) returns void language plpgsql as $$
begin
  alter table public.policy_versions disable trigger policy_versions_guard;
  update public.policy_versions set effective_from = effective_from - by_interval, published_at = published_at - by_interval where id = v;
  alter table public.policy_versions enable trigger policy_versions_guard;
end $$;
create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

-- 1. Draft policies do not affect bookings ---------------------------------------------
do $$ begin
  assert exists (select 1 from public.policy_versions where status = 'DRAFT' and scope = 'GLOBAL'
                 and change_summary like '%PENDING OWNER/LEGAL APPROVAL%'), 'seeded draft is marked pending approval';
  assert not exists (select 1 from public.resolve_policy_version(null, '00000000-0000-4000-8000-0000000000d1', now())), 'a draft never applies';
end $$;
select pg_temp.expect_error($s$ select pg_temp.book('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d1',
  pg_temp.quote('00000000-0000-4000-8000-0000000000d1', 'FULL', 333333, 333333, 0)) $s$, 'SST_POLICY_UNAVAILABLE');

-- 2. Unauthorised users cannot create, edit or publish policies --------------------------
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c1');
select pg_temp.expect_error($s$ select public.admin_create_policy_draft('GLOBAL', null, null, 'Customer draft', '') $s$, 'SST_FORBIDDEN');
select pg_temp.expect_error($s$ select public.policy_validation_errors(gen_random_uuid()) $s$, 'SST_FORBIDDEN');
select pg_temp.expect_error($s$ insert into public.policy_versions (scope, version_number, title) values ('GLOBAL', 50, 'Sneaky') $s$, 'row-level security');
do $$ begin
  assert (select count(*) from public.policy_versions) = 0, 'customers cannot read policy tables directly';
end $$;
update public.payment_policy_rules set advance_payment_percent = 1;
reset role;
do $$ begin assert not exists (select 1 from public.payment_policy_rules where advance_payment_percent = 1), 'customer update changed nothing'; end $$;
set local role anon;
select pg_temp.expect_error($s$ select public.admin_create_policy_draft('GLOBAL', null, null, 'Anon draft', '') $s$, 'permission denied');
reset role;

-- Staff can draft but not publish.
select pg_temp.as_user('00000000-0000-4000-8000-0000000000e2');
insert into ids select 'G1', public.admin_create_policy_draft('GLOBAL', null, null, 'Global v1', 'First published version');
select pg_temp.expect_error($s$ select public.admin_publish_policy_version((select id from ids where name = 'G1'), null, 'Owner approved on 3 Dec') $s$, 'SST_FORBIDDEN');

-- 3. Publishing checks ---------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000000e1');
select pg_temp.expect_error($s$ select public.admin_publish_policy_version((select id from ids where name = 'G1'), null, 'Owner approved on 3 Dec') $s$, 'Add at least one cancellation window');
select public.admin_update_policy_draft((select id from ids where name = 'G1'),
  '{"cancellationTiers":[{"minDaysBeforeDeparture":30,"maxDaysBeforeDeparture":null,"outcome":"REFUND_PERCENT","refundPercent":90},
                         {"minDaysBeforeDeparture":7,"maxDaysBeforeDeparture":14,"outcome":"REFUND_PERCENT","refundPercent":50},
                         {"minDaysBeforeDeparture":0,"maxDaysBeforeDeparture":6,"outcome":"MANUAL_REVIEW"}]}');
select pg_temp.expect_error($s$ select public.admin_publish_policy_version((select id from ids where name = 'G1'), null, 'Owner approved on 3 Dec') $s$, 'no gaps or overlaps');
select public.admin_update_policy_draft((select id from ids where name = 'G1'),
  '{"cancellationTiers":[{"minDaysBeforeDeparture":30,"maxDaysBeforeDeparture":null,"outcome":"REFUND_PERCENT","refundPercent":90},
                         {"minDaysBeforeDeparture":15,"maxDaysBeforeDeparture":29,"outcome":"REFUND_PERCENT","refundPercent":75},
                         {"minDaysBeforeDeparture":7,"maxDaysBeforeDeparture":14,"outcome":"REFUND_PERCENT","refundPercent":50},
                         {"minDaysBeforeDeparture":0,"maxDaysBeforeDeparture":6,"outcome":"MANUAL_REVIEW"}]}');
select pg_temp.expect_error($s$ select public.admin_update_policy_draft((select id from ids where name = 'G1'),
  '{"cancellationTiers":[{"minDaysBeforeDeparture":0,"maxDaysBeforeDeparture":null,"outcome":"MANUAL_REVIEW","refundPercent":10}]}') $s$, 'cancellation_policy_rules_check');
select pg_temp.expect_error($s$ select public.admin_publish_policy_version((select id from ids where name = 'G1'), null, 'ok') $s$, 'SST_APPROVAL_NOTE_REQUIRED');
select pg_temp.expect_error($s$ select public.admin_publish_policy_version((select id from ids where name = 'G1'), now() - interval '1 day', 'Owner approved on 3 Dec') $s$, 'SST_POLICY_BACKDATED');
select public.admin_publish_policy_version((select id from ids where name = 'G1'), null, 'Owner approved on 3 Dec');
select pg_temp.backdate((select id from ids where name = 'G1'), interval '2 days');

do $$
declare v public.policy_versions%rowtype;
begin
  select * into v from public.policy_versions where id = (select id from ids where name = 'G1');
  assert v.status = 'PUBLISHED' and v.version_number >= 1 and v.published_by = '00000000-0000-4000-8000-0000000000e1', 'published by the owner';
  assert v.document_sha256 = encode(sha256(convert_to(v.published_document::text, 'UTF8')), 'hex'), 'document hash matches';
  assert (v.published_document #>> '{payment,advancePaymentPercent}')::int = 30, 'approved 30% advance default';
  assert (v.published_document #>> '{payment,fullPaymentRequiredWithinDays}')::int = 7, 'approved 7-day full-payment window';
  assert (v.published_document #>> '{payment,holdDurationMinutes}')::int = 10, 'approved 10-minute hold';
  assert jsonb_array_length(v.published_document #> '{cancellation,tiers}') = 4, 'four cancellation windows';
  assert (select policy_version_id from public.resolve_policy_version(null, '00000000-0000-4000-8000-0000000000d1', now())) = v.id, 'global applies';
end $$;

-- 4. Published versions are immutable ----------------------------------------------------
select pg_temp.expect_error($s$ update public.policy_versions set title = 'Changed' where id = (select id from ids where name = 'G1') $s$, 'SST_POLICY_IMMUTABLE');
select pg_temp.expect_error($s$ update public.payment_policy_rules set advance_payment_percent = 10 where policy_version_id = (select id from ids where name = 'G1') $s$, 'SST_POLICY_IMMUTABLE');
select pg_temp.expect_error($s$ delete from public.cancellation_policy_rules where policy_version_id = (select id from ids where name = 'G1') $s$, 'SST_POLICY_IMMUTABLE');
select pg_temp.expect_error($s$ delete from public.policy_versions where id = (select id from ids where name = 'G1') $s$, 'SST_POLICY_IMMUTABLE');
select pg_temp.expect_error($s$ update public.policy_versions set effective_until = now() - interval '1 hour' where id = (select id from ids where name = 'G1') $s$, 'SST_POLICY_IMMUTABLE');
select pg_temp.expect_error($s$ select public.admin_update_policy_draft((select id from ids where name = 'G1'), '{"title":"Changed"}') $s$, 'SST_POLICY_IMMUTABLE');

-- 5. Bookings use the published policy, need acceptance, and store a snapshot ------------
-- A new draft with different values does not change what bookings get.
insert into ids select 'G2', public.admin_create_policy_draft('GLOBAL', null, null, 'Global v2', 'Lower advance, stricter refunds',
  (select id from ids where name = 'G1'));
select public.admin_update_policy_draft((select id from ids where name = 'G2'),
  '{"payment":{"advancePaymentPercent":25},
    "cancellationTiers":[{"minDaysBeforeDeparture":30,"maxDaysBeforeDeparture":null,"outcome":"REFUND_PERCENT","refundPercent":50},
                         {"minDaysBeforeDeparture":0,"maxDaysBeforeDeparture":29,"outcome":"MANUAL_REVIEW"}]}');
select pg_temp.expect_error($s$ select pg_temp.book('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d1',
  pg_temp.quote('00000000-0000-4000-8000-0000000000d1', 'FULL', 333333, 333333, 0, false)) $s$, 'SST_POLICY_NOT_ACCEPTED');
select pg_temp.expect_error($s$ select pg_temp.book('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d1',
  pg_temp.quote('00000000-0000-4000-8000-0000000000d1', 'FULL', 333333, 333333, 0, true, (select id from ids where name = 'G2'))) $s$, 'SST_POLICY_CHANGED');
-- 30% advance of 333333 = 99999.9 -> 100000 (rounded up), balance 233333, due 7 days before departure.
insert into ids select 'B1', pg_temp.book('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d1',
  pg_temp.quote('00000000-0000-4000-8000-0000000000d1', 'ADVANCE', 333333, 100000, 233333));
do $$
declare b public.bookings%rowtype; s public.booking_policy_snapshots%rowtype;
begin
  select * into b from public.bookings where id = (select id from ids where name = 'B1');
  select * into s from public.booking_policy_snapshots where booking_id = b.id;
  assert b.initial_amount_due_paise = 100000 and b.balance_amount_due_paise = 233333, '30% advance calculated server-side';
  assert b.balance_due_at = (select departure_at - interval '7 days' from public.package_departures where id = b.departure_id), 'balance due 7 days before';
  assert s.policy_version_id = (select id from ids where name = 'G1') and s.accepted_by = b.customer_id and s.accepted_at is not null, 'acceptance recorded';
  assert s.policy_document_sha256 = (select document_sha256 from public.policy_versions where id = s.policy_version_id), 'snapshot references the exact document';
  assert (s.cancellation_policy #>> '{tiers,0,refundPercent}')::int = 90, 'snapshot holds the accepted windows';
  assert (select hold_expires_at from public.bookings where id = b.id) <= now() + interval '10 minutes', '10-minute hold from the policy';
end $$;
select pg_temp.expect_error($s$ update public.booking_policy_snapshots set accepted_at = now() $s$, 'SST_APPEND_ONLY');
select pg_temp.expect_error($s$ delete from public.booking_policy_snapshots $s$, 'SST_APPEND_ONLY');

-- 6. Full payment is required within 7 days of departure ---------------------------------
select pg_temp.expect_error($s$ select pg_temp.book('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000d4',
  pg_temp.quote('00000000-0000-4000-8000-0000000000d4', 'ADVANCE', 333333, 100000, 233333)) $s$, 'SST_ADVANCE_NOT_AVAILABLE');
insert into ids select 'B_MANUAL', pg_temp.book('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000d4',
  pg_temp.quote('00000000-0000-4000-8000-0000000000d4', 'FULL', 333333, 333333, 0));

-- 7. Package override, then departure override (departure > package > global) -------------
insert into ids select 'P1', public.admin_create_policy_draft('PACKAGE', '00000000-0000-4000-8000-0000000000a2', null,
  'Package B terms', 'Package B needs 40% advance', (select id from ids where name = 'G1'));
select public.admin_update_policy_draft((select id from ids where name = 'P1'), '{"payment":{"advancePaymentPercent":40}}');
select public.admin_publish_policy_version((select id from ids where name = 'P1'), null, 'Owner approved package B terms');
insert into ids select 'D1', public.admin_create_policy_draft('DEPARTURE', null, '00000000-0000-4000-8000-0000000000d5',
  'Departure d5 terms', 'Festival departure: 50% advance', (select id from ids where name = 'P1'));
select public.admin_update_policy_draft((select id from ids where name = 'D1'), '{"payment":{"advancePaymentPercent":50}}');
select public.admin_publish_policy_version((select id from ids where name = 'D1'), null, 'Owner approved festival departure terms');
do $$ begin
  assert (select policy_version_id from public.resolve_policy_version(null, '00000000-0000-4000-8000-0000000000d5', now())) = (select id from ids where name = 'D1'), 'departure override wins';
  assert (select policy_version_id from public.resolve_policy_version(null, '00000000-0000-4000-8000-0000000000d7', now())) = (select id from ids where name = 'P1'), 'package override for other departures';
  assert (select policy_version_id from public.resolve_policy_version(null, '00000000-0000-4000-8000-0000000000d1', now())) = (select id from ids where name = 'G1'), 'other packages use global';
  assert (select policy_version_id from public.resolve_policy_version('00000000-0000-4000-8000-0000000000a2', null, now())) = (select id from ids where name = 'P1'), 'package lookup without departure';
  -- The booking page looks up many dates at once and must get the same answers.
  assert (select jsonb_object_agg(departure_id, policy_version_id) from public.resolve_departure_policies(array[
      '00000000-0000-4000-8000-0000000000d5', '00000000-0000-4000-8000-0000000000d7', '00000000-0000-4000-8000-0000000000d1']::uuid[], now()))
    = jsonb_build_object('00000000-0000-4000-8000-0000000000d5', (select id from ids where name = 'D1'),
                         '00000000-0000-4000-8000-0000000000d7', (select id from ids where name = 'P1'),
                         '00000000-0000-4000-8000-0000000000d1', (select id from ids where name = 'G1')), 'batch lookup matches';
end $$;
insert into ids select 'B_PKG', pg_temp.book('00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-8000-0000000000d7',
  pg_temp.quote('00000000-0000-4000-8000-0000000000d7', 'ADVANCE', 100000, 40000, 60000));
insert into ids select 'B_DEP', pg_temp.book('00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-8000-0000000000d5',
  pg_temp.quote('00000000-0000-4000-8000-0000000000d5', 'ADVANCE', 100000, 50000, 50000));
-- Archiving the departure override sends that departure back to the package version.
select pg_temp.as_user('00000000-0000-4000-8000-0000000000e2');
select pg_temp.expect_error($s$ select public.admin_archive_policy_version((select id from ids where name = 'D1'), 'Festival cancelled') $s$, 'SST_FORBIDDEN');
select pg_temp.as_user('00000000-0000-4000-8000-0000000000e1');
select public.admin_archive_policy_version((select id from ids where name = 'D1'), 'Festival cancelled');
do $$ begin
  assert (select policy_version_id from public.resolve_policy_version(null, '00000000-0000-4000-8000-0000000000d5', now())) = (select id from ids where name = 'P1'), 'falls back to package';
  assert (select policy_version_id from public.booking_policy_snapshots where booking_id = (select id from ids where name = 'B_DEP')) = (select id from ids where name = 'D1'), 'existing booking keeps the archived version';
end $$;

-- 8. A new version supersedes the old one; existing bookings keep their snapshot ------------
select public.admin_publish_policy_version((select id from ids where name = 'G2'), null, 'Owner approved v2 on 3 Dec');
do $$
declare g1 public.policy_versions%rowtype;
begin
  select * into g1 from public.policy_versions where id = (select id from ids where name = 'G1');
  assert g1.status = 'PUBLISHED' and g1.effective_until = now(), 'old version closed exactly when the new one starts';
  assert (select policy_version_id from public.resolve_policy_version(null, '00000000-0000-4000-8000-0000000000d1', now())) = (select id from ids where name = 'G2'), 'new bookings get v2';
  assert (select policy_version_id from public.resolve_policy_version(null, '00000000-0000-4000-8000-0000000000d1', now() - interval '1 day')) = g1.id, 'history: v1 applied yesterday';
  assert (select policy_version_id from public.booking_policy_snapshots where booking_id = (select id from ids where name = 'B1')) = g1.id, 'B1 still on v1';
end $$;
-- 25% advance of 333333 = 83333.25 -> 83334.
insert into ids select 'B2', pg_temp.book('00000000-0000-4000-8000-0000000000c3', '00000000-0000-4000-8000-0000000000d1',
  pg_temp.quote('00000000-0000-4000-8000-0000000000d1', 'ADVANCE', 333333, 83334, 249999));
-- A version scheduled for later blocks publishing another one before it (no overlaps).
insert into ids select 'G3', public.admin_create_policy_draft('GLOBAL', null, null, 'Global v3', 'Scheduled', (select id from ids where name = 'G2'));
select public.admin_publish_policy_version((select id from ids where name = 'G3'), now() + interval '10 days', 'Owner approved scheduled v3');
insert into ids select 'G4', public.admin_create_policy_draft('GLOBAL', null, null, 'Global v4', 'Too early', (select id from ids where name = 'G2'));
select pg_temp.expect_error($s$ select public.admin_publish_policy_version((select id from ids where name = 'G4'), null, 'Owner approved v4') $s$, 'SST_POLICY_OVERLAP');
select pg_temp.expect_error($s$ insert into public.policy_versions (scope, version_number, title, status, effective_from, published_at, published_document, document_sha256)
  values ('GLOBAL', 99, 'Overlapping', 'PUBLISHED', now() + interval '1 day', now(), '{}', repeat('a', 64)) $s$, 'policy_versions_no_overlap');
do $$ begin
  assert (select policy_version_id from public.resolve_policy_version(null, '00000000-0000-4000-8000-0000000000d1', now() + interval '11 days')) = (select id from ids where name = 'G3'), 'scheduled version applies from its date';
  assert (select count(*) from public.policy_versions where status = 'PUBLISHED' and scope = 'GLOBAL' and effective_until is null) = 1, 'one open-ended global version';
end $$;

-- 9. Cancellation windows (India calendar days, policy snapshot only) ------------------------
do $$
declare
  tiers jsonb := (select cancellation_policy from public.booking_policy_snapshots where booking_id = (select id from ids where name = 'B1'));
  dep timestamptz := '2027-01-31 06:00:00+05:30';
  r jsonb;
begin
  r := public.calculate_cancellation(tiers, dep, '2026-12-31 23:59:00+05:30', 333333);
  assert (r->>'daysBeforeDeparture')::int = 31 and (r->>'refundPercent')::int = 90, '31 days -> 90%';
  assert (r->>'proposedRefundPaise')::bigint = 300000, '90% of 333333 = 299999.7 -> 300000 (rounded up)';
  -- 00:10 IST on 1 Jan is still 31 Dec in UTC: India days must be used (30, not 31).
  r := public.calculate_cancellation(tiers, dep, '2027-01-01 00:10:00+05:30', 100000);
  assert (r->>'daysBeforeDeparture')::int = 30 and (r->>'refundPercent')::int = 90, '30 days -> 90% (IST boundary)';
  r := public.calculate_cancellation(tiers, dep, '2027-01-02 09:00:00+05:30', 100000);
  assert (r->>'daysBeforeDeparture')::int = 29 and (r->>'refundPercent')::int = 75, '29 days -> 75%';
  assert (public.calculate_cancellation(tiers, dep, '2027-01-16 09:00:00+05:30', 100000)->>'refundPercent')::int = 75, '15 days -> 75%';
  assert (public.calculate_cancellation(tiers, dep, '2027-01-17 09:00:00+05:30', 100000)->>'refundPercent')::int = 50, '14 days -> 50%';
  assert (public.calculate_cancellation(tiers, dep, '2027-01-24 09:00:00+05:30', 100000)->>'refundPercent')::int = 50, '7 days -> 50%';
  r := public.calculate_cancellation(tiers, dep, '2027-01-25 09:00:00+05:30', 100000);
  assert r->>'outcome' = 'MANUAL_REVIEW' and r->'proposedRefundPaise' = 'null'::jsonb and r->'refundPercent' = 'null'::jsonb, '6 days -> manual review, no amount';
  r := public.calculate_cancellation(tiers, dep, '2027-01-31 05:00:00+05:30', 100000);
  assert r->>'outcome' = 'MANUAL_REVIEW' and (r->>'daysBeforeDeparture')::int = 0, 'same day -> manual review';
  r := public.calculate_cancellation(tiers, dep, '2027-01-31 07:00:00+05:30', 100000);
  assert r->>'reason' = 'AFTER_DEPARTURE' and r->'proposedRefundPaise' = 'null'::jsonb, 'after departure -> manual review';
  r := public.calculate_cancellation(null, dep, '2026-12-01 09:00:00+05:30', 100000);
  assert r->>'reason' = 'NO_POLICY_SNAPSHOT' and r->'proposedRefundPaise' = 'null'::jsonb, 'old booking without snapshot -> manual review, no deduction';
  assert (public.calculate_cancellation(tiers, dep, '2026-12-01 09:00:00+05:30', 0)->>'proposedRefundPaise')::bigint = 0, 'nothing paid -> nothing to refund';
end $$;

-- 10. Customer cancellation: request, IDOR, decision, duplicate approval ---------------------
select pg_temp.mark_paid((select id from ids where name = 'B1'));
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c2');
select pg_temp.expect_error($s$ select public.request_booking_cancellation((select booking_code from public.bookings where id = (select id from ids where name = 'B1')), 'Not mine') $s$, 'SST_BOOKING_NOT_FOUND');
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c1');
select pg_temp.expect_error($s$ insert into public.cancellation_requests (booking_id, request_reason, status, approved_refund_amount_paise)
  values ((select id from ids where name = 'B1'), 'Direct insert', 'APPROVED', 999999) $s$, 'row-level security');
insert into ids select 'R1', public.request_booking_cancellation(
  (select booking_code from public.bookings where id = (select id from ids where name = 'B1')), 'Family emergency');
update public.cancellation_requests set approved_refund_amount_paise = 999999, status = 'APPROVED';
reset role;
do $$
declare r public.cancellation_requests%rowtype;
begin
  select * into r from public.cancellation_requests where id = (select id from ids where name = 'R1');
  assert r.status = 'REQUESTED' and r.approved_refund_amount_paise is null, 'customer cannot approve their own request';
  assert r.initiated_by = 'CUSTOMER' and r.policy_version_id = (select id from ids where name = 'G1'), 'uses the booking''s own policy (v1), not the latest (v2)';
  assert (r.calculation->>'refundPercent')::int = 90 and r.proposed_refund_amount_paise = 300000 and not r.requires_manual_review, '~40 days -> 90% of 333333';
  assert r.calculation->>'explanation' like '%90%% refund%' or r.calculation->>'explanation' like '%90% refund%', 'explanation recorded';
  assert (select status from public.bookings where id = r.booking_id) = 'CANCELLATION_REQUESTED', 'booking marked';
end $$;
select pg_temp.expect_error($s$ update public.cancellation_requests set calculation = '{}' where id = (select id from ids where name = 'R1') $s$, 'SST_CANCELLATION_IMMUTABLE');
select pg_temp.as_user('00000000-0000-4000-8000-0000000000e2');
select pg_temp.expect_error($s$ select public.admin_decide_cancellation((select id from ids where name = 'R1'), true, 300000, 'Approved per policy') $s$, 'SST_FORBIDDEN');
select pg_temp.as_user('00000000-0000-4000-8000-0000000000e1');
select pg_temp.expect_error($s$ select public.admin_decide_cancellation((select id from ids where name = 'R1'), true, 333334, 'Too much') $s$, 'SST_INVALID_REFUND_AMOUNT');
select public.admin_decide_cancellation((select id from ids where name = 'R1'), true, 300000, 'Approved per policy v1');
select pg_temp.expect_error($s$ select public.admin_decide_cancellation((select id from ids where name = 'R1'), true, 300000, 'Approved twice') $s$, 'SST_ALREADY_DECIDED');
do $$ begin
  assert (select status from public.bookings where id = (select id from ids where name = 'B1')) = 'REFUND_PENDING', 'booking awaits refund';
  assert (select confirmed_seats from public.departure_inventory where departure_id = '00000000-0000-4000-8000-0000000000d1') = 0, 'seat released';
  assert (select approved_refund_amount_paise from public.cancellation_requests where id = (select id from ids where name = 'R1')) = 300000, 'decision stored';
end $$;
select pg_temp.expect_error($s$ update public.cancellation_requests set approved_refund_amount_paise = 1 where id = (select id from ids where name = 'R1') $s$, 'SST_CANCELLATION_IMMUTABLE');

-- 11. Refund processing is separate and cannot be duplicated --------------------------------
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c1');
select pg_temp.expect_error($s$ select public.admin_create_refund((select id from ids where name = 'R1'),
  (select id from public.payments where booking_id = (select id from ids where name = 'B1')), 300000) $s$, 'SST_FORBIDDEN');
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000e2');
select pg_temp.expect_error($s$ select public.admin_create_refund((select id from ids where name = 'R1'),
  (select id from public.payments where booking_id = (select id from ids where name = 'B1')), 300001) $s$, 'SST_REFUND_EXCEEDS_APPROVED');
insert into ids select 'F1', public.admin_create_refund((select id from ids where name = 'R1'),
  (select id from public.payments where booking_id = (select id from ids where name = 'B1')), 300000);
select pg_temp.expect_error($s$ select public.admin_create_refund((select id from ids where name = 'R1'),
  (select id from public.payments where booking_id = (select id from ids where name = 'B1')), 300000) $s$, 'SST_REFUND_EXCEEDS_APPROVED');
select pg_temp.expect_error($s$ select public.admin_update_refund_status((select id from ids where name = 'F1'), 'REFUNDED', '', null) $s$, 'SST_PROVIDER_REFERENCE_REQUIRED');
select public.admin_update_refund_status((select id from ids where name = 'F1'), 'REFUNDED', 'rfnd_test_001', null);
select pg_temp.expect_error($s$ select public.admin_update_refund_status((select id from ids where name = 'F1'), 'FAILED', null, 'oops') $s$, 'SST_REFUND_ALREADY_FINAL');
select pg_temp.expect_error($s$ delete from public.refunds where id = (select id from ids where name = 'F1') $s$, 'SST_APPEND_ONLY');
do $$ begin
  assert (select count(*) from public.refunds where cancellation_request_id = (select id from ids where name = 'R1')) = 1, 'exactly one refund';
  assert (select status from public.cancellation_requests where id = (select id from ids where name = 'R1')) = 'COMPLETED', 'request completed';
  assert (select status from public.bookings where id = (select id from ids where name = 'B1')) = 'REFUNDED', 'booking refunded';
  assert (select approved_by from public.refunds where id = (select id from ids where name = 'F1')) = '00000000-0000-4000-8000-0000000000e1', 'refund carries the approver';
end $$;

-- 12. Manual-review cases never get an invented amount ----------------------------------------
select pg_temp.mark_paid((select id from ids where name = 'B_MANUAL'));
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c2');
insert into ids select 'R2', public.request_booking_cancellation(
  (select booking_code from public.bookings where id = (select id from ids where name = 'B_MANUAL')), 'Cannot travel');
reset role;
do $$
declare r public.cancellation_requests%rowtype;
begin
  select * into r from public.cancellation_requests where id = (select id from ids where name = 'R2');
  assert r.requires_manual_review and r.proposed_refund_amount_paise is null and r.calculation->>'outcome' = 'MANUAL_REVIEW', '3 days -> manual review';
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000e1');
select pg_temp.expect_error($s$ select public.admin_decide_cancellation((select id from ids where name = 'R2'), true, null, 'No amount given') $s$, 'SST_INVALID_REFUND_AMOUNT');
select public.admin_decide_cancellation((select id from ids where name = 'R2'), true, 0, 'Reviewed: supplier costs already paid, no refund');
do $$ begin
  assert (select status from public.cancellation_requests where id = (select id from ids where name = 'R2')) = 'COMPLETED', 'zero refund closes the request';
  assert (select status from public.bookings where id = (select id from ids where name = 'B_MANUAL')) = 'CANCELLED', 'booking cancelled';
end $$;

-- 13. Company-initiated cancellations follow their own workflow -------------------------------
select pg_temp.mark_paid((select id from ids where name = 'B2'));
select pg_temp.mark_paid((select id from ids where name = 'B_PKG'));
select pg_temp.as_user('00000000-0000-4000-8000-0000000000e2');
select pg_temp.expect_error($s$ select public.admin_start_company_cancellation((select id from ids where name = 'B2'), 'Bus unavailable') $s$, 'SST_FORBIDDEN');
select pg_temp.as_user('00000000-0000-4000-8000-0000000000e1');
select pg_temp.expect_error($s$ select public.admin_start_company_cancellation((select id from ids where name = 'B2'), 'Bus unavailable',
  '00000000-0000-4000-8000-0000000000d1') $s$, 'SST_ALTERNATIVE_NOT_AVAILABLE');
insert into ids select 'R3', public.admin_start_company_cancellation((select id from ids where name = 'B2'), 'Bus unavailable',
  '00000000-0000-4000-8000-0000000000d6');
do $$
declare r public.cancellation_requests%rowtype;
begin
  select * into r from public.cancellation_requests where id = (select id from ids where name = 'R3');
  assert r.initiated_by = 'COMPANY' and r.status = 'AWAITING_CUSTOMER_DECISION', 'waits for the customer';
  assert r.proposed_refund_amount_paise = 333333 and (r.calculation->>'refundPercent')::int = 100, 'full refund offered: no customer deductions (v2 would have given 50%)';
end $$;
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c1');
select pg_temp.expect_error($s$ select public.record_company_cancellation_decision((select id from ids where name = 'R3'), 'FULL_REFUND') $s$, 'SST_CANCELLATION_NOT_FOUND');
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c3');
select public.record_company_cancellation_decision((select id from ids where name = 'R3'), 'FULL_REFUND', 'Prefer my money back');
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000e1');
select pg_temp.expect_error($s$ select public.admin_decide_cancellation((select id from ids where name = 'R3'), true, 100000, 'Partial') $s$, 'SST_COMPANY_CANCELLATION_REQUIRES_FULL_REFUND');
select public.admin_decide_cancellation((select id from ids where name = 'R3'), true, 333333, 'Company cancellation: full refund');
do $$ begin
  assert (select customer_decision from public.cancellation_requests where id = (select id from ids where name = 'R3')) = 'FULL_REFUND', 'decision recorded';
  assert (select status from public.bookings where id = (select id from ids where name = 'B2')) = 'REFUND_PENDING', 'awaiting refund';
end $$;
-- Accepting the alternative refunds nothing and keeps the booking active for staff to move.
insert into ids select 'R4', public.admin_start_company_cancellation((select id from ids where name = 'B_PKG'), 'Route closed',
  '00000000-0000-4000-8000-0000000000d5');
select public.record_company_cancellation_decision((select id from ids where name = 'R4'), 'ACCEPT_ALTERNATIVE', 'Customer agreed by phone');
do $$ begin
  assert (select status from public.cancellation_requests where id = (select id from ids where name = 'R4')) = 'COMPLETED', 'alternative accepted';
  assert (select approved_refund_amount_paise from public.cancellation_requests where id = (select id from ids where name = 'R4')) = 0, 'no refund';
  assert (select status from public.bookings where id = (select id from ids where name = 'B_PKG')) = 'CONFIRMED', 'booking stays confirmed';
  assert (select customer_decision_recorded_by from public.cancellation_requests where id = (select id from ids where name = 'R4')) = '00000000-0000-4000-8000-0000000000e1', 'admin who recorded it is kept';
end $$;

-- 14. Audit history is preserved --------------------------------------------------------------
do $$ begin
  assert (select array_agg(distinct action order by action) from public.policy_change_logs
          where policy_version_id in (select id from ids)) @> array['ARCHIVED', 'DRAFT_CREATED', 'DRAFT_UPDATED', 'PUBLISHED', 'SUPERSEDED'], 'every policy action logged';
  assert exists (select 1 from public.policy_change_logs where policy_version_id = (select id from ids where name = 'G2')
                 and action = 'PUBLISHED' and actor_id = '00000000-0000-4000-8000-0000000000e1'), 'publisher logged';
  assert (select count(*) from public.admin_activity_logs where action in ('CANCELLATION_APPROVED', 'REFUND_CREATED', 'REFUND_REFUNDED',
          'COMPANY_CANCELLATION_STARTED', 'CUSTOMER_DECISION_RECORDED')) >= 5, 'cancellation and refund actions logged';
end $$;
select pg_temp.expect_error($s$ update public.policy_change_logs set details = '{}' $s$, 'SST_APPEND_ONLY');
select pg_temp.expect_error($s$ delete from public.policy_change_logs $s$, 'SST_APPEND_ONLY');
select pg_temp.expect_error($s$ delete from public.admin_activity_logs $s$, 'SST_APPEND_ONLY');

-- 15. Read access ----------------------------------------------------------------------------
set local role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000c1');
do $$ begin
  assert (select count(*) from public.booking_policy_snapshots) = 1, 'customer sees only their own booking terms';
  assert (select count(*) from public.policy_change_logs) = 0, 'customers cannot read the audit log';
  assert (select count(*) from public.departure_inventory) = 0, 'customers cannot read seat counts';
end $$;
select pg_temp.as_user('00000000-0000-4000-8000-0000000000e2');
do $$ begin
  assert (select count(*) from public.policy_versions) >= 6, 'admins can read every version';
  assert (select count(*) from public.departure_inventory) > 0, 'admins can read seat counts (dashboard)';
end $$;
set local role anon;
do $$ begin
  assert (select scope from public.resolve_policy_version(null, '00000000-0000-4000-8000-0000000000d1', now())) = 'GLOBAL', 'visitors can read the published policy';
end $$;
do $$ begin
  perform public.resolve_departure_policies(array['00000000-0000-4000-8000-0000000000d1']::uuid[], now());
  raise exception 'visitors must not call the server-only batch lookup';
exception when insufficient_privilege then null;
end $$;
reset role;

rollback;
\echo 'policy_management.test.sql: all assertions passed'
