


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pg_trgm" WITH SCHEMA "public";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE OR REPLACE FUNCTION "public"."cleanup_old_analytics"() RETURNS "void"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    DELETE FROM visitor_analytics WHERE created_at < now() - interval '90 days';
END;
$$;


ALTER FUNCTION "public"."cleanup_old_analytics"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cleanup_stale_presence"() RETURNS "void"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
    UPDATE presence_sessions
    SET status = 'offline'
    WHERE last_heartbeat < now() - interval '3 minutes'
      AND status != 'offline';

    DELETE FROM presence_activity_feed
    WHERE created_at < now() - interval '48 hours';
END;
$$;


ALTER FUNCTION "public"."cleanup_stale_presence"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."gamification_enforce_monotonic"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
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
$$;


ALTER FUNCTION "public"."gamification_enforce_monotonic"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."guestbook_block_nested_replies"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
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


ALTER FUNCTION "public"."guestbook_block_nested_replies"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."guestbook_rate_limit"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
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


ALTER FUNCTION "public"."guestbook_rate_limit"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."reactions_rate_limit"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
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


ALTER FUNCTION "public"."reactions_rate_limit"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
    new.updated_at := now();
    return new;
end;
$$;


ALTER FUNCTION "public"."set_updated_at"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."benchmarks" (
    "id" bigint NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL,
    "score" numeric,
    "role" "text",
    "industry" "text"
);

ALTER TABLE ONLY "public"."benchmarks" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."benchmarks" OWNER TO "postgres";


ALTER TABLE "public"."benchmarks" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."benchmarks_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."game_leaderboard" (
    "id" bigint NOT NULL,
    "player_name" "text" NOT NULL,
    "score" integer NOT NULL,
    "hp_remaining" integer NOT NULL,
    "created_at" timestamp with time zone DEFAULT "timezone"('utc'::"text", "now"()) NOT NULL
);

ALTER TABLE ONLY "public"."game_leaderboard" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."game_leaderboard" OWNER TO "postgres";


ALTER TABLE "public"."game_leaderboard" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."game_leaderboard_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."gamification_profiles" (
    "user_id" "text" NOT NULL,
    "display_name" "text" DEFAULT 'Executive'::"text" NOT NULL,
    "xp" integer DEFAULT 0 NOT NULL,
    "rank" integer DEFAULT 0 NOT NULL,
    "prestige" integer DEFAULT 0 NOT NULL,
    "streak" integer DEFAULT 0 NOT NULL,
    "achievements" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "stats" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "activity_heatmap" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "gamification_profiles_display_name_check" CHECK ((("length"("display_name") >= 1) AND ("length"("display_name") <= 40))),
    CONSTRAINT "gamification_profiles_prestige_check" CHECK ((("prestige" >= 0) AND ("prestige" <= 100))),
    CONSTRAINT "gamification_profiles_rank_check" CHECK ((("rank" >= 0) AND ("rank" <= 100))),
    CONSTRAINT "gamification_profiles_streak_check" CHECK ((("streak" >= 0) AND ("streak" <= 10000))),
    CONSTRAINT "gamification_profiles_user_id_check" CHECK ((("length"("user_id") >= 1) AND ("length"("user_id") <= 80))),
    CONSTRAINT "gamification_profiles_xp_check" CHECK ((("xp" >= 0) AND ("xp" <= 10000000)))
);

ALTER TABLE ONLY "public"."gamification_profiles" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."gamification_profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."guestbook_entries" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "text" NOT NULL,
    "display_name" "text" DEFAULT 'Executive'::"text" NOT NULL,
    "avatar_color" "text",
    "rank_title" "text",
    "message" "text" NOT NULL,
    "sentiment" "text",
    "parent_id" "uuid",
    "device_type" "text",
    "is_pinned" boolean DEFAULT false NOT NULL,
    "delete_token" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "guestbook_entries_avatar_color_check" CHECK (("avatar_color" ~* '^#[0-9a-f]{3,8}$'::"text")),
    CONSTRAINT "guestbook_entries_device_type_check" CHECK (("device_type" = ANY (ARRAY['desktop'::"text", 'tablet'::"text", 'mobile'::"text"]))),
    CONSTRAINT "guestbook_entries_display_name_check" CHECK ((("length"("display_name") >= 1) AND ("length"("display_name") <= 40))),
    CONSTRAINT "guestbook_entries_message_check" CHECK (((("length"("message") >= 1) AND ("length"("message") <= 500)) AND ("length"(TRIM(BOTH FROM "message")) > 0))),
    CONSTRAINT "guestbook_entries_rank_title_check" CHECK (("length"("rank_title") <= 40)),
    CONSTRAINT "guestbook_entries_sentiment_check" CHECK (("sentiment" = ANY (ARRAY['positive'::"text", 'neutral'::"text", 'negative'::"text"]))),
    CONSTRAINT "guestbook_entries_user_id_check" CHECK ((("length"("user_id") >= 1) AND ("length"("user_id") <= 80)))
);

ALTER TABLE ONLY "public"."guestbook_entries" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."guestbook_entries" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."guestbook_reactions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "entry_id" "uuid" NOT NULL,
    "user_id" "text" NOT NULL,
    "emoji" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "delete_token" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    CONSTRAINT "guestbook_reactions_emoji_check" CHECK (("emoji" = ANY (ARRAY['fire'::"text", 'heart'::"text", 'thumbsup'::"text", 'clap'::"text", 'rocket'::"text", 'lightbulb'::"text"])))
);

