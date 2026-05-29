-- Supabase schema snapshot for project qbgfduhsgrdfonxpqywu ("The Bilingual Executive Toolkit")
-- Generated 2026-05-29 21:29:40 UTC via the Supabase Management API (token-based introspection).
-- Content-equivalent to `pg_dump --schema-only` for the public schema.
-- This is the authoritative schema reference (supersedes the stale supabase-setup.sql).
-- NOTE: not registered as a formal CLI migration baseline; run `supabase db pull` (needs Docker)
--       if you want it recorded in supabase/migrations as an applied baseline.

set check_function_bodies = false;


-- ======================================================================
-- EXTENSIONS
-- ======================================================================

create extension if not exists pg_stat_statements with schema extensions;
create extension if not exists pg_trgm with schema public;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists supabase_vault with schema vault;
create extension if not exists "uuid-ossp" with schema extensions;

-- ======================================================================
-- SEQUENCES
-- ======================================================================

create sequence if not exists public.benchmarks_id_seq;
create sequence if not exists public.game_leaderboard_id_seq;

-- ======================================================================
-- FUNCTIONS
-- ======================================================================

CREATE OR REPLACE FUNCTION public.cleanup_old_analytics()
 RETURNS void
 LANGUAGE plpgsql
AS $function$
BEGIN
    DELETE FROM visitor_analytics WHERE created_at < now() - interval '90 days';
END;
$function$;
CREATE OR REPLACE FUNCTION public.cleanup_stale_presence()
 RETURNS void
 LANGUAGE plpgsql
AS $function$
BEGIN
    UPDATE presence_sessions
    SET status = 'offline'
    WHERE last_heartbeat < now() - interval '3 minutes'
      AND status != 'offline';

    DELETE FROM presence_activity_feed
    WHERE created_at < now() - interval '48 hours';
END;
$function$;
CREATE OR REPLACE FUNCTION public.gamification_enforce_monotonic()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
    if new.xp < old.xp then
        raise exception 'xp cannot decrease (% → %)', old.xp, new.xp
            using errcode = '23514';  -- check_violation
    end if;
    if new.rank < old.rank then
        raise exception 'rank cannot decrease (% → %)', old.rank, new.rank
            using errcode = '23514';
    end if;
    -- Streak can reset to 0 (legit on a missed day) but never tampered to
    -- a value > old + 1 in a single update.
    if new.streak > old.streak + 1 then
        raise exception 'streak cannot jump (% → %)', old.streak, new.streak
            using errcode = '23514';
    end if;
    -- Achievements are append-only
    if jsonb_array_length(new.achievements) < jsonb_array_length(old.achievements) then
        raise exception 'achievements cannot shrink'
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
$function$;
CREATE OR REPLACE FUNCTION public.gin_extract_query_trgm(text, internal, smallint, internal, internal, internal, internal)
 RETURNS internal
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$gin_extract_query_trgm$function$;
CREATE OR REPLACE FUNCTION public.gin_extract_value_trgm(text, internal)
 RETURNS internal
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$gin_extract_value_trgm$function$;
CREATE OR REPLACE FUNCTION public.gin_trgm_consistent(internal, smallint, text, integer, internal, internal, internal, internal)
 RETURNS boolean
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$gin_trgm_consistent$function$;
CREATE OR REPLACE FUNCTION public.gin_trgm_triconsistent(internal, smallint, text, integer, internal, internal, internal)
 RETURNS "char"
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$gin_trgm_triconsistent$function$;
CREATE OR REPLACE FUNCTION public.gtrgm_compress(internal)
 RETURNS internal
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$gtrgm_compress$function$;
CREATE OR REPLACE FUNCTION public.gtrgm_consistent(internal, text, smallint, oid, internal)
 RETURNS boolean
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$gtrgm_consistent$function$;
CREATE OR REPLACE FUNCTION public.gtrgm_decompress(internal)
 RETURNS internal
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$gtrgm_decompress$function$;
CREATE OR REPLACE FUNCTION public.gtrgm_distance(internal, text, smallint, oid, internal)
 RETURNS double precision
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$gtrgm_distance$function$;
CREATE OR REPLACE FUNCTION public.gtrgm_in(cstring)
 RETURNS gtrgm
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$gtrgm_in$function$;
CREATE OR REPLACE FUNCTION public.gtrgm_options(internal)
 RETURNS void
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE
AS '$libdir/pg_trgm', $function$gtrgm_options$function$;
CREATE OR REPLACE FUNCTION public.gtrgm_out(gtrgm)
 RETURNS cstring
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$gtrgm_out$function$;
CREATE OR REPLACE FUNCTION public.gtrgm_penalty(internal, internal, internal)
 RETURNS internal
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$gtrgm_penalty$function$;
CREATE OR REPLACE FUNCTION public.gtrgm_picksplit(internal, internal)
 RETURNS internal
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$gtrgm_picksplit$function$;
CREATE OR REPLACE FUNCTION public.gtrgm_same(gtrgm, gtrgm, internal)
 RETURNS internal
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$gtrgm_same$function$;
CREATE OR REPLACE FUNCTION public.gtrgm_union(internal, internal)
 RETURNS gtrgm
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$gtrgm_union$function$;
CREATE OR REPLACE FUNCTION public.guestbook_block_nested_replies()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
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
$function$;
CREATE OR REPLACE FUNCTION public.guestbook_rate_limit()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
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
$function$;
CREATE OR REPLACE FUNCTION public.reactions_rate_limit()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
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
$function$;
CREATE OR REPLACE FUNCTION public.set_limit(real)
 RETURNS real
 LANGUAGE c
 STRICT
