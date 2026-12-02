-- Trusted, transaction-safe inventory operations. No browser role can execute these functions.
begin;

create or replace function public.release_booking_hold(p_hold_id uuid, p_reason text default 'RELEASED')
returns boolean language plpgsql security definer set search_path = public as $$
declare hold_row public.booking_holds%rowtype;
begin
  select * into hold_row from public.booking_holds where id = p_hold_id for update;
  if not found or hold_row.status <> 'ACTIVE' then return false; end if;
  update public.departure_inventory set held_seats = held_seats - hold_row.seats_held
    where departure_id = hold_row.departure_id and held_seats >= hold_row.seats_held;
  if not found then raise exception 'inventory hold counter is inconsistent'; end if;
  update public.booking_holds set status = case when p_reason = 'EXPIRED' then 'EXPIRED'::public.booking_hold_status else 'RELEASED'::public.booking_hold_status end,
    released_at = timezone('utc', now()), release_reason = p_reason where id = p_hold_id;
  return true;
end;
$$;

create or replace function public.expire_booking_holds()
returns integer language plpgsql security definer set search_path = public as $$
declare hold_id uuid; released_count integer := 0;
begin
  for hold_id in select id from public.booking_holds where status = 'ACTIVE' and expires_at <= timezone('utc', now()) for update skip locked loop
    if public.release_booking_hold(hold_id, 'EXPIRED') then released_count := released_count + 1; end if;
  end loop;
  return released_count;
end;
$$;

create or replace function public.create_booking_hold(p_booking_id uuid, p_departure_id uuid, p_seats smallint, p_hold_minutes smallint default 10)
returns uuid language plpgsql security definer set search_path = public as $$
declare inventory_row public.departure_inventory%rowtype; departure_row public.package_departures%rowtype; hold_id uuid := gen_random_uuid();
begin
  if p_seats <= 0 or p_hold_minutes not between 1 and 60 then raise exception 'invalid hold request'; end if;
  perform public.expire_booking_holds();
  select d.* into departure_row from public.package_departures d where d.id = p_departure_id for update;
  if not found or departure_row.departure_status <> 'OPEN' or not departure_row.is_bookable then raise exception 'departure is not bookable'; end if;
  if coalesce(departure_row.booking_cutoff_at, departure_row.departure_at) <= timezone('utc', now()) then raise exception 'booking cutoff has passed'; end if;
  select * into inventory_row from public.departure_inventory where departure_id = p_departure_id for update;
  if inventory_row.total_seats - inventory_row.held_seats - inventory_row.confirmed_seats < p_seats then raise exception 'insufficient seats'; end if;
  if exists (select 1 from public.booking_holds where booking_id = p_booking_id and status = 'ACTIVE') then raise exception 'booking already has an active hold'; end if;
  update public.departure_inventory set held_seats = held_seats + p_seats where departure_id = p_departure_id;
  insert into public.booking_holds (id, booking_id, departure_id, seats_held, expires_at)
    values (hold_id, p_booking_id, p_departure_id, p_seats, timezone('utc', now()) + make_interval(mins => p_hold_minutes));
  update public.bookings set hold_expires_at = timezone('utc', now()) + make_interval(mins => p_hold_minutes) where id = p_booking_id;
  return hold_id;
end;
$$;

create or replace function public.convert_booking_hold(p_hold_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare hold_row public.booking_holds%rowtype;
begin
  select * into hold_row from public.booking_holds where id = p_hold_id for update;
  if not found or hold_row.status <> 'ACTIVE' then return false; end if;
  if hold_row.expires_at <= timezone('utc', now()) then perform public.release_booking_hold(p_hold_id, 'EXPIRED'); return false; end if;
  update public.departure_inventory set held_seats = held_seats - hold_row.seats_held, confirmed_seats = confirmed_seats + hold_row.seats_held
    where departure_id = hold_row.departure_id and held_seats >= hold_row.seats_held;
  if not found then raise exception 'inventory hold counter is inconsistent'; end if;
  update public.booking_holds set status = 'CONVERTED', converted_at = timezone('utc', now()) where id = p_hold_id;
  update public.bookings set status = 'CONFIRMED', confirmed_at = timezone('utc', now()), hold_expires_at = null where id = hold_row.booking_id;
  return true;
end;
$$;

create or replace function public.reallocate_late_payment(p_booking_id uuid, p_departure_id uuid, p_seats smallint)
returns boolean language plpgsql security definer set search_path = public as $$
declare inventory_row public.departure_inventory%rowtype;
begin
  if p_seats <= 0 then return false; end if;
  select * into inventory_row from public.departure_inventory where departure_id = p_departure_id for update;
  if not found or inventory_row.total_seats - inventory_row.held_seats - inventory_row.confirmed_seats < p_seats then return false; end if;
  update public.departure_inventory set confirmed_seats = confirmed_seats + p_seats where departure_id = p_departure_id;
  update public.bookings set status = 'CONFIRMED', confirmed_at = timezone('utc', now()) where id = p_booking_id and status = 'PENDING_PAYMENT';
  return found;
end;
$$;

revoke all on function public.release_booking_hold(uuid, text) from public, anon, authenticated;
revoke all on function public.expire_booking_holds() from public, anon, authenticated;
revoke all on function public.create_booking_hold(uuid, uuid, smallint, smallint) from public, anon, authenticated;
revoke all on function public.convert_booking_hold(uuid) from public, anon, authenticated;
revoke all on function public.reallocate_late_payment(uuid, uuid, smallint) from public, anon, authenticated;
grant execute on function public.release_booking_hold(uuid, text), public.expire_booking_holds(), public.create_booking_hold(uuid, uuid, smallint, smallint), public.convert_booking_hold(uuid), public.reallocate_late_payment(uuid, uuid, smallint) to service_role;

commit;
