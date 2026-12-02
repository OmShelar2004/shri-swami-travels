-- Booking safeguards. Apply after 20261202020000_core_booking_system.sql.
begin;

-- 1. Every departure gets an inventory row automatically, and its seat total stays
--    in sync. Reducing seats below held + confirmed seats fails (existing check).
create or replace function public.sync_departure_inventory()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.departure_inventory (departure_id, total_seats) values (new.id, new.total_seats)
      on conflict (departure_id) do nothing;
  elsif new.total_seats is distinct from old.total_seats then
    update public.departure_inventory set total_seats = new.total_seats where departure_id = new.id;
  end if;
  return new;
end;
$$;
revoke all on function public.sync_departure_inventory() from public, anon, authenticated;

create trigger package_departures_sync_inventory
  after insert or update of total_seats on public.package_departures
  for each row execute function public.sync_departure_inventory();

-- Backfill any departure created since the foundation migration without a row.
insert into public.departure_inventory (departure_id, total_seats)
select d.id, d.total_seats from public.package_departures d
where not exists (select 1 from public.departure_inventory i where i.departure_id = d.id);

-- 2. Per-customer limits, enforced in the database so they hold across server instances.
--    Stops one account from holding a departure's seats with many unpaid bookings.
--    Technical limits, not business policy: adjust here if the business wants different values.
create or replace function public.enforce_customer_booking_limits()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  max_pending_bookings constant integer := 3;
  max_bookings_per_hour constant integer := 10;
begin
  if new.customer_id is null then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.customer_id::text, 1));
  if (select count(*) from public.bookings
      where customer_id = new.customer_id and status = 'PENDING_PAYMENT') >= max_pending_bookings then
    raise exception 'SST_TOO_MANY_PENDING_BOOKINGS';
  end if;
  if (select count(*) from public.bookings
      where customer_id = new.customer_id and created_at > now() - interval '1 hour') >= max_bookings_per_hour then
    raise exception 'SST_BOOKING_RATE_LIMITED';
  end if;
  return new;
end;
$$;
alter function public.enforce_customer_booking_limits() set timezone = 'UTC';
revoke all on function public.enforce_customer_booking_limits() from public, anon, authenticated;

create trigger bookings_enforce_customer_limits
  before insert on public.bookings
  for each row execute function public.enforce_customer_booking_limits();

commit;
