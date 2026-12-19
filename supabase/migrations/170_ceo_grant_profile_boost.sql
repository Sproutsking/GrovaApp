alter table public.profile_boosts
  add column if not exists granted_by uuid references auth.users(id);

create or replace function public.admin_grant_profile_boost(
  p_user_id uuid,
  p_tier text,
  p_days integer,
  p_reason text,
  p_confirm boolean default false,
  p_expected_ep_cost integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  caller_id uuid := auth.uid();
  grant_starts_at timestamptz := now();
  grant_expires_at timestamptz;
  monthly_usd numeric;
  tier_ep_bonus integer;
  grant_ep_cost integer;
  grant_usd_cost numeric;
  ceo_ep_balance numeric;
begin
  if caller_id is null or public.current_admin_role() is distinct from 'ceo_owner' then
    raise exception 'Only the CEO can grant premium boosts';
  end if;

  if p_user_id is null then
    raise exception 'A target user is required';
  end if;
  if p_tier not in ('silver', 'gold', 'diamond') then
    raise exception 'Invalid boost tier';
  end if;
  if p_days is null or p_days < 1 or p_days > 3650 then
    raise exception 'Boost duration must be between 1 and 3650 days';
  end if;
  if p_confirm is true and (p_reason is null or length(trim(p_reason)) < 4 or length(trim(p_reason)) > 500) then
    raise exception 'Grant reason must contain between 4 and 500 characters';
  end if;
  if p_confirm is true and p_expected_ep_cost is null then
    raise exception 'A confirmed price quote is required';
  end if;

  select usd_equiv, ep_bonus_pct
  into monthly_usd, tier_ep_bonus
  from public.boost_ep_prices
  where tier = p_tier and billing = 'monthly'
  for share;
  if not found or monthly_usd is null or monthly_usd <= 0 then
    raise exception 'Monthly USD price is not configured for this boost tier';
  end if;

  grant_ep_cost := ceil(monthly_usd * p_days / 30 * 100)::integer;
  grant_usd_cost := grant_ep_cost / 100.0;
  grant_expires_at := grant_starts_at + make_interval(days => p_days);

  if p_confirm is true and p_expected_ep_cost <> grant_ep_cost then
    raise exception 'Boost price changed; request a new quote before confirming';
  end if;

  if p_confirm is true then
    perform 1
    from public.profiles
    where id = p_user_id and deleted_at is null and account_status = 'active'
    for update;
  else
    perform 1
    from public.profiles
    where id = p_user_id and deleted_at is null and account_status = 'active';
  end if;
  if not found then
    raise exception 'Target user is not active or was not found';
  end if;

  if p_confirm is not true then
    return jsonb_build_object(
      'success', true,
      'quote', true,
      'tier', p_tier,
      'days', p_days,
      'price_usd', grant_usd_cost,
      'ep_cost', grant_ep_cost
    );
  end if;

  select coalesce(engagement_points, 0)
  into ceo_ep_balance
  from public.profiles
  where id = caller_id
  for update;
  if not found then
    raise exception 'CEO profile was not found';
  end if;
  if ceo_ep_balance < grant_ep_cost then
    raise exception 'Insufficient CEO EP balance: % available, % required', ceo_ep_balance, grant_ep_cost;
  end if;

  update public.profiles
  set engagement_points = ceo_ep_balance - grant_ep_cost,
      updated_at = grant_starts_at
  where id = caller_id;

  insert into public.ep_transactions (
    user_id,
    amount,
    balance_after,
    type,
    reason,
    metadata
  )
  values (
    caller_id,
    -grant_ep_cost,
    ceo_ep_balance - grant_ep_cost,
    'spend',
    'CEO premium boost grant',
    jsonb_build_object(
      'target_user_id', p_user_id,
      'tier', p_tier,
      'duration_days', p_days,
      'usd_equivalent', grant_usd_cost,
      'ep_per_usd', 100,
      'source', 'admin_premium_boost_grant'
    )
  );

  update public.profile_boosts
  set status = 'expired',
      updated_at = grant_starts_at
  where user_id = p_user_id
    and is_system_grant
    and status = 'active'
    and expires_at > grant_starts_at;

  insert into public.profile_boosts (
    user_id,
    boost_tier,
    billing,
    price_usd,
    ep_bonus_pct,
    starts_at,
    expires_at,
    status,
    auto_renew,
    ep_cost,
    is_system_grant,
    grant_reason,
    granted_by,
    updated_at
  )
  values (
    p_user_id,
    p_tier,
    'monthly',
    grant_usd_cost,
    tier_ep_bonus,
    grant_starts_at,
    grant_expires_at,
    'active',
    false,
    grant_ep_cost,
    true,
    trim(p_reason),
    caller_id,
    grant_starts_at
  );

  update public.profiles
  set subscription_tier = p_tier,
      subscription_expires = grant_expires_at,
      updated_at = grant_starts_at
  where id = p_user_id;

  return jsonb_build_object(
    'success', true,
    'user_id', p_user_id,
    'tier', p_tier,
    'days', p_days,
    'price_usd', grant_usd_cost,
    'ep_cost', grant_ep_cost,
    'ceo_ep_balance_after', ceo_ep_balance - grant_ep_cost,
    'expires_at', grant_expires_at
  );
end;
$$;

revoke all on function public.admin_grant_profile_boost(uuid, text, integer, text, boolean, integer) from public, anon;
grant execute on function public.admin_grant_profile_boost(uuid, text, integer, text, boolean, integer) to authenticated;
