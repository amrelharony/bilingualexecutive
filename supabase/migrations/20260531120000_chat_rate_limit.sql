-- Rate limiting for the Book Companion AI chat (/api/chat).
-- A fixed daily-window counter, keyed by bucket ("global" or "ip:<addr>").
-- The RPC is SECURITY DEFINER so the public anon key can increment counters
-- without direct table access (RLS denies that), which keeps Z.AI/GLM costs bounded.

create table if not exists "public"."chat_usage" (
  "bucket" text not null,
  "day"    date not null default ((now() at time zone 'utc'))::date,
  "count"  integer not null default 0,
  constraint "chat_usage_pkey" primary key ("bucket", "day")
);

alter table "public"."chat_usage" enable row level security;
-- No policies on purpose: anon/authenticated cannot read or write the table
-- directly; all access goes through chat_rate_check() below.

-- Atomically consume budget and report counts.
-- A request first spends its own per-IP budget; only if the IP is still under
-- its cap does it spend from the shared global budget. This prevents a single
-- abusive IP from exhausting the global ceiling for everyone else.
create or replace function "public"."chat_rate_check"(
  "p_ip"     text,
  "p_per_ip" integer,
  "p_global" integer
)
returns table ("allowed" boolean, "ip_count" integer, "global_count" integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day    date := (now() at time zone 'utc')::date;
  v_ip     integer;
  v_global integer;
begin
  -- Spend per-IP budget first.
  insert into public.chat_usage (bucket, day, count)
    values ('ip:' || coalesce(nullif(p_ip, ''), 'unknown'), v_day, 1)
    on conflict (bucket, day) do update set count = public.chat_usage.count + 1
    returning count into v_ip;

  if v_ip > p_per_ip then
    -- Over per-IP limit: do NOT touch the global counter.
    select coalesce(count, 0) into v_global
      from public.chat_usage where bucket = 'global' and day = v_day;
    return query select false, v_ip, coalesce(v_global, 0);
    return;
  end if;

  -- IP is within budget: consume from the global ceiling.
  insert into public.chat_usage (bucket, day, count)
    values ('global', v_day, 1)
    on conflict (bucket, day) do update set count = public.chat_usage.count + 1
    returning count into v_global;

  return query select (v_global <= p_global), v_ip, v_global;
end;
$$;

grant execute on function "public"."chat_rate_check"(text, integer, integer) to anon, authenticated, service_role;

-- Optional housekeeping: drop counters older than 30 days.
create or replace function "public"."cleanup_old_chat_usage"() returns void
  language plpgsql
  as $$
begin
  delete from public.chat_usage where day < ((now() at time zone 'utc')::date - 30);
end;
$$;
