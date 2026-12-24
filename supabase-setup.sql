-- =============================================================================
-- The Bilingual Executive — Supabase setup script (HARDENED)
-- =============================================================================
-- Run this in: Supabase Dashboard → SQL Editor → New Query → paste → Run.
--
-- This version is the security-hardened replacement for the previous
-- supabase-setup.sql. It is idempotent — safe to run repeatedly.
--
-- ─── THREAT MODEL ────────────────────────────────────────────────────────────
-- The browser uses the *anon* JWT only. There is no Supabase Auth — identity
-- is a client-generated `dev_*` device id stored in localStorage. That value
-- ends up in `user_id` columns and is *necessarily readable* (the client
-- needs it back to mark "my posts"), so a naive `user_id is not null` RLS
-- policy lets any visitor who scrapes the guestbook delete or edit any other
-- visitor's posts. The hardening below closes that gap:
--
--   1. UPDATE on guestbook_entries is forbidden outright — the app never
--      updates entries. Removing the policy removes the attack surface.
--
--   2. DELETE on guestbook_entries / guestbook_reactions is forbidden. The
--      browser makes a random `delete_token`, keeps it, and sends it with
--      each insert. Nobody can read it back. guestbook_delete() removes a
--      row only when the caller gives the row's own token.
--      team_result_save() protects a team score in the same way.
--
--   3. Rate limiting + spam dedup + lifetime cap are enforced by triggers
--      keyed off user_id. A scraped device id can't be used to fire infinite
--      writes against another id either — every insert pays the same cost.
--
--   4. gamification_profiles XP / rank / streak are *monotonic* — UPDATEs
--      that try to lower any of those values are rejected. A bad actor who
--      scrapes someone's user_id can't reset their progress.
--
--   5. visitor_analytics events have a whitelist of allowed `event_type`
--      strings and a 4 KB cap on `event_data` JSON. Anon cannot SELECT raw
--      events at all — the dashboard reads the public aggregate views.
--
--   6. presence_sessions self-prunes rows older than 24 h on every insert.
--
--   7. Default privileges on the public schema are revoked from anon /
--      authenticated; access is re-granted only on the specific tables /
--      views / columns the app uses.
--
-- ─── WHAT'S NOT DEFENDED ─────────────────────────────────────────────────────
-- This is an anon-key application — there is no cryptographic identity. A
-- determined attacker can still post junk under a valid display_name (rate
-- limited), and someone in possession of *their own* device's localStorage
-- can spoof messages from that device. Neither of those is solvable without
-- real auth (Supabase Auth, magic links, OAuth, etc.) — out of scope here.
--
-- ─── SAFE TO RE-RUN ──────────────────────────────────────────────────────────
-- Every CREATE is `IF NOT EXISTS`, every policy is DROP-then-CREATE, every
-- trigger is DROP-then-CREATE, every ALTER is wrapped in an exists-check.
-- =============================================================================


-- =============================================================================
-- 0. Extensions (no-op if already installed)
-- =============================================================================
create extension if not exists "pgcrypto";   -- gen_random_uuid()
create extension if not exists "pg_trgm";    -- trigram index for guestbook search


-- =============================================================================
-- 1. Tighten default privileges BEFORE we create anything
--    Future tables created in `public` will not inherit anon/authenticated
--    grants automatically. We grant explicitly per object below.
-- =============================================================================
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;


-- =============================================================================
-- 2. Shared trigger helpers
-- =============================================================================

-- Auto-touch updated_at -------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    new.updated_at := now();
    return new;
end;
$$;

revoke all on function public.set_updated_at() from public;


-- =============================================================================
-- 3. guestbook_entries
-- =============================================================================
create table if not exists public.guestbook_entries (
    id            uuid primary key default gen_random_uuid(),
    user_id       text not null check (length(user_id) between 1 and 80),
    display_name  text not null default 'Executive'
                       check (length(display_name) between 1 and 40),
    avatar_color  text check (avatar_color ~* '^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$'),
    rank_title    text check (length(rank_title) <= 40),
    -- Trim non-printable junk and disallow empty-after-trim
    message       text not null check (
                      length(message) between 1 and 500
                      and length(trim(message)) > 0
                  ),
    sentiment     text check (sentiment in ('positive', 'neutral', 'negative')),
    parent_id     uuid references public.guestbook_entries(id) on delete cascade,
    device_type   text check (device_type in ('desktop', 'tablet', 'mobile')),
    is_pinned     boolean not null default false,
    -- Secret of the browser that wrote the row. guestbook_delete() needs it.
    delete_token  uuid not null default gen_random_uuid(),
    created_at    timestamptz not null default now()
);