AS '$libdir/pg_trgm', $function$set_limit$function$;
CREATE OR REPLACE FUNCTION public.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
    new.updated_at := now();
    return new;
end;
$function$;
CREATE OR REPLACE FUNCTION public.show_limit()
 RETURNS real
 LANGUAGE c
 STABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$show_limit$function$;
CREATE OR REPLACE FUNCTION public.show_trgm(text)
 RETURNS text[]
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$show_trgm$function$;
CREATE OR REPLACE FUNCTION public.similarity(text, text)
 RETURNS real
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$similarity$function$;
CREATE OR REPLACE FUNCTION public.similarity_dist(text, text)
 RETURNS real
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$similarity_dist$function$;
CREATE OR REPLACE FUNCTION public.similarity_op(text, text)
 RETURNS boolean
 LANGUAGE c
 STABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$similarity_op$function$;
CREATE OR REPLACE FUNCTION public.strict_word_similarity(text, text)
 RETURNS real
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$strict_word_similarity$function$;
CREATE OR REPLACE FUNCTION public.strict_word_similarity_commutator_op(text, text)
 RETURNS boolean
 LANGUAGE c
 STABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$strict_word_similarity_commutator_op$function$;
CREATE OR REPLACE FUNCTION public.strict_word_similarity_dist_commutator_op(text, text)
 RETURNS real
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$strict_word_similarity_dist_commutator_op$function$;
CREATE OR REPLACE FUNCTION public.strict_word_similarity_dist_op(text, text)
 RETURNS real
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$strict_word_similarity_dist_op$function$;
CREATE OR REPLACE FUNCTION public.strict_word_similarity_op(text, text)
 RETURNS boolean
 LANGUAGE c
 STABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$strict_word_similarity_op$function$;
CREATE OR REPLACE FUNCTION public.word_similarity(text, text)
 RETURNS real
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$word_similarity$function$;
CREATE OR REPLACE FUNCTION public.word_similarity_commutator_op(text, text)
 RETURNS boolean
 LANGUAGE c
 STABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$word_similarity_commutator_op$function$;
CREATE OR REPLACE FUNCTION public.word_similarity_dist_commutator_op(text, text)
 RETURNS real
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$word_similarity_dist_commutator_op$function$;
CREATE OR REPLACE FUNCTION public.word_similarity_dist_op(text, text)
 RETURNS real
 LANGUAGE c
 IMMUTABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$word_similarity_dist_op$function$;
CREATE OR REPLACE FUNCTION public.word_similarity_op(text, text)
 RETURNS boolean
 LANGUAGE c
 STABLE PARALLEL SAFE STRICT
AS '$libdir/pg_trgm', $function$word_similarity_op$function$;

-- ======================================================================
-- TABLES
-- ======================================================================

