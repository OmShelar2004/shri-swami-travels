-- Admins add group departure dates, and stop or restart bookings for them, from /admin/departures.
-- Apply after 20261213020000_admin_two_step.sql.
--
-- * admin_add_group_departure(): one group date for a tour shown on the website, with its seats and
--   its own price. The seat count row is created by the existing package_departures trigger.
-- * admin_set_departure_open(): stops or restarts new bookings. Existing bookings are not touched.
-- Both check is_admin() (active admin, two-step login done) and are logged in admin_activity_logs.
begin;

-- p_package: {slug, title, destination, summary} from the website's content (trusted server code).
create or replace function public.admin_add_group_departure(
  p_package jsonb,
  p_departure_at timestamptz,
  p_return_at timestamptz,
  p_booking_cutoff_at timestamptz,
  p_total_seats integer,
  p_adult_price_paise bigint,
  p_child_price_paise bigint,
  p_pickup_information text
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  pkg public.tour_packages%rowtype;
  new_id uuid;
  pickup text := nullif(btrim(p_pickup_information), '');
begin
  if not public.is_admin() then raise exception 'SST_FORBIDDEN'; end if;
  if jsonb_typeof(p_package) is distinct from 'object'
     or coalesce(p_package ->> 'slug', '') !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
     or p_total_seats is null or p_total_seats not between 1 and 500
     or p_adult_price_paise is null or p_adult_price_paise not between 100 and 100000000
     or (p_child_price_paise is not null and p_child_price_paise not between 0 and 100000000)
     or char_length(coalesce(pickup, '')) > 500 then
    raise exception 'SST_INVALID_REQUEST';
  end if;
  if p_departure_at is null or p_departure_at <= now() or p_departure_at > now() + interval '2 years'
     or (p_return_at is not null and p_return_at <= p_departure_at)
     or (p_booking_cutoff_at is not null and (p_booking_cutoff_at <= now() or p_booking_cutoff_at > p_departure_at)) then
    raise exception 'SST_INVALID_DEPARTURE_DATES';
  end if;

  -- The booking system's own record of the tour; created the first time it is needed.
  insert into public.tour_packages (slug, title, destination, summary, is_published)
  values (p_package ->> 'slug', p_package ->> 'title',
    left(coalesce(nullif(p_package ->> 'destination', ''), p_package ->> 'title'), 160),
    left(p_package ->> 'summary', 500), true)
  on conflict (slug) do nothing;
  -- Locking the tour makes a double click wait here, so the second one finds the first date.
  select * into pkg from public.tour_packages where slug = p_package ->> 'slug' for update;
  if not pkg.is_published or pkg.archived_at is not null then raise exception 'SST_TOUR_NOT_AVAILABLE'; end if;
  if exists (select 1 from public.package_departures d where d.package_id = pkg.id and d.departure_at = p_departure_at
      and not d.is_customer_date and d.departure_status <> 'CANCELLED') then
    raise exception 'SST_DEPARTURE_EXISTS';
  end if;

  insert into public.package_departures (package_id, departure_at, return_at, booking_cutoff_at, total_seats,
    adult_price_paise, child_price_paise, pickup_information, is_bookable, departure_status, is_customer_date)
  values (pkg.id, p_departure_at, p_return_at, p_booking_cutoff_at, p_total_seats,
    p_adult_price_paise, p_child_price_paise, pickup, true, 'OPEN', false)
  returning id into new_id;
  -- Bookings are priced from this row, never from the departure row itself.
  insert into public.package_pricing_rules (package_id, departure_id, adult_price_paise, child_price_paise)
  values (pkg.id, new_id, p_adult_price_paise, p_child_price_paise);

  insert into public.admin_activity_logs (actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'DEPARTURE_ADDED', 'package_departure', new_id, jsonb_build_object(
    'slug', pkg.slug, 'departureAt', p_departure_at, 'totalSeats', p_total_seats,
    'adultPricePaise', p_adult_price_paise, 'childPricePaise', p_child_price_paise));
  return new_id;
end;
$$;

create or replace function public.admin_set_departure_open(p_departure_id uuid, p_open boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  dep public.package_departures%rowtype;
begin
  if not public.is_admin() then raise exception 'SST_FORBIDDEN'; end if;
  if p_open is null then raise exception 'SST_INVALID_REQUEST'; end if;
  select * into dep from public.package_departures where id = p_departure_id for update;
  -- A customer's own date belongs to that one booking; a cancelled date stays cancelled.
  if not found or dep.is_customer_date or dep.departure_status = 'CANCELLED' then
    raise exception 'SST_DEPARTURE_NOT_FOUND';
  end if;
  if p_open and dep.departure_at <= now() then raise exception 'SST_INVALID_DEPARTURE_DATES'; end if;
  if (dep.departure_status = 'OPEN' and dep.is_bookable) = p_open then return; end if;

  update public.package_departures
    set departure_status = case when p_open then 'OPEN' else 'CLOSED' end, is_bookable = p_open
    where id = dep.id;
  insert into public.admin_activity_logs (actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), case when p_open then 'DEPARTURE_OPENED' else 'DEPARTURE_CLOSED' end, 'package_departure', dep.id,
    jsonb_build_object('previousStatus', dep.departure_status));
end;
$$;

revoke all on function public.admin_add_group_departure(jsonb, timestamptz, timestamptz, timestamptz, integer, bigint, bigint, text) from public, anon;
revoke all on function public.admin_set_departure_open(uuid, boolean) from public, anon;
grant execute on function public.admin_add_group_departure(jsonb, timestamptz, timestamptz, timestamptz, integer, bigint, bigint, text),
  public.admin_set_departure_open(uuid, boolean) to authenticated;

commit;