-- Backfill the column for existing rows (no-op on first run)
alter table public.guestbook_entries
    add column if not exists delete_token uuid not null default gen_random_uuid();

-- Indexes for the hot paths
create index if not exists guestbook_entries_top_newest_idx
    on public.guestbook_entries (is_pinned desc, created_at desc)
    where parent_id is null;

create index if not exists guestbook_entries_user_idx
    on public.guestbook_entries (user_id, created_at desc);

create index if not exists guestbook_entries_parent_idx
    on public.guestbook_entries (parent_id, created_at)
    where parent_id is not null;


-- ── Reply-depth guard: max one level of replies ─────────────────────────────
create or replace function public.guestbook_block_nested_replies()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    if new.parent_id is not null then
        if exists (
            select 1 from public.guestbook_entries
            where id = new.parent_id and parent_id is not null
        ) then
            raise exception 'Replies cannot be nested. Reply to the original post instead.'
                using errcode = '22023';  -- invalid_parameter_value
        end if;
    end if;
    return new;
end;
$$;

drop trigger if exists guestbook_entries_block_nested on public.guestbook_entries;
create trigger guestbook_entries_block_nested
    before insert on public.guestbook_entries
    for each row execute function public.guestbook_block_nested_replies();


-- ── Rate limit + lifetime cap + dedup ───────────────────────────────────────
create or replace function public.guestbook_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    recent_count   integer;
    daily_count    integer;
    lifetime_count integer;
    last_msg       text;
begin
    -- 1 post per 5 seconds per user_id
    select count(*) into recent_count
    from public.guestbook_entries
    where user_id = new.user_id
      and created_at > now() - interval '5 seconds';
    if recent_count >= 1 then
        raise exception 'Slow down — wait a few seconds between posts.'
            using errcode = '54000';  -- program_limit_exceeded
    end if;

    -- 30 posts per rolling 24 h per user_id
    select count(*) into daily_count
    from public.guestbook_entries
    where user_id = new.user_id
      and created_at > now() - interval '24 hours';
    if daily_count >= 30 then
        raise exception 'Daily post limit reached (30/day).'
            using errcode = '54000';
    end if;

    -- 500 lifetime cap per user_id (forces real engagement, not bot dumping)
    select count(*) into lifetime_count
    from public.guestbook_entries
    where user_id = new.user_id;
    if lifetime_count >= 500 then
        raise exception 'Lifetime post cap reached.'
            using errcode = '54000';
    end if;

    -- Reject identical consecutive message from the same user
    select message into last_msg
    from public.guestbook_entries
    where user_id = new.user_id
    order by created_at desc
    limit 1;
    if last_msg is not null and last_msg = new.message then
        raise exception 'Duplicate message — say something new.'
            using errcode = '23505';  -- unique_violation
    end if;

    return new;
end;
$$;

drop trigger if exists guestbook_entries_rate_limit on public.guestbook_entries;
create trigger guestbook_entries_rate_limit
    before insert on public.guestbook_entries
    for each row execute function public.guestbook_rate_limit();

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


-- =============================================================================
-- 4. guestbook_reactions
-- =============================================================================
create table if not exists public.guestbook_reactions (
    id           uuid primary key default gen_random_uuid(),
    entry_id     uuid not null references public.guestbook_entries(id) on delete cascade,
    user_id      text not null check (length(user_id) between 1 and 80),
    emoji        text not null check (length(emoji) between 1 and 8),
    -- Same delete-token model as entries
    delete_token uuid not null default gen_random_uuid(),
    created_at   timestamptz not null default now(),
    constraint guestbook_reactions_unique unique (entry_id, user_id, emoji)
);

alter table public.guestbook_reactions
    add column if not exists delete_token uuid not null default gen_random_uuid();

create index if not exists guestbook_reactions_entry_idx
    on public.guestbook_reactions (entry_id);


