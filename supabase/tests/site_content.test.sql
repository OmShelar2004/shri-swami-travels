-- Website content editor tests: site_tours, site_text and the change log.
-- Run against a database with every migration applied (see docs/testing.md).
-- Everything runs inside one transaction and is rolled back, so it leaves no data behind.
-- Written to work as-is in the Supabase SQL Editor and in psql.
begin;

-- Fixtures: one active admin and one ordinary customer.
insert into auth.users (id) values ('00000000-0000-4000-8000-0000000005a1'), ('00000000-0000-4000-8000-0000000005c1');
insert into public.profiles (id) values ('00000000-0000-4000-8000-0000000005a1'), ('00000000-0000-4000-8000-0000000005c1');
insert into public.admin_users (user_id, role) values ('00000000-0000-4000-8000-0000000005a1', 'STAFF');

create function pg_temp.expect_error(statement text, expected text) returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'expected % but statement succeeded', expected;
exception when others then
  if sqlerrm like 'expected % but statement succeeded' then raise; end if;
  if position(expected in sqlerrm) = 0 then raise exception 'expected %, got: %', expected, sqlerrm; end if;
end $$;

create function pg_temp.tour_json(name text) returns jsonb language sql as $$
  select jsonb_build_object('en', jsonb_build_object('name', name, 'tag', 'Test', 'summary', 'Summary', 'duration', '1 day',
    'imageAlt', 'Photo', 'slideName', '', 'highlights', '[]'::jsonb, 'inclusions', '[]'::jsonb, 'itinerary', '[]'::jsonb))
$$;

-- 1. Admins can add, change and remove tours and text; every change is logged with who made it.
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000005a1', true);
insert into public.site_tours (slug, category, image_url, content) values ('test-tour', 'Hill Stations', '/images/test.jpg', pg_temp.tour_json('Test Tour'));
update public.site_tours set is_hidden = true where slug = 'test-tour';
insert into public.site_text (key, language, value) values ('home.hero.title', 'en', 'New title');
delete from public.site_text where key = 'home.hero.title';
do $$
begin
  assert (select count(*) from public.site_tours where slug = 'test-tour' and is_hidden) = 1, 'admin saved the tour';
  assert (select count(*) from public.site_content_changes where record_key = 'test-tour') = 2, 'tour changes logged';
  assert (select count(*) from public.site_content_changes where record_key = 'home.hero.title:en') = 2, 'text changes logged';
  assert (select bool_and(changed_by = '00000000-0000-4000-8000-0000000005a1') from public.site_content_changes), 'logged with the admin';
end $$;
select pg_temp.expect_error($s$ insert into public.site_content_changes (table_name, record_key, action) values ('x', 'y', 'INSERT') $s$, 'permission denied');

-- 2. Anyone may read, but customers and visitors cannot change anything.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000005c1', true);
select pg_temp.expect_error($s$ insert into public.site_tours (slug, category, image_url, content) values ('evil', 'Beaches', '/images/x.jpg', pg_temp.tour_json('Evil')) $s$, 'row-level security');
select pg_temp.expect_error($s$ insert into public.site_text (key, language, value) values ('home.hero.title', 'en', 'Hacked') $s$, 'row-level security');
update public.site_tours set is_hidden = false where slug = 'test-tour';
delete from public.site_tours where slug = 'test-tour';
do $$
begin
  assert (select count(*) from public.site_tours where slug = 'test-tour' and is_hidden) = 1, 'customer could not change or delete the tour';
  assert (select count(*) from public.site_content_changes) = 0, 'customers cannot read the change log';
end $$;
reset role;
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
do $$
begin
  assert (select count(*) from public.site_tours where slug = 'test-tour') = 1, 'visitors can read tours';
end $$;
select pg_temp.expect_error($s$ insert into public.site_text (key, language, value) values ('home.hero.title', 'en', 'Hacked') $s$, 'row-level security');
reset role;

-- 3. Inactive admins lose access.
update public.admin_users set is_active = false, revoked_at = now() where user_id = '00000000-0000-4000-8000-0000000005a1';
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000005a1', true);
select pg_temp.expect_error($s$ insert into public.site_text (key, language, value) values ('home.hero.title', 'en', 'Late') $s$, 'row-level security');
reset role;

-- 4. Bad values are refused by the table itself.
select pg_temp.expect_error($s$ insert into public.site_tours (slug, category, image_url, content) values ('Bad Slug', 'Beaches', '/images/x.jpg', pg_temp.tour_json('X')) $s$, 'check constraint');
select pg_temp.expect_error($s$ insert into public.site_tours (slug, category, image_url, content) values ('ok-slug', 'Moon', '/images/x.jpg', pg_temp.tour_json('X')) $s$, 'check constraint');
select pg_temp.expect_error($s$ insert into public.site_tours (slug, category, image_url, content) values ('ok-slug', 'Beaches', '/images/x.jpg', '{"hi": {}}') $s$, 'check constraint');
select pg_temp.expect_error($s$ insert into public.site_text (key, language, value) values ('home.title', 'fr', 'Bonjour') $s$, 'check constraint');
select pg_temp.expect_error($s$ insert into public.site_text (key, language, value) values ('home.title', 'en', '') $s$, 'check constraint');

rollback;
select 'site_content.test.sql: all assertions passed' as result;
