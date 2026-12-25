-- Run on a migrated test database. The transaction discards these fixtures.
begin;
set local role anon;
do $$
declare
    mine text := repeat('1',32);
    other text := repeat('2',32);
    board uuid;
    entry uuid;
    reply uuid;
    heart uuid;
    scores jsonb;
begin
    -- Posting works, and nobody can read a token, move a date or pin a message.
    insert into public.guestbook_entries(user_id,display_name,message,delete_token) values ('dev_1','Mona','Hello',mine::uuid);
    select id into entry from public.guestbook_entries where user_id='dev_1';
    insert into public.guestbook_entries(user_id,display_name,message,parent_id,delete_token) values ('dev_2','Omar','Welcome',entry,other::uuid);
    select id into reply from public.guestbook_entries where user_id='dev_2';
    insert into public.guestbook_reactions(entry_id,user_id,emoji,delete_token) values (entry,'dev_2','heart',other::uuid) returning id into heart;
    begin
        perform delete_token from public.guestbook_entries;
        raise exception 'A visitor read the delete tokens';
    exception when insufficient_privilege then null;
    end;
    begin
        perform delete_token from public.guestbook_reactions;
        raise exception 'A visitor read the reaction tokens';
    exception when insufficient_privilege then null;
    end;
    begin
        insert into public.guestbook_entries(user_id,message,is_pinned) values ('dev_3','Pin me',true);
        raise exception 'A visitor pinned a message';
    exception when insufficient_privilege then null;
    end;
    begin
        insert into public.guestbook_entries(user_id,message,created_at) values ('dev_3','From the future',now() + interval '1 year');
        raise exception 'A visitor chose the date';
    exception when insufficient_privilege then null;
    end;

    -- Each of the six reactions that the page offers is accepted. The longest name has nine letters.
    insert into public.guestbook_reactions(entry_id,user_id,emoji)
        select entry,'dev_3',name from unnest(array['fire','heart','thumbsup','clap','rocket','lightbulb']) name;

    -- Only the right token removes a row. A direct delete is refused.
    begin
        delete from public.guestbook_entries;
        raise exception 'A visitor deleted messages directly';
    exception when insufficient_privilege then null;
    end;
    begin
        delete from public.guestbook_reactions;
        raise exception 'A visitor deleted reactions directly';
    exception when insufficient_privilege then null;
    end;
    assert not public.guestbook_delete(entry,other::uuid), 'another token removed the message';
    assert not public.guestbook_delete(entry,null), 'an empty token removed the message';
    assert public.guestbook_delete(heart,other::uuid);
    assert not exists (select 1 from public.guestbook_reactions where id=heart);
    assert public.guestbook_delete(entry,mine::uuid);
    assert not exists (select 1 from public.guestbook_entries where id in (entry,reply)), 'the reply outlived its message';

    -- A corrected score replaces the first one. Another key adds a respondent.
    insert into public.teams(name,join_code) values ('Board','ZZ0001') returning id into board;
    perform public.team_result_save(mine,board,'CFO','[3]',45);
    perform public.team_result_save(mine,board,'CFO','[5]',75);
    perform public.team_result_save(other,board,'CTO','[2]',30);
    select jsonb_agg(total_score order by total_score) into scores from public.team_results where team_id=board;
    assert scores = '[30, 75]'::jsonb, scores::text;
    -- The public row ID is the hash that js/app.js computes.
    assert exists (select 1 from public.team_results where team_id=board and total_score=75
        and id = substr(encode(sha256(convert_to(mine || board::text,'UTF8')),'hex'),1,32)::uuid);
    begin
        perform public.team_result_save('short',board,'CFO','[1]',15);
        raise exception 'A weak key was accepted';
    exception when invalid_parameter_value then null;
    end;
    begin
        update public.team_results set total_score=1;
        raise exception 'A visitor changed scores directly';
    exception when insufficient_privilege then null;
    end;
    begin
        delete from public.teams;
        raise exception 'A visitor deleted teams';
    exception when insufficient_privilege then null;
    end;

    -- A new name for every message does not get around the limit of the whole guestbook.
    begin
        for i in 1..21 loop
            insert into public.guestbook_entries(user_id,display_name,message) values ('flood_' || i,'Sam','Buy now ' || i);
        end loop;
        raise exception 'A visitor flooded the guestbook';
    exception when program_limit_exceeded then null;
    end;
end;
$$;
rollback;