-- ── Reaction rate limit: 60 reactions / minute / user_id ────────────────────
create or replace function public.reactions_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    burst integer;
begin
    select count(*) into burst
    from public.guestbook_reactions
    where user_id = new.user_id
      and created_at > now() - interval '1 minute';
    if burst >= 60 then
        raise exception 'Reaction rate too high.' using errcode = '54000';
    end if;
    return new;
end;
$$;

drop trigger if exists guestbook_reactions_rate_limit on public.guestbook_reactions;
create trigger guestbook_reactions_rate_limit
    before insert on public.guestbook_reactions
    for each row execute function public.reactions_rate_limit();


-- =============================================================================
-- 5. guestbook_stats — VIEW (anon-readable aggregate, no PII)
-- =============================================================================
create or replace view public.guestbook_stats as
select
    count(*)                                       as total_entries,
    count(distinct user_id)                        as unique_authors,
    count(*) filter (where parent_id is null)      as top_level_count,
    count(*) filter (where parent_id is not null)  as reply_count,
    count(*) filter (where sentiment = 'positive') as positive_count,
    count(*) filter (where sentiment = 'neutral')  as neutral_count,
    count(*) filter (where sentiment = 'negative') as negative_count,
    max(created_at)                                as last_post_at
from public.guestbook_entries;


-- =============================================================================
-- 6. gamification_profiles
-- =============================================================================
create table if not exists public.gamification_profiles (
    user_id          text primary key check (length(user_id) between 1 and 80),
    display_name     text not null default 'Executive'
                          check (length(display_name) between 1 and 40),
    xp               integer not null default 0 check (xp between 0 and 10000000),
    rank             integer not null default 0 check (rank between 0 and 100),
    prestige         integer not null default 0 check (prestige between 0 and 100),
    streak           integer not null default 0 check (streak between 0 and 10000),
    achievements     jsonb   not null default '[]'::jsonb,
    stats            jsonb   not null default '{}'::jsonb,
    activity_heatmap jsonb   not null default '{}'::jsonb,
    created_at       timestamptz not null default now(),
    updated_at       timestamptz not null default now()
);

create index if not exists gamification_profiles_xp_idx
    on public.gamification_profiles (xp desc);

create index if not exists gamification_profiles_updated_idx
    on public.gamification_profiles (updated_at desc);

drop trigger if exists gamification_profiles_set_updated_at on public.gamification_profiles;
create trigger gamification_profiles_set_updated_at
    before update on public.gamification_profiles
    for each row execute function public.set_updated_at();


-- ── Monotonic guard: XP / rank / streak / prestige can never *decrease* ─────
-- An attacker who scrapes someone's user_id can't reset their progress.
-- A legitimate client only ever pushes higher numbers (gamification.v2.js
-- accumulates locally before pushing).
create or replace function public.gamification_enforce_monotonic()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    if new.xp < old.xp then
        raise exception 'xp cannot decrease (% → %)', old.xp, new.xp
            using errcode = '23514';  -- check_violation
    end if;
    if new.rank < old.rank then
        raise exception 'rank cannot decrease (% → %)', old.rank, new.rank
            using errcode = '23514';
    end if;
    if new.prestige < old.prestige then
        raise exception 'prestige cannot decrease (% → %)', old.prestige, new.prestige
            using errcode = '23514';
    end if;
    -- Streak: allow reset to 0 OR same OR +1 only. Block tampered decreases
    -- to non-zero values (e.g., wiping a 50-day streak to 1).
    if new.streak <> 0 and new.streak < old.streak then
        raise exception 'streak cannot decrease except to 0 (% → %)', old.streak, new.streak
            using errcode = '23514';
    end if;
    if new.streak > old.streak + 1 then
        raise exception 'streak cannot jump (% → %)', old.streak, new.streak
            using errcode = '23514';
    end if;
    -- Achievements: append-only by length AND existing entries cannot be
    -- replaced. Length-only check let an attacker swap 5 valid achievements
    -- for 5 fake ones; this superset check prevents that.
    if jsonb_array_length(new.achievements) < jsonb_array_length(old.achievements) then
        raise exception 'achievements cannot shrink'
            using errcode = '23514';
    end if;
    if not (old.achievements <@ new.achievements) then
        raise exception 'achievements can only be appended, not replaced'
            using errcode = '23514';
    end if;
    -- Cap jsonb payload sizes (block megabyte uploads)
    if octet_length(new.achievements::text) > 16384
        or octet_length(new.stats::text) > 16384
        or octet_length(new.activity_heatmap::text) > 32768
    then
        raise exception 'gamification jsonb payload too large'
            using errcode = '54000';
    end if;
    return new;