create table if not exists public.benchmarks (
  id bigint not null,
  created_at timestamp with time zone not null default timezone('utc'::text, now()),
  score numeric,
  role text,
  industry text
);
create table if not exists public.game_leaderboard (
  id bigint not null,
  player_name text not null,
  score integer not null,
  hp_remaining integer not null,
  created_at timestamp with time zone not null default timezone('utc'::text, now())
);
create table if not exists public.gamification_profiles (
  user_id text not null,
  display_name text not null default 'Executive'::text,
  xp integer not null default 0,
  rank integer not null default 0,
  prestige integer not null default 0,
  streak integer not null default 0,
  achievements jsonb not null default '[]'::jsonb,
  stats jsonb not null default '{}'::jsonb,
  activity_heatmap jsonb not null default '{}'::jsonb,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);
create table if not exists public.guestbook_entries (
  id uuid not null default gen_random_uuid(),
  user_id text not null,
  display_name text not null default 'Executive'::text,
  avatar_color text,
  rank_title text,
  message text not null,
  sentiment text,
  parent_id uuid,
  device_type text,
  is_pinned boolean not null default false,
  delete_token uuid not null default gen_random_uuid(),
  created_at timestamp with time zone not null default now()
);
create table if not exists public.guestbook_reactions (
  id uuid not null default gen_random_uuid(),
  entry_id uuid not null,
  user_id text not null,
  emoji text not null,
  created_at timestamp with time zone default now(),
  delete_token uuid not null default gen_random_uuid()
);
create table if not exists public.presence_activity_feed (
  id uuid not null default gen_random_uuid(),
  user_id text not null,
  display_name text default 'Executive'::text,
  event_type text not null,
  event_data jsonb default '{}'::jsonb,
  created_at timestamp with time zone default now()
);
create table if not exists public.presence_sessions (
  id uuid not null default gen_random_uuid(),
  user_id text not null,
  display_name text default 'Executive'::text,
  status text default 'online'::text,
  current_tool text,
  current_group text default 'radar'::text,
  rank_title text default 'Intern'::text,
  rank_hex text default '#94a3b8'::text,
  xp integer default 0,
  prestige integer default 0,
  device_type text default 'desktop'::text,
  browser text,
  country_code text,
  session_start timestamp with time zone default now(),
  last_heartbeat timestamp with time zone default now(),
  last_action text,
  last_action_at timestamp with time zone default now(),
  is_typing boolean default false,
  focus_duration_mins integer default 0,
  pages_visited integer default 0,
  actions_count integer default 0
);
create table if not exists public.team_results (
  id uuid not null default gen_random_uuid(),
  created_at timestamp with time zone default now(),
  team_id uuid,
  role text,
  scores jsonb not null,
  total_score integer
);
create table if not exists public.teams (
  id uuid not null default gen_random_uuid(),
  created_at timestamp with time zone default now(),
  name text not null,
  join_code text not null
);
create table if not exists public.visitor_analytics (
  id uuid not null default gen_random_uuid(),
  user_id text not null,
  session_id text not null,
  event_type text not null,
  event_data jsonb default '{}'::jsonb,
  device_type text default 'desktop'::text,
  browser text,
  screen_width integer,
  created_at timestamp with time zone default now()
);

-- ======================================================================
-- CONSTRAINTS (primary key, unique, check, foreign key)
-- ======================================================================

