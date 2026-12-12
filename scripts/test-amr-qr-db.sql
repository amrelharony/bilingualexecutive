-- Run on a migrated test database. The transaction discards these fixtures.
begin;
set local role anon;
do $$
declare
    code text := replace(gen_random_uuid()::text,'-','');
    other text := replace(gen_random_uuid()::text,'-','');
    first_ticket text := repeat('1',64);
    second_ticket text := repeat('2',64);
    packet text := repeat('a',59);
    claim text := repeat('3',32);
    epoch uuid := (public.amr_memory_sync('create',code)->>'epoch')::uuid;
    reply jsonb;
begin
    begin
        perform 1 from amr_memory_private.qr_invites;
        raise exception 'Unexpected direct QR table access';
    exception when insufficient_privilege then null;
    end;
    reply := public.amr_qr_pair('issue',first_ticket,code,epoch,packet);
    assert (reply->>'expiresAt')::bigint - (reply->>'serverNow')::bigint between 295000 and 300000;
    assert public.amr_qr_pair('inspect',first_ticket,code) = '{"same":true}'::jsonb;
    assert public.amr_qr_pair('inspect',first_ticket,other) = '{"same":false}'::jsonb;
    assert public.amr_qr_pair('cancel',first_ticket,other) = '{"revoked":false}'::jsonb;
    reply := public.amr_qr_pair('consume',first_ticket,p_claim=>claim);
    assert reply = jsonb_build_object('packet',packet);
    assert public.amr_qr_pair('consume',first_ticket,p_claim=>claim) = reply;
    begin
        perform public.amr_qr_pair('consume',first_ticket,p_claim=>other);
        raise exception 'Second QR claimant was accepted';
    exception when no_data_found then null;
    end;
    perform public.amr_qr_pair('issue',second_ticket,code,epoch,packet);
    begin
        perform public.amr_qr_pair('consume',first_ticket,p_claim=>claim);
        raise exception 'Replaced QR code was accepted';
    exception when no_data_found then null;
    end;
    assert public.amr_qr_pair('cancel',second_ticket,code) = '{"revoked":true}'::jsonb;
    begin
        perform public.amr_qr_pair('consume',second_ticket,p_claim=>claim);
        raise exception 'Cancelled QR code was accepted';
    exception when no_data_found then null;
    end;
    perform public.amr_qr_pair('issue',first_ticket,code,epoch,packet);
    perform public.amr_memory_sync('clear',code,epoch);
    begin
        perform public.amr_qr_pair('consume',first_ticket,p_claim=>claim);
        raise exception 'Pre-clear QR code was accepted';
    exception when no_data_found then null;
    end;
end;
$$;
reset role;
do $$
declare
    code text := replace(gen_random_uuid()::text,'-','');
    epoch uuid := (public.amr_memory_sync('create',code)->>'epoch')::uuid;
    ticket text := repeat('e',64);
begin
    perform public.amr_qr_pair('issue',ticket,code,epoch,repeat('a',59));
    update amr_memory_private.qr_invites set expires_at=clock_timestamp()-interval '1 second'
    where vault_hash=sha256(convert_to(code,'UTF8'));
    begin
        perform public.amr_qr_pair('consume',ticket,p_claim=>repeat('3',32));
        raise exception 'Expired QR code was accepted';
    exception when no_data_found then null;
    end;
end;
$$;
rollback;
