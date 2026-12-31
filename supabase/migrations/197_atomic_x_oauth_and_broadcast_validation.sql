alter table public.tokens
  add column if not exists refresh_lock_id uuid;

comment on column public.tokens.refresh_lock_id is
  'Unique owner token for compare-and-swap protection of X OAuth refresh leases.';

create or replace function public.save_x_oauth_connection(
  p_user_id uuid,
  p_platform_user_id text,
  p_encrypted_access_token text,
  p_encrypted_refresh_token text,
  p_expires_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_connection_id uuid;
  v_connection jsonb;
begin
  if p_user_id is null
     or nullif(btrim(p_platform_user_id), '') is null
     or nullif(p_encrypted_access_token, '') is null
     or nullif(p_encrypted_refresh_token, '') is null
     or p_expires_at is null
     or p_expires_at <= clock_timestamp() then
    raise exception 'Valid X connection credentials are required';
  end if;

  insert into public.connections(
    user_id,
    provider,
    platform_user_id,
    auth_status,
    connected_via,
    updated_at
  )
  values (
    p_user_id,
    'x',
    btrim(p_platform_user_id),
    'active',
    'x_oauth2',
    clock_timestamp()
  )
  on conflict (user_id, provider) do update
    set platform_user_id = excluded.platform_user_id,
        auth_status = 'active',
        connected_via = 'x_oauth2',
        updated_at = clock_timestamp()
  returning id into v_connection_id;

  insert into public.tokens(
    connection_id,
    encrypted_token,
    refresh_token,
    expires_at,
    revoked,
    refresh_locked_until,
    refresh_lock_id
  )
  values (
    v_connection_id,
    p_encrypted_access_token::bytea,
    p_encrypted_refresh_token,
    p_expires_at,
    false,
    null,
    null
  )
  on conflict (connection_id) do update
    set encrypted_token = excluded.encrypted_token,
        refresh_token = excluded.refresh_token,
        expires_at = excluded.expires_at,
        revoked = false,
        refresh_locked_until = null,
        refresh_lock_id = null;

  select jsonb_build_object(
    'id', connection.id,
    'provider', connection.provider,
    'platform_user_id', connection.platform_user_id,
    'auth_status', connection.auth_status,
    'connected_via', connection.connected_via
  )
  into v_connection
  from public.connections connection
  where connection.id = v_connection_id;

  return v_connection;
end;
$$;

create or replace function public.revoke_x_oauth_connection(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if p_user_id is null then
    raise exception 'A user is required to revoke X posting access';
  end if;

  update public.tokens token
  set revoked = true,
      refresh_locked_until = null,
      refresh_lock_id = null
  from public.connections connection
  where token.connection_id = connection.id
    and connection.user_id = p_user_id
    and connection.provider in ('x', 'twitter');

  update public.connections
  set auth_status = 'revoked',
      updated_at = clock_timestamp()
  where user_id = p_user_id
    and provider in ('x', 'twitter');

  return true;
end;
$$;

alter function public.save_x_oauth_connection(uuid, text, text, text, timestamptz) owner to postgres;
alter function public.revoke_x_oauth_connection(uuid) owner to postgres;
revoke all on function public.save_x_oauth_connection(uuid, text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.revoke_x_oauth_connection(uuid) from public, anon, authenticated;
grant execute on function public.save_x_oauth_connection(uuid, text, text, text, timestamptz) to service_role;
grant execute on function public.revoke_x_oauth_connection(uuid) to service_role;

drop function if exists public.claim_x_oauth_token_refresh(uuid);
drop function if exists public.release_x_oauth_token_refresh(uuid);

create function public.claim_x_oauth_token_refresh(p_connection_id uuid, p_lock_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_claimed boolean := false;
begin
  if p_lock_id is null then
    raise exception 'A refresh lease ID is required';
  end if;

  update public.tokens token
  set refresh_locked_until = clock_timestamp() + interval '45 seconds',
      refresh_lock_id = p_lock_id
  from public.connections connection
  where token.connection_id = p_connection_id
    and token.revoked = false
    and (token.refresh_locked_until is null or token.refresh_locked_until <= clock_timestamp())
    and connection.id = token.connection_id
    and connection.provider in ('x', 'twitter')
  returning true into v_claimed;

  return coalesce(v_claimed, false);
end;
$$;

create function public.release_x_oauth_token_refresh(p_connection_id uuid, p_lock_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_released boolean := false;
begin
  update public.tokens token
  set refresh_locked_until = null,
      refresh_lock_id = null
  from public.connections connection
  where token.connection_id = p_connection_id
    and token.refresh_lock_id = p_lock_id
    and connection.id = token.connection_id
    and connection.provider in ('x', 'twitter')
  returning true into v_released;

  return coalesce(v_released, false);
end;
$$;

alter function public.claim_x_oauth_token_refresh(uuid, uuid) owner to postgres;
alter function public.release_x_oauth_token_refresh(uuid, uuid) owner to postgres;
revoke all on function public.claim_x_oauth_token_refresh(uuid, uuid) from public, anon, authenticated;
revoke all on function public.release_x_oauth_token_refresh(uuid, uuid) from public, anon, authenticated;
grant execute on function public.claim_x_oauth_token_refresh(uuid, uuid) to service_role;
grant execute on function public.release_x_oauth_token_refresh(uuid, uuid) to service_role;

create or replace function public.admin_insert_broadcast_notifications(
  p_notifications jsonb,
  p_broadcast_id uuid
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_inserted integer;
begin
  if v_admin_id is null then
    raise exception 'Authentication required';
  end if;

  if not exists (
    select 1
    from public.admin_team admin
    where admin.user_id = v_admin_id
      and admin.status = 'active'
      and (
        admin.role = 'ceo_owner'
        or coalesce(admin.permissions, '{}'::text[]) @> array['all']::text[]
        or coalesce(admin.permissions, '{}'::text[]) @> array['send_notifications']::text[]
      )
  ) then
    raise exception 'Notification permission required';
  end if;

  if p_broadcast_id is null then
    raise exception 'Broadcast ID is required';
  end if;

  if jsonb_typeof(p_notifications) is distinct from 'array' then
    raise exception 'Notifications must be supplied as an array';
  end if;

  if jsonb_array_length(p_notifications) < 1
     or jsonb_array_length(p_notifications) > 100 then
    raise exception 'A batch must contain between 1 and 100 notifications';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_notifications) as item(
      recipient_user_id uuid,
      message text,
      metadata jsonb
    )
    left join public.profiles recipient
      on recipient.id = item.recipient_user_id
    where item.recipient_user_id is null
       or nullif(btrim(item.message), '') is null
       or jsonb_typeof(item.metadata) is distinct from 'object'
       or coalesce(item.metadata ->> 'sender_name', 'Xeevia') not in (
         'Xeevia',
         'Xeevia Support',
         'Xeevia Security',
         'Xeevia Community',
         'Xeevia Wallet',
         'Xeevia Updates'
       )
       or recipient.id is null
       or recipient.account_status is distinct from 'active'
       or recipient.deleted_at is not null
  ) then
    raise exception 'Invalid notification, sender identity, or inactive recipient';
  end if;

  insert into public.notifications(
    recipient_user_id,
    actor_user_id,
    type,
    entity_id,
    message,
    is_read,
    metadata,
    created_at
  )
  select
    item.recipient_user_id,
    null,
    'admin_broadcast',
    gen_random_uuid(),
    item.message,
    false,
    item.metadata || jsonb_build_object(
      'sender_name', coalesce(item.metadata ->> 'sender_name', 'Xeevia'),
      'sender_logo_url', '/logo192.png',
      'broadcast_id', p_broadcast_id
    ),
    now()
  from jsonb_to_recordset(p_notifications) as item(
    recipient_user_id uuid,
    message text,
    metadata jsonb
  );

  get diagnostics v_inserted = row_count;
  return v_inserted;
end;
$$;

alter function public.admin_insert_broadcast_notifications(jsonb, uuid) owner to postgres;
revoke all on function public.admin_insert_broadcast_notifications(jsonb, uuid) from public, anon;
grant execute on function public.admin_insert_broadcast_notifications(jsonb, uuid) to authenticated;

notify pgrst, 'reload schema';