alter table public.benchmarks add constraint benchmarks_pkey PRIMARY KEY (id);
alter table public.game_leaderboard add constraint game_leaderboard_pkey PRIMARY KEY (id);
alter table public.gamification_profiles add constraint gamification_profiles_pkey PRIMARY KEY (user_id);
alter table public.guestbook_entries add constraint guestbook_entries_pkey PRIMARY KEY (id);
alter table public.guestbook_reactions add constraint guestbook_reactions_pkey PRIMARY KEY (id);
alter table public.presence_activity_feed add constraint presence_activity_feed_pkey PRIMARY KEY (id);
alter table public.presence_sessions add constraint presence_sessions_pkey PRIMARY KEY (id);
alter table public.team_results add constraint team_results_pkey PRIMARY KEY (id);
alter table public.teams add constraint teams_pkey PRIMARY KEY (id);
alter table public.visitor_analytics add constraint visitor_analytics_pkey PRIMARY KEY (id);
alter table public.guestbook_reactions add constraint guestbook_reactions_entry_id_user_id_emoji_key UNIQUE (entry_id, user_id, emoji);
alter table public.teams add constraint teams_join_code_key UNIQUE (join_code);
alter table public.gamification_profiles add constraint gamification_profiles_display_name_check CHECK (((length(display_name) >= 1) AND (length(display_name) <= 40)));
alter table public.gamification_profiles add constraint gamification_profiles_prestige_check CHECK (((prestige >= 0) AND (prestige <= 100)));
alter table public.gamification_profiles add constraint gamification_profiles_rank_check CHECK (((rank >= 0) AND (rank <= 100)));
alter table public.gamification_profiles add constraint gamification_profiles_streak_check CHECK (((streak >= 0) AND (streak <= 10000)));
alter table public.gamification_profiles add constraint gamification_profiles_user_id_check CHECK (((length(user_id) >= 1) AND (length(user_id) <= 80)));
alter table public.gamification_profiles add constraint gamification_profiles_xp_check CHECK (((xp >= 0) AND (xp <= 10000000)));
alter table public.guestbook_entries add constraint guestbook_entries_avatar_color_check CHECK ((avatar_color ~* '^#[0-9a-f]{3,8}$'::text));
alter table public.guestbook_entries add constraint guestbook_entries_device_type_check CHECK ((device_type = ANY (ARRAY['desktop'::text, 'tablet'::text, 'mobile'::text])));
alter table public.guestbook_entries add constraint guestbook_entries_display_name_check CHECK (((length(display_name) >= 1) AND (length(display_name) <= 40)));
alter table public.guestbook_entries add constraint guestbook_entries_message_check CHECK ((((length(message) >= 1) AND (length(message) <= 500)) AND (length(TRIM(BOTH FROM message)) > 0)));
alter table public.guestbook_entries add constraint guestbook_entries_rank_title_check CHECK ((length(rank_title) <= 40));
alter table public.guestbook_entries add constraint guestbook_entries_sentiment_check CHECK ((sentiment = ANY (ARRAY['positive'::text, 'neutral'::text, 'negative'::text])));
alter table public.guestbook_entries add constraint guestbook_entries_user_id_check CHECK (((length(user_id) >= 1) AND (length(user_id) <= 80)));
alter table public.guestbook_reactions add constraint guestbook_reactions_emoji_check CHECK ((emoji = ANY (ARRAY['fire'::text, 'heart'::text, 'thumbsup'::text, 'clap'::text, 'rocket'::text, 'lightbulb'::text])));
alter table public.presence_activity_feed add constraint presence_activity_feed_event_type_check CHECK ((event_type = ANY (ARRAY['join'::text, 'leave'::text, 'tool_switch'::text, 'rank_up'::text, 'achievement'::text, 'prestige'::text, 'milestone'::text, 'streak'::text])));
alter table public.presence_sessions add constraint presence_sessions_status_check CHECK ((status = ANY (ARRAY['online'::text, 'idle'::text, 'busy'::text, 'dnd'::text, 'offline'::text])));
alter table public.visitor_analytics add constraint visitor_analytics_event_type_check CHECK ((event_type = ANY (ARRAY['session_start'::text, 'session_end'::text, 'tool_use'::text, 'page_view'::text])));
alter table public.guestbook_entries add constraint guestbook_entries_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES guestbook_entries(id) ON DELETE CASCADE;
alter table public.team_results add constraint team_results_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE;

-- ======================================================================
-- INDEXES
-- ======================================================================

CREATE INDEX gamification_profiles_xp_idx ON public.gamification_profiles USING btree (xp DESC);
CREATE INDEX guestbook_entries_parent_idx ON public.guestbook_entries USING btree (parent_id, created_at) WHERE (parent_id IS NOT NULL);
CREATE INDEX guestbook_entries_top_newest_idx ON public.guestbook_entries USING btree (is_pinned DESC, created_at DESC) WHERE (parent_id IS NULL);
CREATE INDEX guestbook_entries_user_idx ON public.guestbook_entries USING btree (user_id, created_at DESC);
CREATE INDEX guestbook_reactions_entry_idx ON public.guestbook_reactions USING btree (entry_id);
CREATE INDEX idx_activity_created ON public.presence_activity_feed USING btree (created_at DESC);
CREATE INDEX idx_activity_type ON public.presence_activity_feed USING btree (event_type, created_at DESC);
CREATE INDEX idx_analytics_created ON public.visitor_analytics USING btree (created_at DESC);
CREATE INDEX idx_analytics_event ON public.visitor_analytics USING btree (event_type, created_at DESC);
CREATE INDEX idx_analytics_session ON public.visitor_analytics USING btree (session_id);
CREATE INDEX idx_analytics_user ON public.visitor_analytics USING btree (user_id);
CREATE INDEX idx_presence_active ON public.presence_sessions USING btree (status, last_heartbeat DESC) WHERE (status <> 'offline'::text);
CREATE INDEX idx_presence_heartbeat ON public.presence_sessions USING btree (last_heartbeat DESC);
CREATE INDEX idx_presence_status ON public.presence_sessions USING btree (status);
CREATE INDEX idx_presence_user ON public.presence_sessions USING btree (user_id);
CREATE INDEX idx_reactions_entry ON public.guestbook_reactions USING btree (entry_id);

