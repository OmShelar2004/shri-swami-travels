-- Production booking foundation. This migration evolves the initial schema;
-- apply it only after 20261031210000_initial_booking_platform.sql.
begin;

create type public.booking_hold_status as enum ('ACTIVE', 'CONVERTED', 'EXPIRED', 'RELEASED');
create type public.payment_kind as enum ('INITIAL', 'BALANCE');
create type public.cancellation_request_status as enum ('REQUESTED', 'APPROVED', 'REJECTED', 'PROCESSING', 'COMPLETED', 'FAILED');
create type public.quotation_status as enum ('DRAFT', 'SENT', 'ACCEPTED', 'EXPIRED', 'REJECTED');

create table public.admin_users (
  user_id uuid primary key references public.profiles(id) on delete restrict,
  is_active boolean not null default true,
  granted_by uuid references public.profiles(id) on delete set null,
  granted_at timestamptz not null default timezone('utc', now()),
  revoked_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  check ((is_active and revoked_at is null) or (not is_active and revoked_at is not null))
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid() and is_active);
$$;

alter table public.departures drop constraint departure_reserved_seats_within_capacity;
alter table public.departures rename to package_departures;
alter table public.package_departures rename column capacity to total_seats;
alter table public.package_departures rename column reserved_seats to migrated_confirmed_seats;
alter table public.package_departures add column departure_status text not null default 'DRAFT'
  check (departure_status in ('DRAFT', 'OPEN', 'CLOSED', 'CANCELLED'));
alter table public.package_departures add column booking_cutoff_at timestamptz;
alter table public.package_departures add column business_timezone text not null default 'Asia/Kolkata';
update public.package_departures set departure_status = case when is_bookable then 'OPEN' else 'DRAFT' end;

create table public.departure_inventory (
  departure_id uuid primary key references public.package_departures(id) on delete restrict,
  total_seats bigint not null check (total_seats > 0),
  held_seats bigint not null default 0 check (held_seats >= 0),
  confirmed_seats bigint not null default 0 check (confirmed_seats >= 0),
  updated_at timestamptz not null default timezone('utc', now()),
  check (held_seats + confirmed_seats <= total_seats)
);
insert into public.departure_inventory (departure_id, total_seats, confirmed_seats)
select id, total_seats, migrated_confirmed_seats from public.package_departures;
alter table public.package_departures drop column migrated_confirmed_seats;

create table public.package_itinerary_days (
  id uuid primary key default gen_random_uuid(),
  package_id uuid not null references public.tour_packages(id) on delete restrict,
  day_number smallint not null check (day_number > 0),
  title text not null check (char_length(title) between 2 and 160),
  description text not null check (char_length(description) between 2 and 4000),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (package_id, day_number)
);

create table public.package_pricing_rules (
  id uuid primary key default gen_random_uuid(),
  package_id uuid not null references public.tour_packages(id) on delete restrict,
  departure_id uuid references public.package_departures(id) on delete restrict,
  adult_price_paise bigint not null check (adult_price_paise >= 0),
  child_price_paise bigint check (child_price_paise >= 0),
  currency char(3) not null default 'INR' check (currency = 'INR'),
  advance_payment_percent smallint not null default 30 check (advance_payment_percent between 1 and 100),
  full_payment_window_days smallint not null default 7 check (full_payment_window_days >= 0),
  hold_duration_minutes smallint not null default 10 check (hold_duration_minutes between 1 and 60),
  valid_from timestamptz not null default timezone('utc', now()),
  valid_to timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  check (valid_to is null or valid_to > valid_from)
);
create unique index package_pricing_one_active_default_idx on public.package_pricing_rules(package_id)
  where is_active and departure_id is null;
create unique index package_pricing_one_active_departure_idx on public.package_pricing_rules(departure_id)
  where is_active and departure_id is not null;

alter table public.tour_packages alter column price_from_paise type bigint;
alter table public.package_departures alter column adult_price_paise type bigint;
alter table public.package_departures alter column child_price_paise type bigint;
alter table public.bookings alter column total_amount_paise type bigint;
alter table public.payments alter column amount_paise type bigint;
alter table public.refunds alter column amount_paise type bigint;