ALTER TABLE ONLY "public"."guestbook_reactions" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."guestbook_reactions" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."guestbook_stats" AS
 SELECT "count"(*) AS "total_entries",
    "count"(DISTINCT "user_id") AS "unique_authors",
    "count"(*) FILTER (WHERE ("parent_id" IS NULL)) AS "top_level_count",
    "count"(*) FILTER (WHERE ("parent_id" IS NOT NULL)) AS "reply_count",
    "count"(*) FILTER (WHERE ("sentiment" = 'positive'::"text")) AS "positive_count",
    "count"(*) FILTER (WHERE ("sentiment" = 'neutral'::"text")) AS "neutral_count",
    "count"(*) FILTER (WHERE ("sentiment" = 'negative'::"text")) AS "negative_count",
    "max"("created_at") AS "last_post_at"
   FROM "public"."guestbook_entries";


ALTER VIEW "public"."guestbook_stats" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."presence_activity_feed" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "text" NOT NULL,
    "display_name" "text" DEFAULT 'Executive'::"text",
    "event_type" "text" NOT NULL,
    "event_data" "jsonb" DEFAULT '{}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "presence_activity_feed_event_type_check" CHECK (("event_type" = ANY (ARRAY['join'::"text", 'leave'::"text", 'tool_switch'::"text", 'rank_up'::"text", 'achievement'::"text", 'prestige'::"text", 'milestone'::"text", 'streak'::"text"])))
);

ALTER TABLE ONLY "public"."presence_activity_feed" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."presence_activity_feed" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."presence_sessions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "text" NOT NULL,
    "display_name" "text" DEFAULT 'Executive'::"text",
    "status" "text" DEFAULT 'online'::"text",
    "current_tool" "text",
    "current_group" "text" DEFAULT 'radar'::"text",
    "rank_title" "text" DEFAULT 'Intern'::"text",
    "rank_hex" "text" DEFAULT '#94a3b8'::"text",
    "xp" integer DEFAULT 0,
    "prestige" integer DEFAULT 0,
    "device_type" "text" DEFAULT 'desktop'::"text",
    "browser" "text",
    "country_code" "text",
    "session_start" timestamp with time zone DEFAULT "now"(),
    "last_heartbeat" timestamp with time zone DEFAULT "now"(),
    "last_action" "text",
    "last_action_at" timestamp with time zone DEFAULT "now"(),
    "is_typing" boolean DEFAULT false,
    "focus_duration_mins" integer DEFAULT 0,
    "pages_visited" integer DEFAULT 0,
    "actions_count" integer DEFAULT 0,
    CONSTRAINT "presence_sessions_status_check" CHECK (("status" = ANY (ARRAY['online'::"text", 'idle'::"text", 'busy'::"text", 'dnd'::"text", 'offline'::"text"])))
);

ALTER TABLE ONLY "public"."presence_sessions" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."presence_sessions" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."presence_live_stats" AS
 SELECT "count"(*) FILTER (WHERE (("status" = 'online'::"text") AND ("last_heartbeat" > ("now"() - '00:02:00'::interval)))) AS "online_count",
    "count"(*) FILTER (WHERE (("status" = 'idle'::"text") AND ("last_heartbeat" > ("now"() - '00:05:00'::interval)))) AS "idle_count",
    "count"(*) FILTER (WHERE (("status" = 'busy'::"text") AND ("last_heartbeat" > ("now"() - '00:02:00'::interval)))) AS "busy_count",
    "count"(*) FILTER (WHERE ("last_heartbeat" > ("now"() - '24:00:00'::interval))) AS "daily_unique",
    "mode"() WITHIN GROUP (ORDER BY "current_tool") FILTER (WHERE (("status" = 'online'::"text") AND ("current_tool" IS NOT NULL))) AS "most_popular_tool",
    "mode"() WITHIN GROUP (ORDER BY "current_group") FILTER (WHERE ("status" = 'online'::"text")) AS "most_popular_group",
    "max"("xp") FILTER (WHERE ("status" = 'online'::"text")) AS "top_online_xp",
    ("avg"("focus_duration_mins") FILTER (WHERE ("status" = 'online'::"text")))::integer AS "avg_focus_mins"
   FROM "public"."presence_sessions"
  WHERE ("last_heartbeat" > ("now"() - '24:00:00'::interval));


ALTER VIEW "public"."presence_live_stats" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."team_results" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "team_id" "uuid",
    "role" "text",
    "scores" "jsonb" NOT NULL,
    "total_score" integer
);

ALTER TABLE ONLY "public"."team_results" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."team_results" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."teams" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "name" "text" NOT NULL,
    "join_code" "text" NOT NULL
);

ALTER TABLE ONLY "public"."teams" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."teams" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."visitor_analytics" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "text" NOT NULL,
    "session_id" "text" NOT NULL,
    "event_type" "text" NOT NULL,
    "event_data" "jsonb" DEFAULT '{}'::"jsonb",
    "device_type" "text" DEFAULT 'desktop'::"text",
    "browser" "text",
    "screen_width" integer,
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "visitor_analytics_event_type_check" CHECK (("event_type" = ANY (ARRAY['session_start'::"text", 'session_end'::"text", 'tool_use'::"text", 'page_view'::"text"])))
);

ALTER TABLE ONLY "public"."visitor_analytics" FORCE ROW LEVEL SECURITY;


ALTER TABLE "public"."visitor_analytics" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."visitor_browser_breakdown" AS
 SELECT COALESCE("browser", 'Unknown'::"text") AS "browser",
    "count"(DISTINCT "user_id") AS "unique_users"
   FROM "public"."visitor_analytics"
  WHERE ("created_at" >= (CURRENT_DATE - '30 days'::interval))
  GROUP BY COALESCE("browser", 'Unknown'::"text")
  ORDER BY ("count"(DISTINCT "user_id")) DESC;