-- ======================================================================
-- VIEWS
-- ======================================================================

create or replace view public.presence_live_stats as  SELECT count(*) FILTER (WHERE ((status = 'online'::text) AND (last_heartbeat > (now() - '00:02:00'::interval)))) AS online_count,
    count(*) FILTER (WHERE ((status = 'idle'::text) AND (last_heartbeat > (now() - '00:05:00'::interval)))) AS idle_count,
    count(*) FILTER (WHERE ((status = 'busy'::text) AND (last_heartbeat > (now() - '00:02:00'::interval)))) AS busy_count,
    count(*) FILTER (WHERE (last_heartbeat > (now() - '24:00:00'::interval))) AS daily_unique,
    mode() WITHIN GROUP (ORDER BY current_tool) FILTER (WHERE ((status = 'online'::text) AND (current_tool IS NOT NULL))) AS most_popular_tool,
    mode() WITHIN GROUP (ORDER BY current_group) FILTER (WHERE (status = 'online'::text)) AS most_popular_group,
    max(xp) FILTER (WHERE (status = 'online'::text)) AS top_online_xp,
    (avg(focus_duration_mins) FILTER (WHERE (status = 'online'::text)))::integer AS avg_focus_mins
   FROM presence_sessions
  WHERE (last_heartbeat > (now() - '24:00:00'::interval));
create or replace view public.visitor_stats_summary as  SELECT count(DISTINCT user_id) AS total_unique_visitors,
    count(DISTINCT user_id) FILTER (WHERE (created_at >= CURRENT_DATE)) AS today_visitors,
    count(DISTINCT user_id) FILTER (WHERE (created_at >= date_trunc('week'::text, (CURRENT_DATE)::timestamp with time zone))) AS week_visitors,
    count(DISTINCT user_id) FILTER (WHERE (created_at >= date_trunc('month'::text, (CURRENT_DATE)::timestamp with time zone))) AS month_visitors,
    count(*) FILTER (WHERE (event_type = 'tool_use'::text)) AS total_tool_uses,
    count(*) FILTER (WHERE (event_type = 'page_view'::text)) AS total_page_views,
    count(DISTINCT session_id) AS total_sessions
   FROM visitor_analytics;
create or replace view public.visitor_tool_popularity as  SELECT (event_data ->> 'tool_id'::text) AS tool_id,
    (event_data ->> 'tool_label'::text) AS tool_label,
    count(*) AS use_count,
    count(DISTINCT user_id) AS unique_users
   FROM visitor_analytics
  WHERE ((event_type = 'tool_use'::text) AND ((event_data ->> 'tool_id'::text) IS NOT NULL))
  GROUP BY (event_data ->> 'tool_id'::text), (event_data ->> 'tool_label'::text)
  ORDER BY (count(*)) DESC
 LIMIT 15;
create or replace view public.visitor_daily_trend as  SELECT (d.d)::date AS day,
    count(DISTINCT va.user_id) AS visitors,
    count(DISTINCT va.session_id) AS sessions,
    count(*) FILTER (WHERE (va.event_type = 'tool_use'::text)) AS tool_uses
   FROM (generate_series((CURRENT_DATE - '29 days'::interval), (CURRENT_DATE)::timestamp without time zone, '1 day'::interval) d(d)
     LEFT JOIN visitor_analytics va ON (((va.created_at)::date = (d.d)::date)))
  GROUP BY ((d.d)::date)
  ORDER BY ((d.d)::date);
create or replace view public.visitor_hourly_distribution as  SELECT EXTRACT(hour FROM created_at) AS hour,
    count(*) AS event_count,
    count(DISTINCT user_id) AS unique_users
   FROM visitor_analytics
  WHERE (created_at >= (CURRENT_DATE - '30 days'::interval))
  GROUP BY (EXTRACT(hour FROM created_at))
  ORDER BY (EXTRACT(hour FROM created_at));