alter table public.bookings add column payment_plan public.payment_kind not null default 'INITIAL';
alter table public.bookings add column initial_amount_due_paise bigint not null default 0 check (initial_amount_due_paise >= 0);
alter table public.bookings add column balance_amount_due_paise bigint not null default 0 check (balance_amount_due_paise >= 0);
alter table public.bookings add column amount_paid_paise bigint not null default 0 check (amount_paid_paise >= 0);
alter table public.bookings add column balance_due_at timestamptz;
alter table public.bookings add column package_snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(package_snapshot) = 'object');
alter table public.bookings add column departure_snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(departure_snapshot) = 'object');
alter table public.bookings add column pricing_snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(pricing_snapshot) = 'object');
alter table public.bookings add column payment_rule_snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(payment_rule_snapshot) = 'object');
alter table public.bookings add constraint booking_amounts_reconcile check (initial_amount_due_paise + balance_amount_due_paise = total_amount_paise);

create table public.booking_holds (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete restrict,
  departure_id uuid not null references public.package_departures(id) on delete restrict,
  seats_held smallint not null check (seats_held > 0),
  status public.booking_hold_status not null default 'ACTIVE',
  expires_at timestamptz not null,
  converted_at timestamptz,
  released_at timestamptz,
  release_reason text,
  created_at timestamptz not null default timezone('utc', now()),
  check (expires_at > created_at)
);
create unique index booking_holds_one_active_booking_idx on public.booking_holds(booking_id) where status = 'ACTIVE';
create index booking_holds_expiry_idx on public.booking_holds(status, expires_at) where status = 'ACTIVE';

create table public.booking_status_history (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings(id) on delete restrict,
  previous_status public.booking_status,
  next_status public.booking_status not null,
  changed_by uuid references public.profiles(id) on delete set null,
  reason text,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.payments add column payment_kind public.payment_kind not null default 'INITIAL';
alter table public.payments add column due_at timestamptz;
alter table public.payments add column idempotency_key uuid not null default gen_random_uuid();
alter table public.payments add constraint payments_idempotency_key_unique unique (idempotency_key);

create table public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete restrict,
  provider public.payment_provider not null default 'RAZORPAY',
  provider_payment_id text unique,
  provider_order_id text,
  amount_paise bigint not null check (amount_paise >= 0),
  currency char(3) not null default 'INR' check (currency = 'INR'),
  status public.payment_status not null default 'CREATED',
  provider_payload jsonb,
  captured_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);
create unique index payment_transactions_provider_order_idx on public.payment_transactions(provider_order_id) where provider_order_id is not null;

create table public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider public.payment_provider not null default 'RAZORPAY',
  provider_event_id text not null unique,
  event_type text not null,
  payload jsonb not null,
  received_at timestamptz not null default timezone('utc', now()),
  processed_at timestamptz,
  processing_error text
);

create table public.cancellation_requests (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete restrict,
  requested_by uuid references public.profiles(id) on delete set null,
  request_reason text not null check (char_length(request_reason) between 1 and 4000),
  status public.cancellation_request_status not null default 'REQUESTED',
  reviewed_by uuid references public.profiles(id) on delete set null,
  review_reason text,
  approved_refund_amount_paise bigint check (approved_refund_amount_paise >= 0),
  reviewed_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);
alter table public.refunds add column cancellation_request_id uuid references public.cancellation_requests(id) on delete restrict;
alter table public.refunds add column approved_by uuid references public.profiles(id) on delete set null;
alter table public.refunds add column approved_at timestamptz;
alter table public.refunds add column failure_reason text;

create table public.enquiry_followups (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.customer_enquiries(id) on delete restrict,
  admin_user_id uuid references public.profiles(id) on delete set null,
  note text not null check (char_length(note) between 1 and 4000),
  next_follow_up_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);
