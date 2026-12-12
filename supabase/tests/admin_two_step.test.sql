-- Two-step admin login tests: is_admin() and is_owner_admin() need the second step ("aal2").
-- Run against a database with every migration applied (see docs/testing.md).
-- Everything runs inside one transaction and is rolled back, so it leaves no data behind.
-- Written to work as-is in the Supabase SQL Editor and in psql.
begin;

insert into auth.users (id) values ('00000000-0000-4000-8000-0000000007a1'), ('00000000-0000-4000-8000-0000000007c1');
insert into public.profiles (id) values ('00000000-0000-4000-8000-0000000007a1'), ('00000000-0000-4000-8000-0000000007c1');
insert into public.admin_users (user_id, role) values ('00000000-0000-4000-8000-0000000007a1', 'OWNER');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000007a1', true);

do $$
begin
  -- 1. Password only (aal1): not an admin yet, but can see their own admin row.
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000007a1","aal":"aal1"}', true);
  if public.is_admin() then raise exception 'aal1 must not count as admin'; end if;
  if public.is_owner_admin() then raise exception 'aal1 must not count as owner'; end if;
  if (select count(*) from public.admin_users) <> 1 then raise exception 'own admin row should be visible'; end if;

  -- 2. After the code (aal2): admin and owner.
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000007a1","aal":"aal2"}', true);
  if not public.is_admin() then raise exception 'aal2 admin should be admin'; end if;
  if not public.is_owner_admin() then raise exception 'aal2 owner should be owner'; end if;

  -- 3. A customer never sees admin rows, whatever their token says.
  perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000007c1', true);
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000007c1","aal":"aal2"}', true);
  if public.is_admin() then raise exception 'customer must not be admin'; end if;
  if (select count(*) from public.admin_users) <> 0 then raise exception 'customer must not see admin rows'; end if;
end $$;

-- 4. An aal1 admin cannot change website text.
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000007a1', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000007a1","aal":"aal1"}', true);
do $$
begin
  insert into public.site_text (key, language, value) values ('home.title', 'en', 'Hacked');
  raise exception 'aal1 admin should not write site text';
exception when insufficient_privilege then null;
  when others then if sqlerrm = 'aal1 admin should not write site text' then raise; end if;
end $$;

rollback;
select 'admin_two_step.test.sql: all assertions passed' as result;
