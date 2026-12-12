-- The QR fragment holds the encryption key. Only the ticket digest and an
-- AES-GCM encrypted copy of the existing private link code are stored here.
create table amr_memory_private.qr_invites (
    vault_hash bytea primary key references amr_memory_private.vaults(code_hash) on delete cascade,
    epoch uuid not null,
    ticket_hash bytea not null unique,
    packet text not null,
    claim_hash bytea,
    expires_at timestamptz not null
);
create index amr_qr_invites_expires on amr_memory_private.qr_invites(expires_at);
alter table amr_memory_private.qr_invites enable row level security;
revoke all on amr_memory_private.qr_invites from public, anon, authenticated;

create function public.amr_qr_pair(
    p_action text,
    p_ticket text,
    p_code text default null,
    p_epoch uuid default null,
    p_packet text default null,
    p_claim text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    ticket bytea;
    vault bytea;
    owner_hash bytea;
    vault_epoch uuid;
    deadline timestamptz;
    encrypted text;
begin
    if p_action is null or p_action not in ('issue','consume','inspect','cancel')
       or p_ticket is null or p_ticket !~ '^[0-9a-f]{64}$'
       or (p_action in ('issue','inspect','cancel') and coalesce(p_code,'') !~ '^[0-9a-f]{32}$') then
        raise exception 'Invalid QR request' using errcode = '22023';
    end if;
    ticket := sha256(convert_to(p_ticket,'UTF8'));
    if p_action in ('issue','inspect','cancel') then
        owner_hash := sha256(convert_to(p_code,'UTF8'));
    end if;

    if p_action = 'issue' then
        if p_epoch is null or p_packet is null or p_packet !~ '^[A-Za-z0-9_-]{59}$' then
            raise exception 'Invalid QR packet' using errcode = '22023';
        end if;
        -- Keep the QR and clear operations in the same vault lock order.
        select v.epoch into vault_epoch from amr_memory_private.vaults v
        where v.code_hash = owner_hash for update;
        if vault_epoch is distinct from p_epoch then
            raise exception 'Device history changed' using errcode = 'P0001';
        end if;
        deadline := clock_timestamp() + interval '5 minutes';
        insert into amr_memory_private.qr_invites(vault_hash,epoch,ticket_hash,packet,expires_at)
        values (owner_hash,vault_epoch,ticket,p_packet,deadline)
        on conflict (vault_hash) do update set epoch=excluded.epoch,ticket_hash=excluded.ticket_hash,
            packet=excluded.packet,expires_at=excluded.expires_at,claim_hash=null;
        -- Expiry is always enforced on read. Reclaim expired ciphertext in small
        -- batches without requiring a scheduler or waiting on another issuer.
        delete from amr_memory_private.qr_invites where vault_hash in (
            select i.vault_hash from amr_memory_private.qr_invites i
            where i.expires_at <= clock_timestamp() order by i.expires_at limit 32 for update skip locked
        );
        return jsonb_build_object('expiresAt',floor(extract(epoch from deadline)*1000)::bigint,
            'serverNow',floor(extract(epoch from clock_timestamp())*1000)::bigint);
    elsif p_action = 'cancel' then
        delete from amr_memory_private.qr_invites
        where vault_hash=owner_hash and ticket_hash=ticket;
        return jsonb_build_object('revoked',found);
    end if;

    select v.code_hash into vault from amr_memory_private.qr_invites i
    join amr_memory_private.vaults v on v.code_hash=i.vault_hash and v.epoch=i.epoch
    where i.ticket_hash=ticket and i.expires_at > clock_timestamp() for share of v;
    if vault is null then
        raise exception 'QR unavailable' using errcode = 'P0002';
    end if;
    if p_action = 'inspect' then
        return jsonb_build_object('same',vault=owner_hash);
    end if;
    if p_claim is null or p_claim !~ '^[0-9a-f]{32}$' then
        raise exception 'Invalid QR claim' using errcode = '22023';
    end if;
    -- A retry from the original browser can recover a lost HTTP response.
    -- Concurrent requests from different browsers cannot both claim the row.
    update amr_memory_private.qr_invites i set claim_hash=sha256(convert_to(p_claim,'UTF8'))
    where i.vault_hash=vault and i.ticket_hash=ticket and i.expires_at > clock_timestamp()
      and (i.claim_hash is null or i.claim_hash=sha256(convert_to(p_claim,'UTF8')))
    returning i.packet into encrypted;
    if encrypted is null then
        raise exception 'QR unavailable' using errcode = 'P0002';
    end if;
    return jsonb_build_object('packet',encrypted);
end;
$$;
revoke all on function public.amr_qr_pair(text,text,text,uuid,text,text) from public;
grant execute on function public.amr_qr_pair(text,text,text,uuid,text,text) to anon, authenticated;
notify pgrst, 'reload schema';