ALTER VIEW "public"."visitor_browser_breakdown" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."visitor_daily_trend" AS
 SELECT ("d"."d")::"date" AS "day",
    "count"(DISTINCT "va"."user_id") AS "visitors",
    "count"(DISTINCT "va"."session_id") AS "sessions",
    "count"(*) FILTER (WHERE ("va"."event_type" = 'tool_use'::"text")) AS "tool_uses"
   FROM ("generate_series"((CURRENT_DATE - '29 days'::interval), (CURRENT_DATE)::timestamp without time zone, '1 day'::interval) "d"("d")
     LEFT JOIN "public"."visitor_analytics" "va" ON ((("va"."created_at")::"date" = ("d"."d")::"date")))
  GROUP BY (("d"."d")::"date")
  ORDER BY (("d"."d")::"date");


ALTER VIEW "public"."visitor_daily_trend" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."visitor_device_breakdown" AS
 SELECT COALESCE("device_type", 'desktop'::"text") AS "device_type",
    "count"(DISTINCT "user_id") AS "unique_users",
    "count"(DISTINCT "session_id") AS "sessions"
   FROM "public"."visitor_analytics"
  WHERE ("created_at" >= (CURRENT_DATE - '30 days'::interval))
  GROUP BY COALESCE("device_type", 'desktop'::"text");


ALTER VIEW "public"."visitor_device_breakdown" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."visitor_hourly_distribution" AS
 SELECT EXTRACT(hour FROM "created_at") AS "hour",
    "count"(*) AS "event_count",
    "count"(DISTINCT "user_id") AS "unique_users"
   FROM "public"."visitor_analytics"
  WHERE ("created_at" >= (CURRENT_DATE - '30 days'::interval))
  GROUP BY (EXTRACT(hour FROM "created_at"))
  ORDER BY (EXTRACT(hour FROM "created_at"));


ALTER VIEW "public"."visitor_hourly_distribution" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."visitor_stats_summary" AS
 SELECT "count"(DISTINCT "user_id") AS "total_unique_visitors",
    "count"(DISTINCT "user_id") FILTER (WHERE ("created_at" >= CURRENT_DATE)) AS "today_visitors",
    "count"(DISTINCT "user_id") FILTER (WHERE ("created_at" >= "date_trunc"('week'::"text", (CURRENT_DATE)::timestamp with time zone))) AS "week_visitors",
    "count"(DISTINCT "user_id") FILTER (WHERE ("created_at" >= "date_trunc"('month'::"text", (CURRENT_DATE)::timestamp with time zone))) AS "month_visitors",
    "count"(*) FILTER (WHERE ("event_type" = 'tool_use'::"text")) AS "total_tool_uses",
    "count"(*) FILTER (WHERE ("event_type" = 'page_view'::"text")) AS "total_page_views",
    "count"(DISTINCT "session_id") AS "total_sessions"
   FROM "public"."visitor_analytics";


ALTER VIEW "public"."visitor_stats_summary" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."visitor_tool_popularity" AS
 SELECT ("event_data" ->> 'tool_id'::"text") AS "tool_id",
    ("event_data" ->> 'tool_label'::"text") AS "tool_label",
    "count"(*) AS "use_count",
    "count"(DISTINCT "user_id") AS "unique_users"
   FROM "public"."visitor_analytics"
  WHERE (("event_type" = 'tool_use'::"text") AND (("event_data" ->> 'tool_id'::"text") IS NOT NULL))
  GROUP BY ("event_data" ->> 'tool_id'::"text"), ("event_data" ->> 'tool_label'::"text")
  ORDER BY ("count"(*)) DESC
 LIMIT 15;


ALTER VIEW "public"."visitor_tool_popularity" OWNER TO "postgres";


ALTER TABLE ONLY "public"."benchmarks"
    ADD CONSTRAINT "benchmarks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."game_leaderboard"
    ADD CONSTRAINT "game_leaderboard_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."gamification_profiles"
    ADD CONSTRAINT "gamification_profiles_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."guestbook_entries"
    ADD CONSTRAINT "guestbook_entries_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."guestbook_reactions"
    ADD CONSTRAINT "guestbook_reactions_entry_id_user_id_emoji_key" UNIQUE ("entry_id", "user_id", "emoji");



ALTER TABLE ONLY "public"."guestbook_reactions"
    ADD CONSTRAINT "guestbook_reactions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."presence_activity_feed"
    ADD CONSTRAINT "presence_activity_feed_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."presence_sessions"
    ADD CONSTRAINT "presence_sessions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."team_results"
    ADD CONSTRAINT "team_results_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."teams"
    ADD CONSTRAINT "teams_join_code_key" UNIQUE ("join_code");



ALTER TABLE ONLY "public"."teams"
    ADD CONSTRAINT "teams_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."visitor_analytics"
    ADD CONSTRAINT "visitor_analytics_pkey" PRIMARY KEY ("id");



CREATE INDEX "gamification_profiles_xp_idx" ON "public"."gamification_profiles" USING "btree" ("xp" DESC);



CREATE INDEX "guestbook_entries_parent_idx" ON "public"."guestbook_entries" USING "btree" ("parent_id", "created_at") WHERE ("parent_id" IS NOT NULL);



CREATE INDEX "guestbook_entries_top_newest_idx" ON "public"."guestbook_entries" USING "btree" ("is_pinned" DESC, "created_at" DESC) WHERE ("parent_id" IS NULL);



CREATE INDEX "guestbook_entries_user_idx" ON "public"."guestbook_entries" USING "btree" ("user_id", "created_at" DESC);



CREATE INDEX "guestbook_reactions_entry_idx" ON "public"."guestbook_reactions" USING "btree" ("entry_id");