create table public.quotations (
  id uuid primary key default gen_random_uuid(),
  customer_enquiry_id uuid references public.customer_enquiries(id) on delete restrict,
  vehicle_rental_enquiry_id uuid references public.vehicle_rental_enquiries(id) on delete restrict,
  amount_paise bigint not null check (amount_paise >= 0),
  currency char(3) not null default 'INR' check (currency = 'INR'),
  status public.quotation_status not null default 'DRAFT',
  valid_until timestamptz,
  terms_snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(terms_snapshot) = 'object'),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  check (num_nonnulls(customer_enquiry_id, vehicle_rental_enquiry_id) = 1)
);

alter table public.admin_users enable row level security;
alter table public.departure_inventory enable row level security;
alter table public.package_itinerary_days enable row level security;
alter table public.package_pricing_rules enable row level security;
alter table public.booking_holds enable row level security;
alter table public.booking_status_history enable row level security;
alter table public.payment_transactions enable row level security;
alter table public.payment_webhook_events enable row level security;
alter table public.cancellation_requests enable row level security;
alter table public.enquiry_followups enable row level security;
alter table public.quotations enable row level security;

create policy "admins can read admin users" on public.admin_users for select using (public.is_admin());
create policy "published package itineraries are public" on public.package_itinerary_days for select using (exists (select 1 from public.tour_packages p where p.id = package_id and (p.is_published or public.is_admin())));
create policy "admins can read pricing rules" on public.package_pricing_rules for select using (public.is_admin());
create policy "customers can read their booking holds" on public.booking_holds for select using (exists (select 1 from public.bookings b where b.id = booking_id and (b.customer_id = auth.uid() or public.is_admin())));
create policy "customers can read booking status history" on public.booking_status_history for select using (exists (select 1 from public.bookings b where b.id = booking_id and (b.customer_id = auth.uid() or public.is_admin())));
create policy "customers can read payment transactions" on public.payment_transactions for select using (exists (select 1 from public.payments p join public.bookings b on b.id = p.booking_id where p.id = payment_id and (b.customer_id = auth.uid() or public.is_admin())));
create policy "admins can read webhook events" on public.payment_webhook_events for select using (public.is_admin());
create policy "customers can read cancellation requests" on public.cancellation_requests for select using (exists (select 1 from public.bookings b where b.id = booking_id and (b.customer_id = auth.uid() or public.is_admin())));
create policy "customers can request their own cancellation" on public.cancellation_requests for insert with check (exists (select 1 from public.bookings b where b.id = booking_id and b.customer_id = auth.uid()));
create policy "admins can read enquiry followups" on public.enquiry_followups for select using (public.is_admin());
create policy "admins can read quotations" on public.quotations for select using (public.is_admin());
drop policy if exists "public can create customer enquiries" on public.customer_enquiries;
drop policy if exists "public can create vehicle enquiries" on public.vehicle_rental_enquiries;

create trigger admin_users_updated_at before update on public.admin_users for each row execute function public.set_updated_at();
create trigger package_itinerary_days_updated_at before update on public.package_itinerary_days for each row execute function public.set_updated_at();
create trigger package_pricing_rules_updated_at before update on public.package_pricing_rules for each row execute function public.set_updated_at();
create trigger departure_inventory_updated_at before update on public.departure_inventory for each row execute function public.set_updated_at();
create trigger payment_transactions_updated_at before update on public.payment_transactions for each row execute function public.set_updated_at();
create trigger cancellation_requests_updated_at before update on public.cancellation_requests for each row execute function public.set_updated_at();
create trigger quotations_updated_at before update on public.quotations for each row execute function public.set_updated_at();

create index package_departures_booking_cutoff_idx on public.package_departures(departure_status, booking_cutoff_at);
create index booking_status_history_booking_created_idx on public.booking_status_history(booking_id, created_at desc);
create index payment_transactions_payment_created_idx on public.payment_transactions(payment_id, created_at desc);
create index cancellation_requests_booking_created_idx on public.cancellation_requests(booking_id, created_at desc);
create index enquiry_followups_enquiry_created_idx on public.enquiry_followups(enquiry_id, created_at desc);

commit;
