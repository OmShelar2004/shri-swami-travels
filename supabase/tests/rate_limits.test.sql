-- Shared rate limit tests: take_rate_limit_token() and the rate_limit_counters table.
-- Run against a database with every migration applied (see docs/testing.md).
-- Everything runs inside one transaction and is rolled back, so it leaves no data behind.
-- Written to work as-is in the Supabase SQL Editor and in psql.
begin;

create function pg_temp.expect_error(statement text, expected text) returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'expected % but statement succeeded', expected;
exception when others then
  if sqlerrm like 'expected % but statement succeeded' then raise; end if;
  if position(expected in sqlerrm) = 0 then raise exception 'expected %, got: %', expected, sqlerrm; end if;
end $$;

-- 1. The first p_max attempts are allowed, the next is refused with a wait time.
do $$
declare
  result record;
begin
  for i in 1..3 loop
    select * into result from public.take_rate_limit_token('test:a', 3, 600);
    if not result.allowed or result.retry_after_seconds <> 0 then raise exception 'attempt % should be allowed', i; end if;
  end loop;
  select * into result from public.take_rate_limit_token('test:a', 3, 600);
  if result.allowed then raise exception 'attempt 4 should be refused'; end if;
  if result.retry_after_seconds not between 1 and 600 then raise exception 'bad wait time %', result.retry_after_seconds; end if;

  -- 2. Other keys have their own count.
  select * into result from public.take_rate_limit_token('test:b', 3, 600);
  if not result.allowed then raise exception 'another key should be allowed'; end if;

  -- 3. Once the window has passed, counting starts again.
  update public.rate_limit_counters set reset_at = clock_timestamp() - interval '1 second' where key = 'test:a';
  select * into result from public.take_rate_limit_token('test:a', 3, 600);
  if not result.allowed then raise exception 'a new window should be allowed'; end if;
  if (select hits from public.rate_limit_counters where key = 'test:a') <> 1 then raise exception 'count should restart at 1'; end if;
end $$;

-- 4. Bad input is refused.
select pg_temp.expect_error($s$ select * from public.take_rate_limit_token('', 3, 600) $s$, 'SST_INVALID_RATE_LIMIT');
select pg_temp.expect_error($s$ select * from public.take_rate_limit_token('test:c', 0, 600) $s$, 'SST_INVALID_RATE_LIMIT');
select pg_temp.expect_error($s$ select * from public.take_rate_limit_token('test:c', 3, 0) $s$, 'SST_INVALID_RATE_LIMIT');

-- 5. Visitors and signed-in users cannot read the counters or use the function.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    if has_function_privilege('anon', 'public.take_rate_limit_token(text, integer, integer)', 'execute') then raise exception 'anon may call the function'; end if;
    if has_function_privilege('authenticated', 'public.take_rate_limit_token(text, integer, integer)', 'execute') then raise exception 'authenticated may call the function'; end if;
    if has_table_privilege('anon', 'public.rate_limit_counters', 'select') then raise exception 'anon may read counters'; end if;
    if has_table_privilege('authenticated', 'public.rate_limit_counters', 'insert') then raise exception 'authenticated may write counters'; end if;
  end if;
end $$;

rollback;
select 'rate_limits.test.sql: all assertions passed' as result;