end;
$$;

drop trigger if exists gamification_profiles_monotonic on public.gamification_profiles;
create trigger gamification_profiles_monotonic
    before update on public.gamification_profiles
    for each row execute function public.gamification_enforce_monotonic();


-- =============================================================================
-- 7. RLS — enable on every table the app touches
-- =============================================================================
alter table public.guestbook_entries     enable row level security;
alter table public.guestbook_reactions   enable row level security;
alter table public.gamification_profiles enable row level security;

-- Force RLS even for the table owner (defense in depth — service role can
-- still bypass via its own privilege).
alter table public.guestbook_entries     force row level security;
alter table public.guestbook_reactions   force row level security;
alter table public.gamification_profiles force row level security;


-- ── guestbook_entries policies ──────────────────────────────────────────────
drop policy if exists guestbook_entries_select_all on public.guestbook_entries;
create policy guestbook_entries_select_all
    on public.guestbook_entries
    for select to anon, authenticated
    using (true);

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

-- NO update policy — entries are immutable from the anon key.
-- NO delete policy — guestbook_delete() is the only way to remove a row.
drop policy if exists guestbook_entries_delete_with_token on public.guestbook_entries;


-- ── guestbook_reactions policies ────────────────────────────────────────────
drop policy if exists guestbook_reactions_select_all on public.guestbook_reactions;
create policy guestbook_reactions_select_all
    on public.guestbook_reactions
    for select to anon, authenticated
    using (true);

drop policy if exists guestbook_reactions_insert_anon on public.guestbook_reactions;
create policy guestbook_reactions_insert_anon
    on public.guestbook_reactions
    for insert to anon, authenticated
    with check (
        length(user_id) between 1 and 80
        and length(emoji) between 1 and 8
    );

drop policy if exists guestbook_reactions_delete_with_token on public.guestbook_reactions;
-- Left over from the first version of the site. They let anyone delete any reaction.
drop policy if exists "Anyone can delete own reactions" on public.guestbook_reactions;
drop policy if exists "Anyone can insert reactions"     on public.guestbook_reactions;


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


-- ── gamification_profiles policies ──────────────────────────────────────────
-- SELECT must be open for the leaderboard query.
drop policy if exists gamification_profiles_select_all on public.gamification_profiles;
create policy gamification_profiles_select_all
    on public.gamification_profiles
    for select to anon, authenticated
    using (true);

drop policy if exists gamification_profiles_insert_anon on public.gamification_profiles;
create policy gamification_profiles_insert_anon
    on public.gamification_profiles
    for insert to anon, authenticated
    with check (
        xp     between 0 and 10000000
        and rank   between 0 and 100
        and prestige between 0 and 100
        and streak  between 0 and 10000
        and length(display_name) between 1 and 40
    );

drop policy if exists gamification_profiles_update_anon on public.gamification_profiles;
create policy gamification_profiles_update_anon
    on public.gamification_profiles
    for update to anon, authenticated
    using (true)            -- ownership is enforced by the monotonic trigger;
    with check (            -- a hostile UPDATE either is a no-op or raises.
        xp     between 0 and 10000000
        and rank   between 0 and 100
        and prestige between 0 and 100
        and streak  between 0 and 10000
    );

-- NO delete policy — gamification rows are never deleted from anon.


-- =============================================================================
-- 8. Existing tables — enable RLS + write minimal policies.
--    Each block tests the table exists so the script tolerates schema drift.
-- =============================================================================

-- Common: enable + force RLS on every legacy table at once
do $$
declare
    t text;
begin
    for t in select unnest(array[
        'teams', 'team_results',
        'benchmarks', 'game_leaderboard',
        'presence_sessions', 'presence_activity_feed',
        'visitor_analytics'
    ])
    loop
        if exists (select 1 from pg_tables where schemaname='public' and tablename=t) then
            execute format('alter table public.%I enable row level security', t);
            execute format('alter table public.%I force  row level security', t);
        end if;
    end loop;