CREATE INDEX "idx_activity_created" ON "public"."presence_activity_feed" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_activity_type" ON "public"."presence_activity_feed" USING "btree" ("event_type", "created_at" DESC);



CREATE INDEX "idx_analytics_created" ON "public"."visitor_analytics" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_analytics_event" ON "public"."visitor_analytics" USING "btree" ("event_type", "created_at" DESC);



CREATE INDEX "idx_analytics_session" ON "public"."visitor_analytics" USING "btree" ("session_id");



CREATE INDEX "idx_analytics_user" ON "public"."visitor_analytics" USING "btree" ("user_id");



CREATE INDEX "idx_presence_active" ON "public"."presence_sessions" USING "btree" ("status", "last_heartbeat" DESC) WHERE ("status" <> 'offline'::"text");



CREATE INDEX "idx_presence_heartbeat" ON "public"."presence_sessions" USING "btree" ("last_heartbeat" DESC);



CREATE INDEX "idx_presence_status" ON "public"."presence_sessions" USING "btree" ("status");



CREATE INDEX "idx_presence_user" ON "public"."presence_sessions" USING "btree" ("user_id");



CREATE INDEX "idx_reactions_entry" ON "public"."guestbook_reactions" USING "btree" ("entry_id");



CREATE OR REPLACE TRIGGER "gamification_profiles_monotonic" BEFORE UPDATE ON "public"."gamification_profiles" FOR EACH ROW EXECUTE FUNCTION "public"."gamification_enforce_monotonic"();



CREATE OR REPLACE TRIGGER "gamification_profiles_set_updated_at" BEFORE UPDATE ON "public"."gamification_profiles" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "guestbook_entries_block_nested" BEFORE INSERT ON "public"."guestbook_entries" FOR EACH ROW EXECUTE FUNCTION "public"."guestbook_block_nested_replies"();



CREATE OR REPLACE TRIGGER "guestbook_entries_rate_limit" BEFORE INSERT ON "public"."guestbook_entries" FOR EACH ROW EXECUTE FUNCTION "public"."guestbook_rate_limit"();



CREATE OR REPLACE TRIGGER "guestbook_reactions_rate_limit" BEFORE INSERT ON "public"."guestbook_reactions" FOR EACH ROW EXECUTE FUNCTION "public"."reactions_rate_limit"();



ALTER TABLE ONLY "public"."guestbook_entries"
    ADD CONSTRAINT "guestbook_entries_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "public"."guestbook_entries"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."team_results"
    ADD CONSTRAINT "team_results_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE CASCADE;



CREATE POLICY "Anyone can delete own presence" ON "public"."presence_sessions" FOR DELETE USING (true);



CREATE POLICY "Anyone can delete own reactions" ON "public"."guestbook_reactions" FOR DELETE USING (true);



CREATE POLICY "Anyone can insert activity" ON "public"."presence_activity_feed" FOR INSERT WITH CHECK (true);



CREATE POLICY "Anyone can insert analytics" ON "public"."visitor_analytics" FOR INSERT WITH CHECK (true);



CREATE POLICY "Anyone can insert presence" ON "public"."presence_sessions" FOR INSERT WITH CHECK (true);



CREATE POLICY "Anyone can insert reactions" ON "public"."guestbook_reactions" FOR INSERT WITH CHECK (true);



CREATE POLICY "Anyone can read activity feed" ON "public"."presence_activity_feed" FOR SELECT USING (true);



CREATE POLICY "Anyone can read analytics" ON "public"."visitor_analytics" FOR SELECT USING (true);



CREATE POLICY "Anyone can read presence" ON "public"."presence_sessions" FOR SELECT USING (true);



CREATE POLICY "Anyone can read reactions" ON "public"."guestbook_reactions" FOR SELECT USING (true);



CREATE POLICY "Anyone can update presence" ON "public"."presence_sessions" FOR UPDATE USING (true);



CREATE POLICY "Public Insert" ON "public"."benchmarks" FOR INSERT WITH CHECK (true);



CREATE POLICY "Public Insert" ON "public"."game_leaderboard" FOR INSERT WITH CHECK (true);



CREATE POLICY "Public Read" ON "public"."benchmarks" FOR SELECT USING (true);



CREATE POLICY "Public Read" ON "public"."game_leaderboard" FOR SELECT USING (true);



CREATE POLICY "Public results access" ON "public"."team_results" USING (true) WITH CHECK (true);



CREATE POLICY "Public teams access" ON "public"."teams" USING (true) WITH CHECK (true);



ALTER TABLE "public"."benchmarks" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "benchmarks_insert_anon" ON "public"."benchmarks" FOR INSERT TO "authenticated", "anon" WITH CHECK (true);



CREATE POLICY "benchmarks_select_all" ON "public"."benchmarks" FOR SELECT TO "authenticated", "anon" USING (true);



ALTER TABLE "public"."game_leaderboard" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "game_leaderboard_insert_anon" ON "public"."game_leaderboard" FOR INSERT TO "authenticated", "anon" WITH CHECK (true);



CREATE POLICY "game_leaderboard_select_all" ON "public"."game_leaderboard" FOR SELECT TO "authenticated", "anon" USING (true);



ALTER TABLE "public"."gamification_profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "gamification_profiles_insert_anon" ON "public"."gamification_profiles" FOR INSERT TO "authenticated", "anon" WITH CHECK (((("xp" >= 0) AND ("xp" <= 10000000)) AND (("rank" >= 0) AND ("rank" <= 100)) AND (("prestige" >= 0) AND ("prestige" <= 100)) AND (("streak" >= 0) AND ("streak" <= 10000)) AND (("length"("display_name") >= 1) AND ("length"("display_name") <= 40))));