create or replace view public.visitor_device_breakdown as  SELECT COALESCE(device_type, 'desktop'::text) AS device_type,
    count(DISTINCT user_id) AS unique_users,
    count(DISTINCT session_id) AS sessions
   FROM visitor_analytics
  WHERE (created_at >= (CURRENT_DATE - '30 days'::interval))
  GROUP BY COALESCE(device_type, 'desktop'::text);
create or replace view public.visitor_browser_breakdown as  SELECT COALESCE(browser, 'Unknown'::text) AS browser,
    count(DISTINCT user_id) AS unique_users
   FROM visitor_analytics
  WHERE (created_at >= (CURRENT_DATE - '30 days'::interval))
  GROUP BY COALESCE(browser, 'Unknown'::text)
  ORDER BY (count(DISTINCT user_id)) DESC;
create or replace view public.guestbook_stats as  SELECT count(*) AS total_entries,
    count(DISTINCT user_id) AS unique_authors,
    count(*) FILTER (WHERE (parent_id IS NULL)) AS top_level_count,
    count(*) FILTER (WHERE (parent_id IS NOT NULL)) AS reply_count,
    count(*) FILTER (WHERE (sentiment = 'positive'::text)) AS positive_count,
    count(*) FILTER (WHERE (sentiment = 'neutral'::text)) AS neutral_count,
    count(*) FILTER (WHERE (sentiment = 'negative'::text)) AS negative_count,
    max(created_at) AS last_post_at
   FROM guestbook_entries;

-- ======================================================================
-- TRIGGERS
-- ======================================================================

CREATE TRIGGER gamification_profiles_monotonic BEFORE UPDATE ON public.gamification_profiles FOR EACH ROW EXECUTE FUNCTION gamification_enforce_monotonic();
CREATE TRIGGER gamification_profiles_set_updated_at BEFORE UPDATE ON public.gamification_profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER guestbook_entries_block_nested BEFORE INSERT ON public.guestbook_entries FOR EACH ROW EXECUTE FUNCTION guestbook_block_nested_replies();
CREATE TRIGGER guestbook_entries_rate_limit BEFORE INSERT ON public.guestbook_entries FOR EACH ROW EXECUTE FUNCTION guestbook_rate_limit();
CREATE TRIGGER guestbook_reactions_rate_limit BEFORE INSERT ON public.guestbook_reactions FOR EACH ROW EXECUTE FUNCTION reactions_rate_limit();

-- ======================================================================
-- ROW LEVEL SECURITY
-- ======================================================================

alter table public.benchmarks enable row level security;
alter table public.game_leaderboard enable row level security;
alter table public.gamification_profiles enable row level security;
alter table public.guestbook_entries enable row level security;
alter table public.guestbook_reactions enable row level security;
alter table public.presence_activity_feed enable row level security;
alter table public.presence_sessions enable row level security;
alter table public.team_results enable row level security;
alter table public.teams enable row level security;
alter table public.visitor_analytics enable row level security;

-- ======================================================================
-- POLICIES
-- ======================================================================