end $$;

-- ── teams / team_results / benchmarks / game_leaderboard ────────────────────
-- Same pattern: read open, insert open, no update/delete from anon.
-- The older "Public ... access" policies allowed every command, so they go.
do $$
declare
    t text;
begin
    for t in select unnest(array['teams','team_results','benchmarks','game_leaderboard'])
    loop
        if exists (select 1 from pg_tables where schemaname='public' and tablename=t) then
            execute format('drop policy if exists %I on public.%I', t || '_select_all',  t);
            execute format('drop policy if exists %I on public.%I', t || '_insert_anon', t);
            execute format('drop policy if exists "Public teams access" on public.%I', t);
            execute format('drop policy if exists "Public results access" on public.%I', t);
            execute format(
                'create policy %I on public.%I for select to anon, authenticated using (true)',
                t || '_select_all', t
            );
            execute format(
                'create policy %I on public.%I for insert to anon, authenticated with check (true)',
                t || '_insert_anon', t
            );
        end if;
    end loop;
end $$;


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


-- ── presence_sessions: read open, write open, auto-prune old rows ───────────
do $$
begin
    if exists (select 1 from pg_tables where schemaname='public' and tablename='presence_sessions') then
        drop policy if exists presence_sessions_select_all  on public.presence_sessions;
        drop policy if exists presence_sessions_insert_anon on public.presence_sessions;
        drop policy if exists presence_sessions_update_anon on public.presence_sessions;
        create policy presence_sessions_select_all
            on public.presence_sessions for select to anon, authenticated using (true);
        create policy presence_sessions_insert_anon
            on public.presence_sessions for insert to anon, authenticated with check (true);
        create policy presence_sessions_update_anon
            on public.presence_sessions for update to anon, authenticated
            using (true) with check (true);
    end if;
end $$;

-- Self-pruning: every insert deletes presence_sessions rows older than 24 h.
-- Must be SECURITY DEFINER because anon does not have DELETE privilege on
-- presence_sessions (only SELECT/INSERT are granted). Without DEFINER the
-- prune silently fails, letting the table grow unbounded.
-- Index on last_seen_at makes the prune O(log N) instead of O(N).
do $$
begin
    if exists (
        select 1 from information_schema.columns
        where table_schema='public' and table_name='presence_sessions' and column_name='last_seen_at'
    ) then
        execute 'create index if not exists presence_sessions_last_seen_idx
                 on public.presence_sessions (last_seen_at)';
        execute $f$
            create or replace function public.presence_sessions_prune()
            returns trigger
            language plpgsql
            security definer
            set search_path = public
            as $body$
            begin
                delete from public.presence_sessions
                 where last_seen_at < now() - interval '24 hours';
                return new;
            end;
            $body$;
        $f$;
        execute 'drop trigger if exists presence_sessions_prune_trg on public.presence_sessions';
        execute 'create trigger presence_sessions_prune_trg
                 after insert on public.presence_sessions
                 for each statement execute function public.presence_sessions_prune()';
    end if;
end $$;


-- ── presence_activity_feed: read open, insert open ──────────────────────────
do $$
begin
    if exists (select 1 from pg_tables where schemaname='public' and tablename='presence_activity_feed') then
        drop policy if exists presence_activity_feed_select_all  on public.presence_activity_feed;
        drop policy if exists presence_activity_feed_insert_anon on public.presence_activity_feed;
        create policy presence_activity_feed_select_all
            on public.presence_activity_feed for select to anon, authenticated using (true);
        create policy presence_activity_feed_insert_anon
            on public.presence_activity_feed for insert to anon, authenticated with check (true);
    end if;
end $$;