CREATE POLICY "gamification_profiles_select_all" ON "public"."gamification_profiles" FOR SELECT TO "authenticated", "anon" USING (true);



CREATE POLICY "gamification_profiles_update_anon" ON "public"."gamification_profiles" FOR UPDATE TO "authenticated", "anon" USING (true) WITH CHECK (((("xp" >= 0) AND ("xp" <= 10000000)) AND (("rank" >= 0) AND ("rank" <= 100)) AND (("prestige" >= 0) AND ("prestige" <= 100)) AND (("streak" >= 0) AND ("streak" <= 10000))));



ALTER TABLE "public"."guestbook_entries" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "guestbook_entries_delete_with_token" ON "public"."guestbook_entries" FOR DELETE TO "authenticated", "anon" USING (("delete_token" IS NOT NULL));



CREATE POLICY "guestbook_entries_insert_anon" ON "public"."guestbook_entries" FOR INSERT TO "authenticated", "anon" WITH CHECK (((("length"("message") >= 1) AND ("length"("message") <= 500)) AND ("length"(TRIM(BOTH FROM "message")) > 0) AND (("length"("user_id") >= 1) AND ("length"("user_id") <= 80)) AND (("length"("display_name") >= 1) AND ("length"("display_name") <= 40)) AND ("delete_token" IS NULL) AND ("is_pinned" = false)));



CREATE POLICY "guestbook_entries_select_all" ON "public"."guestbook_entries" FOR SELECT TO "authenticated", "anon" USING (true);



ALTER TABLE "public"."guestbook_reactions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "guestbook_reactions_delete_with_token" ON "public"."guestbook_reactions" FOR DELETE TO "authenticated", "anon" USING (("delete_token" IS NOT NULL));



CREATE POLICY "guestbook_reactions_insert_anon" ON "public"."guestbook_reactions" FOR INSERT TO "authenticated", "anon" WITH CHECK (((("length"("user_id") >= 1) AND ("length"("user_id") <= 80)) AND (("length"("emoji") >= 1) AND ("length"("emoji") <= 8)) AND ("delete_token" IS NULL)));



CREATE POLICY "guestbook_reactions_select_all" ON "public"."guestbook_reactions" FOR SELECT TO "authenticated", "anon" USING (true);



ALTER TABLE "public"."presence_activity_feed" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "presence_activity_feed_insert_anon" ON "public"."presence_activity_feed" FOR INSERT TO "authenticated", "anon" WITH CHECK (true);



CREATE POLICY "presence_activity_feed_select_all" ON "public"."presence_activity_feed" FOR SELECT TO "authenticated", "anon" USING (true);



ALTER TABLE "public"."presence_sessions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "presence_sessions_insert_anon" ON "public"."presence_sessions" FOR INSERT TO "authenticated", "anon" WITH CHECK (true);



CREATE POLICY "presence_sessions_select_all" ON "public"."presence_sessions" FOR SELECT TO "authenticated", "anon" USING (true);



CREATE POLICY "presence_sessions_update_anon" ON "public"."presence_sessions" FOR UPDATE TO "authenticated", "anon" USING (true) WITH CHECK (true);



ALTER TABLE "public"."team_results" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "team_results_insert_anon" ON "public"."team_results" FOR INSERT TO "authenticated", "anon" WITH CHECK (true);



CREATE POLICY "team_results_select_all" ON "public"."team_results" FOR SELECT TO "authenticated", "anon" USING (true);



ALTER TABLE "public"."teams" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "teams_insert_anon" ON "public"."teams" FOR INSERT TO "authenticated", "anon" WITH CHECK (true);



CREATE POLICY "teams_select_all" ON "public"."teams" FOR SELECT TO "authenticated", "anon" USING (true);



ALTER TABLE "public"."visitor_analytics" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "visitor_analytics_insert_anon" ON "public"."visitor_analytics" FOR INSERT TO "authenticated", "anon" WITH CHECK ((("event_type" = ANY (ARRAY['session_start'::"text", 'session_end'::"text", 'tool_use'::"text", 'chapter_open'::"text", 'chapter_complete'::"text", 'flashcard_launch'::"text", 'guestbook_post'::"text", 'rank_up'::"text", 'achievement_unlock'::"text"])) AND (("event_data" IS NULL) OR ("octet_length"(("event_data")::"text") <= 4096))));





ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";






ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."guestbook_reactions";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."presence_activity_feed";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."presence_sessions";



GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



GRANT ALL ON FUNCTION "public"."gtrgm_in"("cstring") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_in"("cstring") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_in"("cstring") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_in"("cstring") TO "service_role";



GRANT ALL ON FUNCTION "public"."gtrgm_out"("public"."gtrgm") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_out"("public"."gtrgm") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_out"("public"."gtrgm") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_out"("public"."gtrgm") TO "service_role";






















































































































































GRANT ALL ON FUNCTION "public"."cleanup_old_analytics"() TO "anon";
GRANT ALL ON FUNCTION "public"."cleanup_old_analytics"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cleanup_old_analytics"() TO "service_role";



GRANT ALL ON FUNCTION "public"."cleanup_stale_presence"() TO "anon";
GRANT ALL ON FUNCTION "public"."cleanup_stale_presence"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cleanup_stale_presence"() TO "service_role";



