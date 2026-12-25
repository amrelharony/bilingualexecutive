-- Guestbook and Team Mode access repair.
--
-- 1. The guestbook refused every message. Its insert policy asked for an empty
--    delete_token, but the column default had already filled it in.
-- 2. The delete policy never compared a token, and anyone could read all tokens.
--    A message or reaction now goes only when its own token is given.
-- 3. Two old policies let any visitor change or delete every team and score.
--    With posting open again, the whole guestbook takes at most 20 messages a minute.
-- 4. The statistics counted each return to the tool list as a tool.
--
-- The browser makes one random secret for its guestbook posts and one for its
-- team answers. There are no accounts here, so that secret is the only proof of
-- ownership. It is checked inside the two functions below and cannot be read back.
--
-- Safe to run more than once. The website works before and after this runs. Run it
-- once the matching version is live: an older page asks for every guestbook
-- column, and that request is refused from here on.

-- ── Guestbook ───────────────────────────────────────────────────────────────
drop policy if exists guestbook_entries_insert_anon on public.guestbook_entries;
create policy guestbook_entries_insert_anon
    on public.guestbook_entries
    for insert to anon, authenticated
    with check (
        length(message) between 1 and 500
        and length(trim(message)) > 0
        and length(user_id) between 1 and 80
        and length(display_name) between 1 and 40
        and is_pinned = false
    );

drop policy if exists guestbook_reactions_insert_anon on public.guestbook_reactions;
create policy guestbook_reactions_insert_anon
    on public.guestbook_reactions
    for insert to anon, authenticated
    with check (
        length(user_id) between 1 and 80
        and length(emoji) between 1 and 9 -- 'lightbulb' is the longest that the table accepts
    );

drop policy if exists guestbook_entries_delete_with_token   on public.guestbook_entries;
drop policy if exists guestbook_reactions_delete_with_token on public.guestbook_reactions;
drop policy if exists "Anyone can delete own reactions"     on public.guestbook_reactions;
drop policy if exists "Anyone can insert reactions"         on public.guestbook_reactions;

-- Visitors read every column except delete_token, and choose neither the date nor the pin.
-- Realtime follows the same column rights, so it does not send the token either.
revoke all on public.guestbook_entries, public.guestbook_reactions from anon, authenticated;
grant select (id, user_id, display_name, avatar_color, rank_title, message,
              sentiment, parent_id, device_type, is_pinned, created_at),
      insert (user_id, display_name, avatar_color, rank_title, message,
              sentiment, parent_id, device_type, delete_token)
    on public.guestbook_entries to anon, authenticated;
grant select (id, entry_id, user_id, emoji, created_at),
      insert (entry_id, user_id, emoji, delete_token)
    on public.guestbook_reactions to anon, authenticated;