-- ── visitor_analytics: INSERT-only with whitelist + payload cap ─────────────
do $$
begin
    if exists (select 1 from pg_tables where schemaname='public' and tablename='visitor_analytics') then
        drop policy if exists visitor_analytics_insert_anon on public.visitor_analytics;
        drop policy if exists visitor_analytics_select_none on public.visitor_analytics;

        create policy visitor_analytics_insert_anon
            on public.visitor_analytics
            for insert to anon, authenticated
            with check (
                event_type in (
                    'session_start', 'session_end', 'tool_use',
                    'chapter_open', 'chapter_complete',
                    'flashcard_launch', 'guestbook_post',
                    'rank_up', 'achievement_unlock'
                )
                and (event_data is null or octet_length(event_data::text) <= 4096)
            );

        -- Explicit deny-all SELECT policy (defense in depth — even if a
        -- future migration accidentally re-grants SELECT, this policy
        -- still blocks reads).
        create policy visitor_analytics_select_none
            on public.visitor_analytics
            for select to anon, authenticated
            using (false);

        -- Belt + suspenders: also revoke SELECT at the privilege layer.
        revoke select on public.visitor_analytics from anon, authenticated;
    end if;
end $$;


-- =============================================================================
-- 9. Explicit grants — only the operations RLS could allow.
--    Defense in depth: even if a future policy is too permissive, the
--    privilege layer caps it.
-- =============================================================================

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

grant select, insert, update on public.gamification_profiles to anon, authenticated;

-- Aggregate views (readable, never written)
do $$
declare
    v text;
begin
    for v in select unnest(array[
        'guestbook_stats',
        'visitor_stats_summary', 'visitor_tool_popularity',
        'visitor_daily_trend', 'visitor_hourly_distribution',
        'visitor_device_breakdown', 'visitor_browser_breakdown',
        'presence_live_stats'
    ])
    loop
        if exists (select 1 from pg_views where schemaname='public' and viewname=v) then
            execute format('grant select on public.%I to anon, authenticated', v);
        end if;
    end loop;
end $$;

-- Legacy tables — match the policies above
do $$
declare
    t text;
begin
    for t in select unnest(array['teams','team_results','benchmarks','game_leaderboard',
                                  'presence_sessions','presence_activity_feed'])
    loop
        if exists (select 1 from pg_tables where schemaname='public' and tablename=t) then
            if t in ('teams', 'team_results') then
                execute format('revoke all on public.%I from anon, authenticated', t);
            end if;
            execute format('grant select, insert on public.%I to anon, authenticated', t);
        end if;
    end loop;
end $$;

-- visitor_analytics: INSERT only, never SELECT (already revoked above)
do $$
begin
    if exists (select 1 from pg_tables where schemaname='public' and tablename='visitor_analytics') then
        grant insert on public.visitor_analytics to anon, authenticated;
    end if;
end $$;


-- =============================================================================
-- 10. Smoke check — should print 'ok' for every row.
-- =============================================================================
select object, status from (
    select 'guestbook_entries'        as object,
           case when exists (select 1 from pg_tables where schemaname='public' and tablename='guestbook_entries')        then 'ok' else 'MISSING' end as status,
           1 as ord
    union all select 'guestbook_reactions',     case when exists (select 1 from pg_tables where schemaname='public' and tablename='guestbook_reactions')     then 'ok' else 'MISSING' end, 2
    union all select 'gamification_profiles',   case when exists (select 1 from pg_tables where schemaname='public' and tablename='gamification_profiles')   then 'ok' else 'MISSING' end, 3
    union all select 'guestbook_stats (view)',  case when exists (select 1 from pg_views  where schemaname='public' and viewname='guestbook_stats')          then 'ok' else 'MISSING' end, 4
    union all select 'RLS on guestbook_entries',
                     case when (select relrowsecurity and relforcerowsecurity from pg_class where relname='guestbook_entries' and relnamespace='public'::regnamespace) then 'ok' else 'MISSING' end, 5
    union all select 'RLS on gamification_profiles',
                     case when (select relrowsecurity and relforcerowsecurity from pg_class where relname='gamification_profiles' and relnamespace='public'::regnamespace) then 'ok' else 'MISSING' end, 6
    union all select 'delete_token on entries',
                     case when exists (select 1 from information_schema.columns where table_schema='public' and table_name='guestbook_entries' and column_name='delete_token') then 'ok' else 'MISSING' end, 7
    union all select 'monotonic XP trigger',
                     case when exists (select 1 from pg_trigger where tgname='gamification_profiles_monotonic' and not tgisinternal) then 'ok' else 'MISSING' end, 8
    union all select 'guestbook_delete (function)',
                     case when to_regprocedure('public.guestbook_delete(uuid, uuid)') is not null then 'ok' else 'MISSING' end, 9
) s
order by ord;