GRANT ALL ON FUNCTION "public"."gamification_enforce_monotonic"() TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_query_trgm"("text", "internal", smallint, "internal", "internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_query_trgm"("text", "internal", smallint, "internal", "internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_query_trgm"("text", "internal", smallint, "internal", "internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_query_trgm"("text", "internal", smallint, "internal", "internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_extract_value_trgm"("text", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_extract_value_trgm"("text", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_extract_value_trgm"("text", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_extract_value_trgm"("text", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_trgm_consistent"("internal", smallint, "text", integer, "internal", "internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_trgm_consistent"("internal", smallint, "text", integer, "internal", "internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_trgm_consistent"("internal", smallint, "text", integer, "internal", "internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_trgm_consistent"("internal", smallint, "text", integer, "internal", "internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gin_trgm_triconsistent"("internal", smallint, "text", integer, "internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gin_trgm_triconsistent"("internal", smallint, "text", integer, "internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gin_trgm_triconsistent"("internal", smallint, "text", integer, "internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gin_trgm_triconsistent"("internal", smallint, "text", integer, "internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gtrgm_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gtrgm_consistent"("internal", "text", smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_consistent"("internal", "text", smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_consistent"("internal", "text", smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_consistent"("internal", "text", smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gtrgm_decompress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_decompress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_decompress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_decompress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gtrgm_distance"("internal", "text", smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_distance"("internal", "text", smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_distance"("internal", "text", smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_distance"("internal", "text", smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gtrgm_options"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_options"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_options"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_options"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gtrgm_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gtrgm_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gtrgm_same"("public"."gtrgm", "public"."gtrgm", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_same"("public"."gtrgm", "public"."gtrgm", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_same"("public"."gtrgm", "public"."gtrgm", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_same"("public"."gtrgm", "public"."gtrgm", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gtrgm_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gtrgm_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gtrgm_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gtrgm_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."guestbook_block_nested_replies"() TO "service_role";



GRANT ALL ON FUNCTION "public"."guestbook_rate_limit"() TO "service_role";



GRANT ALL ON FUNCTION "public"."reactions_rate_limit"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_limit"(real) TO "postgres";
GRANT ALL ON FUNCTION "public"."set_limit"(real) TO "anon";
GRANT ALL ON FUNCTION "public"."set_limit"(real) TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_limit"(real) TO "service_role";



REVOKE ALL ON FUNCTION "public"."set_updated_at"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."show_limit"() TO "postgres";
GRANT ALL ON FUNCTION "public"."show_limit"() TO "anon";
GRANT ALL ON FUNCTION "public"."show_limit"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."show_limit"() TO "service_role";



GRANT ALL ON FUNCTION "public"."show_trgm"("text") TO "postgres";
GRANT ALL ON FUNCTION "public"."show_trgm"("text") TO "anon";
GRANT ALL ON FUNCTION "public"."show_trgm"("text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."show_trgm"("text") TO "service_role";



GRANT ALL ON FUNCTION "public"."similarity"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."similarity"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."similarity"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."similarity"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."similarity_dist"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."similarity_dist"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."similarity_dist"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."similarity_dist"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."similarity_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."similarity_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."similarity_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."similarity_op"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."strict_word_similarity"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."strict_word_similarity"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."strict_word_similarity"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."strict_word_similarity"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."strict_word_similarity_commutator_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_commutator_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_commutator_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_commutator_op"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_commutator_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_commutator_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_commutator_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_commutator_op"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_dist_op"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."strict_word_similarity_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."strict_word_similarity_op"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."word_similarity"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."word_similarity"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."word_similarity"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."word_similarity"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."word_similarity_commutator_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."word_similarity_commutator_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."word_similarity_commutator_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."word_similarity_commutator_op"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."word_similarity_dist_commutator_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."word_similarity_dist_commutator_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."word_similarity_dist_commutator_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."word_similarity_dist_commutator_op"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."word_similarity_dist_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."word_similarity_dist_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."word_similarity_dist_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."word_similarity_dist_op"("text", "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."word_similarity_op"("text", "text") TO "postgres";
GRANT ALL ON FUNCTION "public"."word_similarity_op"("text", "text") TO "anon";
GRANT ALL ON FUNCTION "public"."word_similarity_op"("text", "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."word_similarity_op"("text", "text") TO "service_role";


















GRANT ALL ON TABLE "public"."benchmarks" TO "anon";
GRANT ALL ON TABLE "public"."benchmarks" TO "authenticated";
GRANT ALL ON TABLE "public"."benchmarks" TO "service_role";



GRANT ALL ON SEQUENCE "public"."benchmarks_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."benchmarks_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."benchmarks_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."game_leaderboard" TO "anon";
GRANT ALL ON TABLE "public"."game_leaderboard" TO "authenticated";
GRANT ALL ON TABLE "public"."game_leaderboard" TO "service_role";



GRANT ALL ON SEQUENCE "public"."game_leaderboard_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."game_leaderboard_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."game_leaderboard_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."gamification_profiles" TO "service_role";
GRANT SELECT,INSERT,UPDATE ON TABLE "public"."gamification_profiles" TO "anon";
GRANT SELECT,INSERT,UPDATE ON TABLE "public"."gamification_profiles" TO "authenticated";



GRANT ALL ON TABLE "public"."guestbook_entries" TO "service_role";
GRANT SELECT,INSERT,DELETE ON TABLE "public"."guestbook_entries" TO "anon";
GRANT SELECT,INSERT,DELETE ON TABLE "public"."guestbook_entries" TO "authenticated";



GRANT ALL ON TABLE "public"."guestbook_reactions" TO "anon";
GRANT ALL ON TABLE "public"."guestbook_reactions" TO "authenticated";
GRANT ALL ON TABLE "public"."guestbook_reactions" TO "service_role";



GRANT ALL ON TABLE "public"."guestbook_stats" TO "service_role";
GRANT SELECT ON TABLE "public"."guestbook_stats" TO "anon";
GRANT SELECT ON TABLE "public"."guestbook_stats" TO "authenticated";



GRANT ALL ON TABLE "public"."presence_activity_feed" TO "anon";
GRANT ALL ON TABLE "public"."presence_activity_feed" TO "authenticated";
GRANT ALL ON TABLE "public"."presence_activity_feed" TO "service_role";



GRANT ALL ON TABLE "public"."presence_sessions" TO "anon";
GRANT ALL ON TABLE "public"."presence_sessions" TO "authenticated";
GRANT ALL ON TABLE "public"."presence_sessions" TO "service_role";



GRANT ALL ON TABLE "public"."presence_live_stats" TO "anon";
GRANT ALL ON TABLE "public"."presence_live_stats" TO "authenticated";
GRANT ALL ON TABLE "public"."presence_live_stats" TO "service_role";



GRANT ALL ON TABLE "public"."team_results" TO "anon";
GRANT ALL ON TABLE "public"."team_results" TO "authenticated";
GRANT ALL ON TABLE "public"."team_results" TO "service_role";



GRANT ALL ON TABLE "public"."teams" TO "anon";
GRANT ALL ON TABLE "public"."teams" TO "authenticated";
GRANT ALL ON TABLE "public"."teams" TO "service_role";



GRANT INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN,UPDATE ON TABLE "public"."visitor_analytics" TO "anon";
GRANT INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN,UPDATE ON TABLE "public"."visitor_analytics" TO "authenticated";
GRANT ALL ON TABLE "public"."visitor_analytics" TO "service_role";



GRANT ALL ON TABLE "public"."visitor_browser_breakdown" TO "anon";
GRANT ALL ON TABLE "public"."visitor_browser_breakdown" TO "authenticated";
GRANT ALL ON TABLE "public"."visitor_browser_breakdown" TO "service_role";



GRANT ALL ON TABLE "public"."visitor_daily_trend" TO "anon";
GRANT ALL ON TABLE "public"."visitor_daily_trend" TO "authenticated";
GRANT ALL ON TABLE "public"."visitor_daily_trend" TO "service_role";



GRANT ALL ON TABLE "public"."visitor_device_breakdown" TO "anon";
GRANT ALL ON TABLE "public"."visitor_device_breakdown" TO "authenticated";
GRANT ALL ON TABLE "public"."visitor_device_breakdown" TO "service_role";



GRANT ALL ON TABLE "public"."visitor_hourly_distribution" TO "anon";
GRANT ALL ON TABLE "public"."visitor_hourly_distribution" TO "authenticated";
GRANT ALL ON TABLE "public"."visitor_hourly_distribution" TO "service_role";



GRANT ALL ON TABLE "public"."visitor_stats_summary" TO "anon";
GRANT ALL ON TABLE "public"."visitor_stats_summary" TO "authenticated";
GRANT ALL ON TABLE "public"."visitor_stats_summary" TO "service_role";



GRANT ALL ON TABLE "public"."visitor_tool_popularity" TO "anon";
GRANT ALL ON TABLE "public"."visitor_tool_popularity" TO "authenticated";
GRANT ALL ON TABLE "public"."visitor_tool_popularity" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";































drop extension if exists "pg_net";

drop policy "benchmarks_insert_anon" on "public"."benchmarks";

drop policy "benchmarks_select_all" on "public"."benchmarks";

drop policy "game_leaderboard_insert_anon" on "public"."game_leaderboard";

drop policy "game_leaderboard_select_all" on "public"."game_leaderboard";

drop policy "gamification_profiles_insert_anon" on "public"."gamification_profiles";

drop policy "gamification_profiles_select_all" on "public"."gamification_profiles";

drop policy "gamification_profiles_update_anon" on "public"."gamification_profiles";

drop policy "guestbook_entries_delete_with_token" on "public"."guestbook_entries";

drop policy "guestbook_entries_insert_anon" on "public"."guestbook_entries";

drop policy "guestbook_entries_select_all" on "public"."guestbook_entries";

drop policy "guestbook_reactions_delete_with_token" on "public"."guestbook_reactions";

drop policy "guestbook_reactions_insert_anon" on "public"."guestbook_reactions";

drop policy "guestbook_reactions_select_all" on "public"."guestbook_reactions";

drop policy "presence_activity_feed_insert_anon" on "public"."presence_activity_feed";

drop policy "presence_activity_feed_select_all" on "public"."presence_activity_feed";

drop policy "presence_sessions_insert_anon" on "public"."presence_sessions";

drop policy "presence_sessions_select_all" on "public"."presence_sessions";

drop policy "presence_sessions_update_anon" on "public"."presence_sessions";

drop policy "team_results_insert_anon" on "public"."team_results";

drop policy "team_results_select_all" on "public"."team_results";

drop policy "teams_insert_anon" on "public"."teams";

drop policy "teams_select_all" on "public"."teams";

drop policy "visitor_analytics_insert_anon" on "public"."visitor_analytics";

revoke delete on table "public"."gamification_profiles" from "anon";

revoke references on table "public"."gamification_profiles" from "anon";

revoke trigger on table "public"."gamification_profiles" from "anon";

revoke truncate on table "public"."gamification_profiles" from "anon";

revoke delete on table "public"."gamification_profiles" from "authenticated";

revoke references on table "public"."gamification_profiles" from "authenticated";

revoke trigger on table "public"."gamification_profiles" from "authenticated";

revoke truncate on table "public"."gamification_profiles" from "authenticated";

revoke references on table "public"."guestbook_entries" from "anon";

revoke trigger on table "public"."guestbook_entries" from "anon";

revoke truncate on table "public"."guestbook_entries" from "anon";

revoke update on table "public"."guestbook_entries" from "anon";

revoke references on table "public"."guestbook_entries" from "authenticated";

revoke trigger on table "public"."guestbook_entries" from "authenticated";

revoke truncate on table "public"."guestbook_entries" from "authenticated";

revoke update on table "public"."guestbook_entries" from "authenticated";

revoke select on table "public"."visitor_analytics" from "anon";

revoke select on table "public"."visitor_analytics" from "authenticated";

alter table "public"."guestbook_entries" drop constraint "guestbook_entries_message_check";

alter table "public"."guestbook_entries" add constraint "guestbook_entries_message_check" CHECK ((((length(message) >= 1) AND (length(message) <= 500)) AND (length(TRIM(BOTH FROM message)) > 0))) not valid;

alter table "public"."guestbook_entries" validate constraint "guestbook_entries_message_check";


  create policy "benchmarks_insert_anon"
  on "public"."benchmarks"
  as permissive
  for insert
  to anon, authenticated
with check (true);



  create policy "benchmarks_select_all"
  on "public"."benchmarks"
  as permissive
  for select
  to anon, authenticated
using (true);



  create policy "game_leaderboard_insert_anon"
  on "public"."game_leaderboard"
  as permissive
  for insert
  to anon, authenticated
with check (true);



  create policy "game_leaderboard_select_all"
  on "public"."game_leaderboard"
  as permissive
  for select
  to anon, authenticated
using (true);



  create policy "gamification_profiles_insert_anon"
  on "public"."gamification_profiles"
  as permissive
  for insert
  to anon, authenticated
with check ((((xp >= 0) AND (xp <= 10000000)) AND ((rank >= 0) AND (rank <= 100)) AND ((prestige >= 0) AND (prestige <= 100)) AND ((streak >= 0) AND (streak <= 10000)) AND ((length(display_name) >= 1) AND (length(display_name) <= 40))));



  create policy "gamification_profiles_select_all"
  on "public"."gamification_profiles"
  as permissive
  for select
  to anon, authenticated
using (true);



  create policy "gamification_profiles_update_anon"
  on "public"."gamification_profiles"
  as permissive
  for update
  to anon, authenticated
using (true)
with check ((((xp >= 0) AND (xp <= 10000000)) AND ((rank >= 0) AND (rank <= 100)) AND ((prestige >= 0) AND (prestige <= 100)) AND ((streak >= 0) AND (streak <= 10000))));



  create policy "guestbook_entries_delete_with_token"
  on "public"."guestbook_entries"
  as permissive
  for delete
  to anon, authenticated
using ((delete_token IS NOT NULL));



  create policy "guestbook_entries_insert_anon"
  on "public"."guestbook_entries"
  as permissive
  for insert
  to anon, authenticated
with check ((((length(message) >= 1) AND (length(message) <= 500)) AND (length(TRIM(BOTH FROM message)) > 0) AND ((length(user_id) >= 1) AND (length(user_id) <= 80)) AND ((length(display_name) >= 1) AND (length(display_name) <= 40)) AND (delete_token IS NULL) AND (is_pinned = false)));



  create policy "guestbook_entries_select_all"
  on "public"."guestbook_entries"
  as permissive
  for select
  to anon, authenticated
using (true);



  create policy "guestbook_reactions_delete_with_token"
  on "public"."guestbook_reactions"
  as permissive
  for delete
  to anon, authenticated
using ((delete_token IS NOT NULL));



  create policy "guestbook_reactions_insert_anon"
  on "public"."guestbook_reactions"
  as permissive
  for insert
  to anon, authenticated
with check ((((length(user_id) >= 1) AND (length(user_id) <= 80)) AND ((length(emoji) >= 1) AND (length(emoji) <= 8)) AND (delete_token IS NULL)));



  create policy "guestbook_reactions_select_all"
  on "public"."guestbook_reactions"
  as permissive
  for select
  to anon, authenticated
using (true);



  create policy "presence_activity_feed_insert_anon"
  on "public"."presence_activity_feed"
  as permissive
  for insert
  to anon, authenticated
with check (true);



  create policy "presence_activity_feed_select_all"
  on "public"."presence_activity_feed"
  as permissive
  for select
  to anon, authenticated
using (true);



  create policy "presence_sessions_insert_anon"
  on "public"."presence_sessions"
  as permissive
  for insert
  to anon, authenticated
with check (true);



  create policy "presence_sessions_select_all"
  on "public"."presence_sessions"
  as permissive
  for select
  to anon, authenticated
using (true);



  create policy "presence_sessions_update_anon"
  on "public"."presence_sessions"
  as permissive
  for update
  to anon, authenticated
using (true)
with check (true);



  create policy "team_results_insert_anon"
  on "public"."team_results"
  as permissive
  for insert
  to anon, authenticated
with check (true);



  create policy "team_results_select_all"
  on "public"."team_results"
  as permissive
  for select
  to anon, authenticated
using (true);



  create policy "teams_insert_anon"
  on "public"."teams"
  as permissive
  for insert
  to anon, authenticated
with check (true);



  create policy "teams_select_all"
  on "public"."teams"
  as permissive
  for select
  to anon, authenticated
using (true);



  create policy "visitor_analytics_insert_anon"
  on "public"."visitor_analytics"
  as permissive
  for insert
  to anon, authenticated
with check (((event_type = ANY (ARRAY['session_start'::text, 'session_end'::text, 'tool_use'::text, 'chapter_open'::text, 'chapter_complete'::text, 'flashcard_launch'::text, 'guestbook_post'::text, 'rank_up'::text, 'achievement_unlock'::text])) AND ((event_data IS NULL) OR (octet_length((event_data)::text) <= 4096))));



