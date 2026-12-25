-- Booking confirmation emails.
--
-- One row per email a booking should get, so a customer never receives the same one twice even
-- though the checkout page and Razorpay's webhooks can all report the same payment:
--   * ADVANCE_RECEIVED: the advance is paid and the seats are secured,
--   * CONFIRMED: the booking is fully paid.
-- The server claims the row just before sending and then records whether it was sent.
begin;

-- The language the customer was using when they paid, for emails sent without their browser.
alter table public.bookings add column language text not null default 'en' check (language in ('en', 'hi', 'mr'));

create table public.booking_emails (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  kind text not null check (kind in ('ADVANCE_RECEIVED', 'CONFIRMED')),
  status text not null default 'SENDING' check (status in ('SENDING', 'SENT', 'FAILED')),
  attempts integer not null default 1 check (attempts >= 1),
  claimed_at timestamptz not null default now(),
  sent_at timestamptz,
  last_error text check (char_length(last_error) <= 200),
  created_at timestamptz not null default now(),
  unique (booking_id, kind)
);
alter table public.booking_emails enable row level security;
revoke all on public.booking_emails from anon, authenticated;
grant select, insert, update on public.booking_emails to service_role;

-- Reserves the email this booking is due right now. Returns no row if none is due, it was already
-- sent, or another request is sending it. A failed email, or one whose sender stopped halfway,
-- can be claimed again, up to 5 times in all.
create or replace function public.claim_booking_email(p_booking_code text)
returns table (email_id uuid, email_kind text, email_attempt integer)
language plpgsql security definer set search_path = public as $$
begin
  return query
  insert into public.booking_emails as e (booking_id, kind)
  select b.id, case b.status when 'CONFIRMED' then 'CONFIRMED' else 'ADVANCE_RECEIVED' end
    from public.bookings b
    where b.booking_code = p_booking_code and b.status in ('CONFIRMED', 'BALANCE_PENDING')
  on conflict (booking_id, kind) do update
    set status = 'SENDING', attempts = e.attempts + 1, claimed_at = now()
    where e.attempts < 5
      and (e.status = 'FAILED' or (e.status = 'SENDING' and e.claimed_at < now() - interval '5 minutes'))
  returning e.id, e.kind, e.attempts;
end;
$$;
revoke all on function public.claim_booking_email(text) from public, anon, authenticated;
grant execute on function public.claim_booking_email(text) to service_role;

commit;
