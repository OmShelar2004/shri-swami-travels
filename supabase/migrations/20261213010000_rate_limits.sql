-- Shared limits on how often one visitor may use the sign-in, booking and enquiry forms.
--
-- The website runs on many short-lived servers (Vercel), so a counter kept in one server's
-- memory is easy to get around. These counters live in the database and are shared by all of
-- them. Keys hold a SHA-256 hash of the visitor's address, never the address itself.
--
-- Only the server (service_role) may use them; visitors cannot read or change the counters.
begin;

create table public.rate_limit_counters (
  key text primary key check (char_length(key) between 1 and 200),
  hits integer not null check (hits >= 1),
  reset_at timestamptz not null
);
create index rate_limit_counters_reset_at on public.rate_limit_counters (reset_at);
alter table public.rate_limit_counters enable row level security;
revoke all on public.rate_limit_counters from anon, authenticated;

-- Counts one attempt for p_key and says whether it is within p_max attempts per p_window_seconds.
create or replace function public.take_rate_limit_token(p_key text, p_max integer, p_window_seconds integer)
returns table (allowed boolean, retry_after_seconds integer)
language plpgsql security definer set search_path = public as $$
declare
  now_at timestamptz := clock_timestamp();
  counted integer;
  resets timestamptz;
begin
  if p_key is null or char_length(p_key) not between 1 and 200
    or p_max is null or p_max < 1 or p_window_seconds is null or p_window_seconds not between 1 and 86400 then
    raise exception 'SST_INVALID_RATE_LIMIT';
  end if;

  insert into public.rate_limit_counters as c (key, hits, reset_at)
  values (p_key, 1, now_at + make_interval(secs => p_window_seconds))
  on conflict (key) do update set
    hits = case when c.reset_at <= now_at then 1 else least(c.hits, 1000000) + 1 end,
    reset_at = case when c.reset_at <= now_at then now_at + make_interval(secs => p_window_seconds) else c.reset_at end
  returning c.hits, c.reset_at into counted, resets;

  -- Now and then, clear counters that ran out more than an hour ago.
  if random() < 0.01 then
    delete from public.rate_limit_counters where reset_at < now_at - interval '1 hour';
  end if;

  allowed := counted <= p_max;
  retry_after_seconds := case when counted <= p_max then 0
    else greatest(1, ceil(extract(epoch from resets - now_at))::integer) end;
  return next;
end;
$$;
revoke all on function public.take_rate_limit_token(text, integer, integer) from public, anon, authenticated;
grant execute on function public.take_rate_limit_token(text, integer, integer) to service_role;

commit;
