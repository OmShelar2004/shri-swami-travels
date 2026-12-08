-- Website content editor (admin CMS).
--
-- The website's built-in tours and page text stay in the code as defaults. These tables hold
-- only what an admin has changed or added, so the site keeps working (with its built-in
-- content) if the database cannot be reached.
--
-- * site_tours: one row per edited or new tour. A row whose slug matches a built-in tour
--   replaces it; any other slug adds a new tour. is_hidden removes a tour from the website.
-- * site_text: replacement wording for one piece of page text in one language.
-- * site_content_changes: who changed what and when (written by triggers, never edited).
-- * Storage bucket site-media: tour photos and posters, publicly readable; only admins upload.
--
-- Visitors may read; only active admins (public.is_admin()) may write, enforced by Row
-- Level Security. The server checks the admin session and validates every field first.

create table public.site_tours (
  slug text primary key check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and char_length(slug) between 2 and 80),
  category text not null check (category in ('Hill Stations', 'Beaches', 'Pilgrimage', 'South India', 'Daily Tours', 'International')),
  image_url text not null check (char_length(image_url) between 1 and 1000),
  poster_url text check (poster_url is null or char_length(poster_url) between 1 and 1000),
  list_on_tours_page boolean not null default true,
  destination_order smallint check (destination_order is null or destination_order between 1 and 99),
  sort_order integer not null default 0,
  is_hidden boolean not null default false,
  -- {"en": {...}, "hi": {...}, "mr": {...}}: English is required, Hindi and Marathi optional.
  content jsonb not null check (jsonb_typeof(content) = 'object' and coalesce(jsonb_typeof(content -> 'en'), '') = 'object'),
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.site_text (
  key text not null check (key ~ '^[a-zA-Z][a-zA-Z0-9]*(\.[a-zA-Z0-9]+)+$' and char_length(key) <= 200),
  language text not null check (language in ('en', 'hi', 'mr')),
  value text not null check (char_length(value) between 1 and 4000),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (key, language)
);

create table public.site_content_changes (
  id bigint generated always as identity primary key,
  table_name text not null,
  record_key text not null,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  changed_by uuid,
  changed_at timestamptz not null default timezone('utc', now()),
  before_value jsonb,
  after_value jsonb
);
create index site_content_changes_changed_at on public.site_content_changes (changed_at desc);

create trigger site_tours_updated_at before update on public.site_tours for each row execute function public.set_updated_at();
create trigger site_text_updated_at before update on public.site_text for each row execute function public.set_updated_at();

create or replace function public.log_site_content_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  key text;
begin
  if tg_table_name = 'site_tours' then
    key := coalesce(new.slug, old.slug);
  else
    key := coalesce(new.key, old.key) || ':' || coalesce(new.language, old.language);
  end if;
  insert into public.site_content_changes (table_name, record_key, action, changed_by, before_value, after_value)
  values (
    tg_table_name, key, tg_op, auth.uid(),
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;

create trigger site_tours_log after insert or update or delete on public.site_tours for each row execute function public.log_site_content_change();
create trigger site_text_log after insert or update or delete on public.site_text for each row execute function public.log_site_content_change();

alter table public.site_tours enable row level security;
alter table public.site_text enable row level security;
alter table public.site_content_changes enable row level security;

create policy "site tours are public" on public.site_tours for select using (true);
create policy "admins add site tours" on public.site_tours for insert to authenticated with check (public.is_admin());
create policy "admins edit site tours" on public.site_tours for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins remove site tours" on public.site_tours for delete to authenticated using (public.is_admin());

create policy "site text is public" on public.site_text for select using (true);
create policy "admins add site text" on public.site_text for insert to authenticated with check (public.is_admin());
create policy "admins edit site text" on public.site_text for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins remove site text" on public.site_text for delete to authenticated using (public.is_admin());

create policy "admins read content history" on public.site_content_changes for select to authenticated using (public.is_admin());
revoke insert, update, delete on public.site_content_changes from anon, authenticated;

-- Photo storage. Skipped on plain PostgreSQL (local tests), where Supabase Storage does not exist.
do $storage$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('site-media', 'site-media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

    execute $p$create policy "admins upload site media" on storage.objects for insert to authenticated
      with check (bucket_id = 'site-media' and public.is_admin())$p$;
    execute $p$create policy "admins replace site media" on storage.objects for update to authenticated
      using (bucket_id = 'site-media' and public.is_admin()) with check (bucket_id = 'site-media' and public.is_admin())$p$;
    execute $p$create policy "admins delete site media" on storage.objects for delete to authenticated
      using (bucket_id = 'site-media' and public.is_admin())$p$;
  end if;
end;
$storage$;