create policy "Public Insert" on public.benchmarks as permissive for insert to public with check (true);
create policy "Public Read" on public.benchmarks as permissive for select to public using (true);
create policy benchmarks_insert_anon on public.benchmarks as permissive for insert to anon, authenticated with check (true);
create policy benchmarks_select_all on public.benchmarks as permissive for select to anon, authenticated using (true);
create policy "Public Insert" on public.game_leaderboard as permissive for insert to public with check (true);
create policy "Public Read" on public.game_leaderboard as permissive for select to public using (true);
create policy game_leaderboard_insert_anon on public.game_leaderboard as permissive for insert to anon, authenticated with check (true);
create policy game_leaderboard_select_all on public.game_leaderboard as permissive for select to anon, authenticated using (true);
create policy gamification_profiles_insert_anon on public.gamification_profiles as permissive for insert to anon, authenticated with check ((((xp >= 0) AND (xp <= 10000000)) AND ((rank >= 0) AND (rank <= 100)) AND ((prestige >= 0) AND (prestige <= 100)) AND ((streak >= 0) AND (streak <= 10000)) AND ((length(display_name) >= 1) AND (length(display_name) <= 40))));
create policy gamification_profiles_select_all on public.gamification_profiles as permissive for select to anon, authenticated using (true);
create policy gamification_profiles_update_anon on public.gamification_profiles as permissive for update to anon, authenticated using (true) with check ((((xp >= 0) AND (xp <= 10000000)) AND ((rank >= 0) AND (rank <= 100)) AND ((prestige >= 0) AND (prestige <= 100)) AND ((streak >= 0) AND (streak <= 10000))));
create policy guestbook_entries_delete_with_token on public.guestbook_entries as permissive for delete to anon, authenticated using ((delete_token IS NOT NULL));
create policy guestbook_entries_insert_anon on public.guestbook_entries as permissive for insert to anon, authenticated with check ((((length(message) >= 1) AND (length(message) <= 500)) AND (length(TRIM(BOTH FROM message)) > 0) AND ((length(user_id) >= 1) AND (length(user_id) <= 80)) AND ((length(display_name) >= 1) AND (length(display_name) <= 40)) AND (delete_token IS NULL) AND (is_pinned = false)));
create policy guestbook_entries_select_all on public.guestbook_entries as permissive for select to anon, authenticated using (true);
create policy "Anyone can delete own reactions" on public.guestbook_reactions as permissive for delete to public using (true);
create policy "Anyone can insert reactions" on public.guestbook_reactions as permissive for insert to public with check (true);
create policy "Anyone can read reactions" on public.guestbook_reactions as permissive for select to public using (true);
create policy guestbook_reactions_delete_with_token on public.guestbook_reactions as permissive for delete to anon, authenticated using ((delete_token IS NOT NULL));
create policy guestbook_reactions_insert_anon on public.guestbook_reactions as permissive for insert to anon, authenticated with check ((((length(user_id) >= 1) AND (length(user_id) <= 80)) AND ((length(emoji) >= 1) AND (length(emoji) <= 8)) AND (delete_token IS NULL)));
create policy guestbook_reactions_select_all on public.guestbook_reactions as permissive for select to anon, authenticated using (true);
create policy "Anyone can insert activity" on public.presence_activity_feed as permissive for insert to public with check (true);
create policy "Anyone can read activity feed" on public.presence_activity_feed as permissive for select to public using (true);
create policy presence_activity_feed_insert_anon on public.presence_activity_feed as permissive for insert to anon, authenticated with check (true);
create policy presence_activity_feed_select_all on public.presence_activity_feed as permissive for select to anon, authenticated using (true);
create policy "Anyone can delete own presence" on public.presence_sessions as permissive for delete to public using (true);
create policy "Anyone can insert presence" on public.presence_sessions as permissive for insert to public with check (true);
create policy "Anyone can read presence" on public.presence_sessions as permissive for select to public using (true);
create policy "Anyone can update presence" on public.presence_sessions as permissive for update to public using (true);
create policy presence_sessions_insert_anon on public.presence_sessions as permissive for insert to anon, authenticated with check (true);
create policy presence_sessions_select_all on public.presence_sessions as permissive for select to anon, authenticated using (true);
create policy presence_sessions_update_anon on public.presence_sessions as permissive for update to anon, authenticated using (true) with check (true);
create policy "Public results access" on public.team_results as permissive for all to public using (true) with check (true);
create policy team_results_insert_anon on public.team_results as permissive for insert to anon, authenticated with check (true);
create policy team_results_select_all on public.team_results as permissive for select to anon, authenticated using (true);
create policy "Public teams access" on public.teams as permissive for all to public using (true) with check (true);
create policy teams_insert_anon on public.teams as permissive for insert to anon, authenticated with check (true);
create policy teams_select_all on public.teams as permissive for select to anon, authenticated using (true);
create policy "Anyone can insert analytics" on public.visitor_analytics as permissive for insert to public with check (true);
create policy "Anyone can read analytics" on public.visitor_analytics as permissive for select to public using (true);
create policy visitor_analytics_insert_anon on public.visitor_analytics as permissive for insert to anon, authenticated with check (((event_type = ANY (ARRAY['session_start'::text, 'session_end'::text, 'tool_use'::text, 'chapter_open'::text, 'chapter_complete'::text, 'flashcard_launch'::text, 'guestbook_post'::text, 'rank_up'::text, 'achievement_unlock'::text])) AND ((event_data IS NULL) OR (octet_length((event_data)::text) <= 4096))));
