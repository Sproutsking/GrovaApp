-- Bound X read spend and settle publishing fees through server-authoritative EP (migration 161).

create table if not exists public.x_api_control_config (
  id smallint primary key default 1 check (id = 1),
  daily_read_cap_usd numeric(10, 4) not null default 10 check (daily_read_cap_usd > 0),
  profile_refresh_estimate_usd numeric(10, 4) not null default 0.035 check (profile_refresh_estimate_usd > 0),
  community_sync_estimate_usd numeric(10, 4) not null default 0.135 check (community_sync_estimate_usd > 0),
  text_post_cost_usd numeric(10, 4) not null default 0.015 check (text_post_cost_usd > 0),
  url_post_cost_usd numeric(10, 4) not null default 0.20 check (url_post_cost_usd > 0),
  publish_buffer_pct numeric(5, 2) not null default 25 check (publish_buffer_pct >= 0),
  updated_at timestamptz not null default now()
);

insert into public.x_api_control_config (id)
values (1)
on conflict (id) do nothing;

create table if not exists public.x_api_daily_usage (
  usage_date date primary key,
  estimated_spend_usd numeric(12, 4) not null default 0 check (estimated_spend_usd >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.x_api_sync_control (
  connection_id uuid primary key references public.connections(id) on delete cascade,
  platform_user_id text,
  last_successful_sync_at timestamptz,
  in_flight_until timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.x_publish_ep_charges (
  request_id uuid primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content_type text not null,
  content_id uuid not null,
  fee_ep integer not null check (fee_ep > 0),
  status text not null check (status in ('reserved', 'charged', 'refunded', 'unknown')),
  external_post_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists x_publish_ep_charges_user_created_idx
  on public.x_publish_ep_charges (user_id, created_at desc);
create unique index if not exists x_publish_ep_charges_one_active_content_uidx
  on public.x_publish_ep_charges (user_id, content_type, content_id)
  where status in ('reserved', 'charged', 'unknown');

alter table public.x_api_control_config enable row level security;
alter table public.x_api_daily_usage enable row level security;
alter table public.x_api_sync_control enable row level security;
alter table public.x_publish_ep_charges enable row level security;

revoke all on public.x_api_control_config from public, anon, authenticated;
revoke all on public.x_api_daily_usage from public, anon, authenticated;
revoke all on public.x_api_sync_control from public, anon, authenticated;
revoke all on public.x_publish_ep_charges from public, anon, authenticated;
grant all on public.x_api_control_config to service_role;
grant all on public.x_api_daily_usage to service_role;
grant all on public.x_api_sync_control to service_role;
grant all on public.x_publish_ep_charges to service_role;

create or replace function public.authorize_x_api_sync(
  p_connection_id uuid,
  p_sync_kind text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_id uuid;
  v_platform_user_id text;
  v_is_service boolean := coalesce(auth.role(), '') = 'service_role';
  v_estimate numeric(10, 4);
  v_daily_cap numeric(10, 4);
  v_spent numeric(12, 4);
  v_usage_date date := (now() at time zone 'utc')::date;
  v_control public.x_api_sync_control%rowtype;
begin
  if p_connection_id is null or p_sync_kind is null
     or p_sync_kind not in ('profile_refresh', 'community_sync') then
    return jsonb_build_object('allowed', false, 'error', 'Invalid X sync request.');
  end if;
  if not v_is_service and p_sync_kind <> 'profile_refresh' then
    return jsonb_build_object('allowed', false, 'error', 'Unauthorized X sync request.');
  end if;

  select user_id, platform_user_id into v_owner_id, v_platform_user_id
  from public.connections
  where id = p_connection_id and provider in ('x', 'twitter') and auth_status = 'active';
  if v_owner_id is null then
    return jsonb_build_object('allowed', false, 'error', 'No active X connection was found.');
  end if;
  if not v_is_service and v_owner_id is distinct from auth.uid() then
    return jsonb_build_object('allowed', false, 'error', 'Unauthorized X sync request.');
  end if;

  select
    case p_sync_kind
      when 'profile_refresh' then profile_refresh_estimate_usd
      else community_sync_estimate_usd
    end,
    daily_read_cap_usd
  into v_estimate, v_daily_cap
  from public.x_api_control_config
  where id = 1;
  if not found then
    raise exception 'X API budget configuration is missing';
  end if;

  if p_sync_kind = 'profile_refresh' then
    insert into public.x_api_sync_control (connection_id)
    values (p_connection_id)
    on conflict (connection_id) do nothing;

    select * into v_control
    from public.x_api_sync_control
    where connection_id = p_connection_id
    for update;

    if v_control.platform_user_id is distinct from v_platform_user_id then
      update public.x_api_sync_control
      set platform_user_id = v_platform_user_id,
          last_successful_sync_at = null,
          in_flight_until = null,
          updated_at = now()
      where connection_id = p_connection_id;
      v_control.last_successful_sync_at := null;
      v_control.in_flight_until := null;
    end if;

    if v_control.last_successful_sync_at >= now() - interval '24 hours' then
      return jsonb_build_object(
        'allowed', true,
        'cached', true,
        'lastSyncAt', v_control.last_successful_sync_at
      );
    end if;
    if v_control.in_flight_until > now() then
      return jsonb_build_object('allowed', false, 'error', 'An X profile refresh is already in progress.');
    end if;
  end if;

  insert into public.x_api_daily_usage (usage_date)
  values (v_usage_date)
  on conflict (usage_date) do nothing;

  select estimated_spend_usd into v_spent
  from public.x_api_daily_usage
  where usage_date = v_usage_date
  for update;

  if v_spent + v_estimate > v_daily_cap then
    return jsonb_build_object(
      'allowed', false,
      'error', 'The app-wide daily X API read budget has been reached. Try again after the UTC daily reset.',
      'dailyCapUsd', v_daily_cap,
      'estimatedSpendUsd', v_spent
    );
  end if;

  update public.x_api_daily_usage
  set estimated_spend_usd = estimated_spend_usd + v_estimate,
      updated_at = now()
  where usage_date = v_usage_date;

  if p_sync_kind = 'profile_refresh' then
    update public.x_api_sync_control
    set in_flight_until = now() + interval '10 minutes',
        updated_at = now()
    where connection_id = p_connection_id;
  end if;

  return jsonb_build_object(
    'allowed', true,
    'cached', false,
    'estimatedCostUsd', v_estimate,
    'dailyCapUsd', v_daily_cap,
    'estimatedSpendUsd', v_spent + v_estimate
  );
end;
$$;

create or replace function public.finish_x_api_sync(
  p_connection_id uuid,
  p_succeeded boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner_id uuid;
begin
  select user_id into v_owner_id
  from public.connections
  where id = p_connection_id and provider in ('x', 'twitter');

  if v_owner_id is null then
    raise exception 'X connection was not found';
  end if;
  if coalesce(auth.role(), '') <> 'service_role'
     and v_owner_id is distinct from auth.uid() then
    raise exception 'Unauthorized X sync completion';
  end if;

  update public.x_api_sync_control
  set last_successful_sync_at = case when p_succeeded then now() else last_successful_sync_at end,
      in_flight_until = null,
      updated_at = now()
  where connection_id = p_connection_id;
end;
$$;

create or replace function public.get_x_publish_quote(p_text text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_cost_usd numeric(10, 4);
  v_buffer_pct numeric(5, 2);
  v_has_url boolean := coalesce(p_text, '') ~* 'https?://[^[:space:]]+';
  v_fee_ep integer;
begin
  select
    case when v_has_url then url_post_cost_usd else text_post_cost_usd end,
    publish_buffer_pct
  into v_cost_usd, v_buffer_pct
  from public.x_api_control_config
  where id = 1;
  if not found then
    raise exception 'X publishing pricing configuration is missing';
  end if;

  v_fee_ep := ceil(v_cost_usd * (1 + v_buffer_pct / 100) * 100)::integer;
  return jsonb_build_object(
    'feeEp', v_fee_ep,
    'hasUrl', v_has_url,
    'baseCostUsd', v_cost_usd,
    'bufferPct', v_buffer_pct
  );
end;
$$;

create or replace function public.reserve_x_publish_ep(
  p_request_id uuid,
  p_user_id uuid,
  p_content_type text,
  p_content_id uuid,
  p_text text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_quote jsonb;
  v_fee integer;
  v_balance numeric;
  v_new_balance numeric;
  v_existing public.x_publish_ep_charges%rowtype;
begin
  if p_request_id is null or p_user_id is null or p_content_id is null or p_content_type is null
     or p_content_type not in ('post', 'reel', 'story') then
    return jsonb_build_object('success', false, 'error', 'Invalid X publish billing request.');
  end if;

  select * into v_existing
  from public.x_publish_ep_charges
  where request_id = p_request_id;
  if found then
    if v_existing.user_id <> p_user_id then
      return jsonb_build_object('success', false, 'error', 'Publish request does not match the account.');
    end if;
    return jsonb_build_object(
      'success', true,
      'replayed', true,
      'status', v_existing.status,
      'feeEp', v_existing.fee_ep,
      'externalId', v_existing.external_post_id
    );
  end if;

  perform pg_advisory_xact_lock(hashtextextended(
    p_user_id::text || ':' || p_content_type || ':' || p_content_id::text,
    0
  ));
  select * into v_existing
  from public.x_publish_ep_charges
  where user_id = p_user_id
    and content_type = p_content_type
    and content_id = p_content_id
    and status in ('reserved', 'charged', 'unknown')
  order by created_at desc
  limit 1;
  if found then
    return jsonb_build_object(
      'success', true,
      'replayed', true,
      'status', v_existing.status,
      'feeEp', v_existing.fee_ep,
      'externalId', v_existing.external_post_id
    );
  end if;

  v_quote := public.get_x_publish_quote(p_text);
  v_fee := (v_quote->>'feeEp')::integer;

  insert into public.wallets (user_id, engagement_points)
  values (p_user_id, 0)
  on conflict (user_id) do nothing;

  select coalesce(engagement_points, 0) into v_balance
  from public.wallets
  where user_id = p_user_id
  for update;

  if coalesce(v_balance, 0) < v_fee then
    return jsonb_build_object(
      'success', false,
      'error', 'Insufficient EP to publish to X.',
      'required', v_fee,
      'balance', coalesce(v_balance, 0)
    );
  end if;

  v_new_balance := v_balance - v_fee;
  update public.wallets
  set engagement_points = v_new_balance, updated_at = now()
  where user_id = p_user_id;

  insert into public.x_publish_ep_charges (
    request_id, user_id, content_type, content_id, fee_ep, status
  ) values (
    p_request_id, p_user_id, p_content_type, p_content_id, v_fee, 'reserved'
  );

  insert into public.ep_transactions (user_id, amount, balance_after, type, reason, metadata)
  values (
    p_user_id,
    -v_fee,
    v_new_balance,
    'spend',
    'X post publishing fee',
    jsonb_build_object(
      'provider', 'x',
      'request_id', p_request_id,
      'content_type', p_content_type,
      'content_id', p_content_id,
      'base_cost_usd', v_quote->>'baseCostUsd',
      'buffer_pct', v_quote->>'bufferPct',
      'has_url', v_quote->>'hasUrl'
    )
  );

  return jsonb_build_object('success', true, 'status', 'reserved', 'feeEp', v_fee, 'balance', v_new_balance);
end;
$$;

create or replace function public.settle_x_publish_ep(
  p_request_id uuid,
  p_outcome text,
  p_external_post_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_charge public.x_publish_ep_charges%rowtype;
  v_balance numeric;
  v_new_balance numeric;
begin
  if p_request_id is null or p_outcome is null
     or p_outcome not in ('charged', 'refunded', 'unknown') then
    return jsonb_build_object('success', false, 'error', 'Invalid X publish settlement request.');
  end if;

  select * into v_charge
  from public.x_publish_ep_charges
  where request_id = p_request_id
  for update;
  if not found then
    return jsonb_build_object('success', false, 'error', 'X publish reservation was not found.');
  end if;

  if p_outcome = 'charged' then
    if v_charge.status = 'refunded' then
      return jsonb_build_object('success', false, 'error', 'A refunded X publish cannot be charged.');
    end if;
    update public.x_publish_ep_charges
    set status = 'charged',
        external_post_id = coalesce(p_external_post_id, external_post_id),
        updated_at = now()
    where request_id = p_request_id;
    return jsonb_build_object('success', true, 'status', 'charged', 'feeEp', v_charge.fee_ep);
  end if;

  if p_outcome = 'unknown' then
    if v_charge.status = 'refunded' then
      return jsonb_build_object('success', false, 'error', 'A refunded X publish cannot be marked unknown.');
    end if;
    if v_charge.status = 'charged' then
      return jsonb_build_object('success', true, 'status', 'charged', 'feeEp', v_charge.fee_ep);
    end if;
    update public.x_publish_ep_charges
    set status = 'unknown', updated_at = now()
    where request_id = p_request_id and status <> 'charged';
    return jsonb_build_object('success', true, 'status', 'unknown', 'feeEp', v_charge.fee_ep);
  end if;

  if v_charge.status = 'refunded' then
    return jsonb_build_object('success', true, 'status', 'refunded', 'feeEp', v_charge.fee_ep);
  end if;
  if v_charge.status = 'charged' then
    return jsonb_build_object('success', false, 'error', 'A confirmed X post cannot be refunded.');
  end if;

  select coalesce(engagement_points, 0) into v_balance
  from public.wallets
  where user_id = v_charge.user_id
  for update;
  v_new_balance := coalesce(v_balance, 0) + v_charge.fee_ep;
  update public.wallets
  set engagement_points = v_new_balance, updated_at = now()
  where user_id = v_charge.user_id;
  update public.x_publish_ep_charges
  set status = 'refunded', updated_at = now()
  where request_id = p_request_id;
  insert into public.ep_transactions (user_id, amount, balance_after, type, reason, metadata)
  values (
    v_charge.user_id,
    v_charge.fee_ep,
    v_new_balance,
    'refund',
    'X post publishing refund',
    jsonb_build_object('provider', 'x', 'request_id', p_request_id)
  );
  return jsonb_build_object('success', true, 'status', 'refunded', 'feeEp', v_charge.fee_ep, 'balance', v_new_balance);
end;
$$;

revoke all on function public.authorize_x_api_sync(uuid, text) from public, anon;
revoke all on function public.finish_x_api_sync(uuid, boolean) from public, anon;
revoke all on function public.get_x_publish_quote(text) from public, anon;
revoke all on function public.reserve_x_publish_ep(uuid, uuid, text, uuid, text) from public, anon, authenticated;
revoke all on function public.settle_x_publish_ep(uuid, text, text) from public, anon, authenticated;
grant execute on function public.authorize_x_api_sync(uuid, text) to authenticated, service_role;
grant execute on function public.finish_x_api_sync(uuid, boolean) to authenticated, service_role;
grant execute on function public.get_x_publish_quote(text) to authenticated, service_role;
grant execute on function public.reserve_x_publish_ep(uuid, uuid, text, uuid, text) to service_role;
grant execute on function public.settle_x_publish_ep(uuid, text, text) to service_role;