-- Removes one message (with its replies) or one reaction. False when the token is not its own.
create or replace function public.guestbook_delete(p_id uuid, p_token uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
    with entry as (
        delete from public.guestbook_entries where id = p_id and delete_token = p_token returning 1
    ), reaction as (
        delete from public.guestbook_reactions where id = p_id and delete_token = p_token returning 1
    )
    select exists (select 1 from entry) or exists (select 1 from reaction);
$$;

revoke all on function public.guestbook_delete(uuid, uuid) from public;
grant execute on function public.guestbook_delete(uuid, uuid) to anon, authenticated;

-- The other limits count by user_id, which the sender chooses. This one covers the whole guestbook.
create or replace function public.guestbook_flood_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if (select count(*) from public.guestbook_entries where created_at > now() - interval '1 minute') >= 20 then
        raise exception 'Slow down. The guestbook is busy.' using errcode = '54000';
    end if;
    return new;
end;
$$;

drop trigger if exists guestbook_entries_flood_limit on public.guestbook_entries;
create trigger guestbook_entries_flood_limit
    before insert on public.guestbook_entries
    for each row execute function public.guestbook_flood_limit();

-- The page listens for new messages, but the table was never published.
do $$
begin
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and not exists (
           select 1 from pg_publication_tables
           where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'guestbook_entries'
       ) then
        alter publication supabase_realtime add table public.guestbook_entries;
    end if;
end $$;


-- ── Teams: read and insert only ─────────────────────────────────────────────
drop policy if exists "Public teams access"   on public.teams;
drop policy if exists "Public results access" on public.team_results;

drop policy if exists teams_select_all         on public.teams;
drop policy if exists teams_insert_anon        on public.teams;
drop policy if exists team_results_select_all  on public.team_results;
drop policy if exists team_results_insert_anon on public.team_results;
create policy teams_select_all         on public.teams        for select to anon, authenticated using (true);
create policy teams_insert_anon        on public.teams        for insert to anon, authenticated with check (true);
create policy team_results_select_all  on public.team_results for select to anon, authenticated using (true);
create policy team_results_insert_anon on public.team_results for insert to anon, authenticated with check (true);

revoke all on public.teams, public.team_results from anon, authenticated;
grant select, insert on public.teams, public.team_results to anon, authenticated;

-- Saves one person's score. Sending again with the same key replaces it.
-- The row ID is public, but it is a hash of the key, so nobody else can work the key out.
create or replace function public.team_result_save(
    p_key text,
    p_team_id uuid,
    p_role text,
    p_scores jsonb,
    p_total integer
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if p_key is null or p_key !~ '^[0-9a-f]{32}$' then
        raise exception 'Invalid answer key' using errcode = '22023';
    end if;
    insert into public.team_results (id, team_id, role, scores, total_score)
    values (
        substr(encode(sha256(convert_to(p_key || p_team_id::text, 'UTF8')), 'hex'), 1, 32)::uuid,
        p_team_id, p_role, p_scores, p_total
    )
    on conflict (id) do update
        set role = excluded.role, scores = excluded.scores, total_score = excluded.total_score;
end;
$$;

revoke all on function public.team_result_save(text, uuid, text, jsonb, integer) from public;
grant execute on function public.team_result_save(text, uuid, text, jsonb, integer) to anon, authenticated;


-- ── Statistics: the tool list is not a tool ─────────────────────────────────
create or replace view public.visitor_tool_popularity as
 select event_data ->> 'tool_id' as tool_id,
    event_data ->> 'tool_label' as tool_label,
    count(*) as use_count,
    count(distinct user_id) as unique_users
   from public.visitor_analytics
  where event_type = 'tool_use'
    and event_data ->> 'tool_id' <> 'dashboard'
  group by event_data ->> 'tool_id', event_data ->> 'tool_label'
  order by count(*) desc
 limit 15;

create or replace view public.visitor_stats_summary as
 select count(distinct user_id) as total_unique_visitors,
    count(distinct user_id) filter (where created_at >= current_date) as today_visitors,
    count(distinct user_id) filter (where created_at >= date_trunc('week', current_date::timestamptz)) as week_visitors,
    count(distinct user_id) filter (where created_at >= date_trunc('month', current_date::timestamptz)) as month_visitors,
    count(*) filter (where event_type = 'tool_use' and event_data ->> 'tool_id' is distinct from 'dashboard') as total_tool_uses,
    count(*) filter (where event_type = 'page_view') as total_page_views,
    count(distinct session_id) as total_sessions
   from public.visitor_analytics;

create or replace view public.visitor_daily_trend as
 select d.d::date as day,
    count(distinct va.user_id) as visitors,
    count(distinct va.session_id) as sessions,
    count(*) filter (where va.event_type = 'tool_use' and va.event_data ->> 'tool_id' is distinct from 'dashboard') as tool_uses
   from generate_series(current_date - interval '29 days', current_date::timestamp, interval '1 day') d(d)
     left join public.visitor_analytics va on va.created_at::date = d.d::date
  group by d.d::date
  order by d.d::date;

create or replace view public.presence_live_stats as
 select count(*) filter (where status = 'online' and last_heartbeat > now() - interval '2 minutes') as online_count,
    count(*) filter (where status = 'idle' and last_heartbeat > now() - interval '5 minutes') as idle_count,
    count(*) filter (where status = 'busy' and last_heartbeat > now() - interval '2 minutes') as busy_count,
    count(*) filter (where last_heartbeat > now() - interval '24 hours') as daily_unique,
    mode() within group (order by current_tool) filter (where status = 'online' and current_tool <> 'dashboard') as most_popular_tool,
    mode() within group (order by current_group) filter (where status = 'online') as most_popular_group,
    max(xp) filter (where status = 'online') as top_online_xp,
    (avg(focus_duration_mins) filter (where status = 'online'))::integer as avg_focus_mins
   from public.presence_sessions
  where last_heartbeat > now() - interval '24 hours';

notify pgrst, 'reload schema';
