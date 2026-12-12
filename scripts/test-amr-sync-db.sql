-- Run against a migrated test database. The transaction removes its test data.
begin;
set local role anon;
do $$
declare
    link text := replace(gen_random_uuid()::text, '-', '');
    other_link text := replace(gen_random_uuid()::text, '-', '');
    generation uuid;
    cleared uuid;
    response jsonb;
    first_run jsonb := jsonb_build_object('runId','first','savedAt',1000,'snapshot',
        jsonb_build_object('tool','mysteryshop','taskKey','a.b','kind','result','fingerprint','one',
        'tone','neutral','caption','4× friction','metric',null,'measures','[]'::jsonb,'nextStep','Review friction.'));
    second_run jsonb := first_run || '{"runId":"second","savedAt":2000}';
    third_run jsonb := first_run || '{"runId":"third","savedAt":3000}';
begin
    assert not has_schema_privilege(current_user, 'amr_memory_private', 'usage');
    begin
        perform public.amr_memory_sync('list', link);
        raise exception 'An unknown device code opened a history';
    exception when invalid_parameter_value then null;
    end;
    generation := (public.amr_memory_sync('create', link)->>'epoch')::uuid;
    perform public.amr_memory_sync('create', other_link);
    assert public.amr_memory_sync('create', link)->>'epoch' = generation::text;
    -- The older receipt arrives last, and a newer one is submitted twice.
    response := public.amr_memory_sync('write', link, generation,
        jsonb_build_array(third_run, second_run, first_run, third_run));
    assert abs((response->>'serverNow')::bigint - extract(epoch from clock_timestamp()) * 1000) < 10000;
    assert jsonb_array_length(response->'rows'->0->'runs') = 2;
    assert response #>> '{rows,0,runs,0,runId}' = 'third';
    assert response #>> '{rows,0,runs,1,runId}' = 'second';
    assert public.amr_memory_sync('list', other_link)->'rows' = '[]'::jsonb;
    assert public.amr_memory_sync('write', other_link, generation, jsonb_build_array(first_run))->>'reset' = 'true';
    -- The failed batch must not leave its preceding valid result behind.
    begin
        perform public.amr_memory_sync('write', link, generation, jsonb_build_array(
            first_run || '{"runId":"changed","savedAt":9999}', '{}'::jsonb));
        raise exception 'The malformed batch should have failed';
    exception when invalid_parameter_value then null;
    end;
    assert public.amr_memory_sync('list', link)->'rows' = response->'rows';
    assert public.amr_memory_sync('forget',link,generation,jsonb_build_array(first_run),'mysteryshop/a.b')->>'removed'='false';
    perform public.amr_memory_sync('write',link,generation,jsonb_build_array(
        jsonb_set(first_run,'{snapshot,taskKey}','"keep"')));
    response := public.amr_memory_sync('forget',link,generation,jsonb_build_array(third_run),'mysteryshop/a.b');
    assert response->>'removed'='true';
    assert response #>> '{rows,0,taskVersion}'='1';
    assert response #> '{rows,0,runs}'='[]'::jsonb;
    assert public.amr_memory_sync('list',link) #>> '{rows,1,runs,0,runId}'='first';
    -- A stale browser cannot upload a deleted run again, even with a fast clock.
    assert public.amr_memory_sync('write',link,generation,jsonb_build_array(third_run))
        #> '{rows,0,runs}'='[]'::jsonb;
    assert public.amr_memory_sync('write',link,generation,jsonb_build_array(first_run || '{"taskVersion":1}'))
        #>> '{rows,0,runs,0,runId}'='first';
    assert public.amr_memory_sync('list',other_link)->'rows'='[]'::jsonb;
    cleared := (public.amr_memory_sync('clear', link, generation)->>'epoch')::uuid;
    assert cleared <> generation;
    assert public.amr_memory_sync('write', link, generation, jsonb_build_array(third_run))->>'reset' = 'true';
    assert public.amr_memory_sync('list', link)->'rows' = '[]'::jsonb;
    perform public.amr_memory_sync('write', link, cleared, jsonb_build_array(first_run));
    assert public.amr_memory_sync('clear', link, generation)->>'reset' = 'true';
    assert public.amr_memory_sync('list', link) #>> '{rows,0,runs,0,runId}' = 'first';
end;
$$;
rollback;
