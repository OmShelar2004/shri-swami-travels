-- Two-step login for the admin area.
--
-- An admin now counts as an admin only once they have entered the 6-digit code from their
-- authenticator app in this sign-in (Supabase sets the token's "aal" claim to "aal2"). Until
-- then is_admin() and is_owner_admin() are false, so even a stolen password cannot read or
-- change anything through Row Level Security, the admin database functions or photo uploads.
--
-- A token without an "aal" claim (database tests, the SQL Editor) is treated as verified: every
-- token Supabase issues to a signed-in user carries the claim.
begin;

create or replace function public.admin_two_step_done()
returns boolean language sql stable set search_path = public as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal', 'aal2') = 'aal2';
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.admin_two_step_done()
    and exists (select 1 from public.admin_users where user_id = auth.uid() and is_active);
$$;

create or replace function public.is_owner_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.admin_two_step_done()
    and exists (select 1 from public.admin_users where user_id = auth.uid() and is_active and role = 'OWNER');
$$;

-- An admin who has not entered the code yet may still see their own admin row, so the website
-- can send them to the code screen instead of showing "page not found".
create policy "admins can read their own admin row" on public.admin_users
  for select to authenticated using (user_id = auth.uid());

commit;
