-- A deleted task keeps only its key and an increasing generation. Other tasks,
-- offline writes for unrelated work, device links and journals keep their epoch.
create table amr_memory_private.deletions (
    code_hash bytea not null references amr_memory_private.vaults on delete cascade,
    task_path text collate "C" not null,
    generation integer not null check (generation>0),
    primary key (code_hash,task_path)
);
alter table amr_memory_private.deletions enable row level security;
revoke all on amr_memory_private.deletions from public, anon, authenticated;

create or replace function public.amr_memory_sync(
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
    task_generation integer;
    removed boolean := false;
    added_tasks boolean := false;
    result_rows jsonb := '[]';
    next_cursor text;
begin
    if p_action is null or p_action not in ('create','list','write','clear','forget')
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
    if p_action in ('write','clear','forget') then
        select v.epoch into current_epoch from amr_memory_private.vaults v
        where v.code_hash = vault_key for update;
    else
        select v.epoch into current_epoch from amr_memory_private.vaults v
        where v.code_hash = vault_key for share;
    end if;
    if current_epoch is null then
        raise exception 'Unknown device link code' using errcode = '22023';
    end if;
    if p_action in ('write','clear','forget') and p_epoch is null then
        raise exception 'Missing sync epoch' using errcode = '22023';
    end if;
    if p_epoch is not null and p_epoch <> current_epoch then
        return jsonb_build_object('epoch',current_epoch,'rows',result_rows,'nextCursor',null,'reset',true,
            'serverNow',floor(extract(epoch from clock_timestamp()) * 1000)::bigint);
    end if;

    if p_action = 'clear' then
        delete from amr_memory_private.deletions where code_hash = vault_key;
        delete from amr_memory_private.tasks where code_hash = vault_key;
        update amr_memory_private.vaults set epoch = gen_random_uuid()
        where code_hash = vault_key returning epoch into current_epoch;
    elsif p_action = 'forget' then
        if p_cursor is null or p_cursor !~ '^[a-zA-Z0-9_-]{1,80}/[a-zA-Z0-9._:-]{1,100}$'
           or jsonb_typeof(p_runs) is distinct from 'array' or jsonb_array_length(p_runs) <> 1
           or coalesce(p_runs->0->>'runId','') !~ '^[a-zA-Z0-9._:-]{1,100}$' then
            raise exception 'Invalid task deletion' using errcode = '22023';
        end if;
        -- Match exactly what was shown in the confirmation. The vault lock
        -- serializes this check with both new results and whole-history clears.
        delete from amr_memory_private.tasks as t
        where t.code_hash = vault_key and t.task_path = p_cursor
          and t.runs->0->>'runId' = p_runs->0->>'runId'
          and t.runs->0->>'savedAt' = p_runs->0->>'savedAt';
        removed := found;
        if removed then
            insert into amr_memory_private.deletions as d (code_hash,task_path,generation)
            values (vault_key,p_cursor,1)
            on conflict(code_hash,task_path) do update set generation=d.generation+1;
        end if;
        touched := array[p_cursor];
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
            path := (snapshot->>'tool') || '/' || (snapshot->>'taskKey');
            touched := array_append(touched, path);
            select coalesce((select d.generation from amr_memory_private.deletions d
                where d.code_hash=vault_key and d.task_path=path),0) into task_generation;
            -- Old clients can still write unaffected tasks. An old queued
            -- receipt gets the fresh version back in the response instead.
            if coalesce(run->>'taskVersion','0') <> task_generation::text then continue; end if;
            -- Store only the completed receipt fields used by Amr. In particular,
            -- do not preserve unrecognized input fields or a whole form model.
            snapshot := jsonb_build_object('tool', snapshot->'tool', 'taskKey', snapshot->'taskKey',
                'fingerprint', snapshot->'fingerprint', 'caption', snapshot->'caption',
                'kind', snapshot->'kind', 'tone', snapshot->'tone', 'metric', snapshot->'metric',
                'measures', snapshot->'measures', 'nextStep', snapshot->'nextStep');
            run := jsonb_build_object('runId',run->'runId','savedAt',run->'savedAt','snapshot',snapshot)
                || jsonb_strip_nulls(jsonb_build_object('previousAt',run->'previousAt',
                    'comparison',run->'comparison','repeated',run->'repeated'));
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
        if added_tasks and exists (select from (
                select task_path from amr_memory_private.tasks where code_hash=vault_key
                union select task_path from amr_memory_private.deletions where code_hash=vault_key
            ) as keys offset 4096 limit 1) then
            raise exception 'This linked history has reached its task limit' using errcode = '54000';
        end if;
    end if;

    if p_action in ('list','write','forget') then
        -- Keyset pagination also bounds responses for long-lived histories.
        with paths as (
            select task_path from amr_memory_private.tasks where code_hash=vault_key
            union select task_path from amr_memory_private.deletions where code_hash=vault_key
        ), page as (
            select p.task_path, coalesce(t.runs,'[]'::jsonb) as runs, coalesce(d.generation,0) as generation
            from paths p left join amr_memory_private.tasks t on t.code_hash=vault_key and t.task_path=p.task_path
            left join amr_memory_private.deletions d on d.code_hash=vault_key and d.task_path=p.task_path
            where (p_action='list' and (p_cursor is null or p.task_path > p_cursor))
               or (p_action<>'list' and p.task_path=any(touched))
            order by p.task_path limit 51
        ), numbered as (
            select *, row_number() over (order by task_path) as position from page
        )
        select coalesce(jsonb_agg(jsonb_build_object('tool',split_part(task_path,'/',1),
                   'taskKey',split_part(task_path,'/',2),'runs',runs,'taskVersion',generation) order by task_path)
                   filter (where position <= 50), '[]'::jsonb),
               case when count(*) > 50 then max(task_path) filter (where position = 50) end
        into result_rows, next_cursor from numbered;
    end if;
    return jsonb_build_object('epoch',current_epoch,'rows',result_rows,'nextCursor',next_cursor,'reset',false,'removed',removed,
        'serverNow',floor(extract(epoch from clock_timestamp()) * 1000)::bigint);
end;
$$;

revoke all on function public.amr_memory_sync(text,text,uuid,jsonb,text) from public;
grant execute on function public.amr_memory_sync(text,text,uuid,jsonb,text) to anon, authenticated;
notify pgrst, 'reload schema';
