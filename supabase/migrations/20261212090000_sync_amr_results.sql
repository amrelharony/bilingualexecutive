-- A device link is an unguessable random 128-bit bearer code. Keep only its
-- SHA-256 digest in the database. Clients can access one linked history by RPC.
create schema amr_memory_private;
revoke all on schema amr_memory_private from public, anon, authenticated;

create table amr_memory_private.vaults (
    code_hash bytea primary key,
    epoch uuid not null default gen_random_uuid()
);

create table amr_memory_private.tasks (
    code_hash bytea not null references amr_memory_private.vaults on delete cascade,
    task_path text collate "C" not null,
    runs jsonb not null check (jsonb_typeof(runs) = 'array' and jsonb_array_length(runs) between 1 and 2),
    primary key (code_hash, task_path)
);

alter table amr_memory_private.vaults enable row level security;
alter table amr_memory_private.tasks enable row level security;
revoke all on amr_memory_private.vaults, amr_memory_private.tasks from public, anon, authenticated;

create function public.amr_memory_sync(
    p_action text,
    p_code text,
    p_epoch uuid default null,
    p_runs jsonb default '[]'::jsonb,
    p_cursor text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    vault_key bytea;
    current_epoch uuid;
    run jsonb;
    snapshot jsonb;
    path text;
    touched text[] := '{}';
    added_tasks boolean := false;
    result_rows jsonb := '[]';
    next_cursor text;
begin
    if p_action is null or p_action not in ('create','list','write','clear')
       or p_code is null or p_code !~ '^[0-9a-f]{32}$' then
        raise exception 'Invalid device sync request' using errcode = '22023';
    end if;
    vault_key := sha256(convert_to(p_code, 'UTF8'));
    if p_action = 'create' then
        insert into amr_memory_private.vaults (code_hash) values (vault_key)
        on conflict do nothing;
    end if;
    -- Lock the vault before touching its task rows. A write and a clear from
    -- different devices cannot interleave or resurrect pre-clear results.
    if p_action in ('write','clear') then
        select v.epoch into current_epoch from amr_memory_private.vaults v
        where v.code_hash = vault_key for update;
    else
        select v.epoch into current_epoch from amr_memory_private.vaults v
        where v.code_hash = vault_key for share;
    end if;
    if current_epoch is null then
        raise exception 'Unknown device link code' using errcode = '22023';
    end if;
    if p_action in ('write','clear') and p_epoch is null then
        raise exception 'Missing sync epoch' using errcode = '22023';
    end if;
    if p_epoch is not null and p_epoch <> current_epoch then
        return jsonb_build_object('epoch',current_epoch,'rows',result_rows,'nextCursor',null,'reset',true,
            'serverNow',floor(extract(epoch from clock_timestamp()) * 1000)::bigint);
    end if;

    if p_action = 'clear' then
        delete from amr_memory_private.tasks where code_hash = vault_key;
        update amr_memory_private.vaults set epoch = gen_random_uuid()
        where code_hash = vault_key returning epoch into current_epoch;
    elsif p_action = 'write' then
        if jsonb_typeof(p_runs) is distinct from 'array' then
            raise exception 'Expected a batch of results' using errcode = '22023';
        end if;
        if jsonb_array_length(p_runs) not between 1 and 30 or octet_length(p_runs::text) > 1048576 then
            raise exception 'Result batch is too large or empty' using errcode = '22023';
        end if;
        for run in select value from jsonb_array_elements(p_runs) loop
            snapshot := run->'snapshot';
            if jsonb_typeof(run) is distinct from 'object'
               or jsonb_typeof(run->'runId') is distinct from 'string'
               or coalesce(run->>'runId','') !~ '^[a-zA-Z0-9._:-]{1,100}$'
               or jsonb_typeof(run->'savedAt') is distinct from 'number'
               or (run->>'savedAt') !~ '^[0-9]{1,15}$'
               or octet_length(run::text) > 65536
               or jsonb_typeof(snapshot) is distinct from 'object'
               or jsonb_typeof(snapshot->'tool') is distinct from 'string'
               or jsonb_typeof(snapshot->'taskKey') is distinct from 'string'
               or coalesce(snapshot->>'tool','') !~ '^[a-zA-Z0-9_-]{1,80}$'
               or coalesce(snapshot->>'taskKey','') !~ '^[a-zA-Z0-9._:-]{1,100}$'
               or jsonb_typeof(snapshot->'fingerprint') is distinct from 'string'
               or jsonb_typeof(snapshot->'caption') is distinct from 'string'
               or coalesce(snapshot->>'caption','') = ''
               or jsonb_typeof(snapshot->'nextStep') is distinct from 'string'
               or coalesce(snapshot->>'tone','') not in ('neutral','positive','caution')
               or jsonb_typeof(snapshot->'measures') is distinct from 'array' then
                raise exception 'Invalid completed result' using errcode = '22023';
            end if;
            -- Store only the completed receipt fields used by Amr. In particular,
            -- do not preserve unrecognized input fields or a whole form model.
            snapshot := jsonb_build_object('tool', snapshot->'tool', 'taskKey', snapshot->'taskKey',
                'fingerprint', snapshot->'fingerprint', 'caption', snapshot->'caption',
                'kind', snapshot->'kind', 'tone', snapshot->'tone', 'metric', snapshot->'metric',
                'measures', snapshot->'measures', 'nextStep', snapshot->'nextStep');
            run := jsonb_build_object('runId',run->'runId','savedAt',run->'savedAt','snapshot',snapshot)
                || jsonb_strip_nulls(jsonb_build_object('previousAt',run->'previousAt',
                    'comparison',run->'comparison','repeated',run->'repeated'));
            path := (snapshot->>'tool') || '/' || (snapshot->>'taskKey');
            touched := array_append(touched, path);
            if not added_tasks then
                added_tasks := not exists (select 1 from amr_memory_private.tasks t
                    where t.code_hash = vault_key and t.task_path = path);
            end if;
            insert into amr_memory_private.tasks as t (code_hash, task_path, runs)
            values (vault_key, path, jsonb_build_array(run))
            on conflict (code_hash, task_path) do update
            set runs = (
                select jsonb_agg(recent.entry order by recent.ts desc, recent.id desc)
                from (
                    select value as entry, (value->>'savedAt')::bigint as ts,
                           (value->>'runId') collate "C" as id
                    from jsonb_array_elements(t.runs || excluded.runs)
                    order by ts desc, id desc limit 2
                ) recent
            )
            where not exists (
                select 1 from jsonb_array_elements(t.runs) where value->>'runId' = run->>'runId'
            );
        end loop;
        if added_tasks and exists (select from amr_memory_private.tasks t
                where t.code_hash = vault_key offset 4096 limit 1) then
            raise exception 'This linked history has reached its task limit' using errcode = '54000';
        end if;
    end if;

    if p_action in ('list','write') then
        -- Keyset pagination also bounds responses for long-lived histories.
        with page as (
            select t.task_path, t.runs from amr_memory_private.tasks t
            where t.code_hash = vault_key
              and (p_action <> 'list' or p_cursor is null or t.task_path > p_cursor)
              and (p_action <> 'write' or t.task_path = any(touched))
            order by t.task_path limit 51
        ), numbered as (
            select *, row_number() over (order by task_path) as position from page
        )
        select coalesce(jsonb_agg(jsonb_build_object('tool',split_part(task_path,'/',1),
                   'taskKey',split_part(task_path,'/',2),'runs',runs) order by task_path)
                   filter (where position <= 50), '[]'::jsonb),
               case when count(*) > 50 then max(task_path) filter (where position = 50) end
        into result_rows, next_cursor from numbered;
    end if;
    return jsonb_build_object('epoch',current_epoch,'rows',result_rows,'nextCursor',next_cursor,'reset',false,
        'serverNow',floor(extract(epoch from clock_timestamp()) * 1000)::bigint);
end;
$$;

revoke all on function public.amr_memory_sync(text,text,uuid,jsonb,text) from public;
grant execute on function public.amr_memory_sync(text,text,uuid,jsonb,text) to anon, authenticated;
notify pgrst, 'reload schema';
