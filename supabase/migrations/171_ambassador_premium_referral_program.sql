create table if not exists public.ambassador_program_settings (
  id boolean primary key default true check (id),
  active_model text not null default 'premium_referral'
    check (active_model in ('commission', 'premium_referral')),
  tier_settings jsonb not null default '{
    "silver": {"referrals": 3, "days": 30},
    "gold": {"referrals": 10, "days": 30},
    "diamond": {"referrals": 25, "days": 30}
  }'::jsonb,
  ceo_ep_credit_limit integer not null default 25000
    check (ceo_ep_credit_limit between 0 and 25000),
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

insert into public.ambassador_program_settings (id)
values (true)
on conflict (id) do nothing;

alter table public.profile_boosts
  add column if not exists granted_by uuid references auth.users(id);

create table if not exists public.ambassador_missions (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 3 and 100),
  description text not null check (length(trim(description)) between 3 and 1000),
  proof_instructions text not null default '',
  reward_tier text not null check (reward_tier in ('silver', 'gold', 'diamond')),
  reward_days integer not null check (reward_days between 1 and 3650),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.premium_referral_progress (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  invite_code_id uuid not null unique references public.invite_codes(id),
  current_tier text not null default 'none'
    check (current_tier in ('none', 'silver', 'gold', 'diamond')),
  progress_tier text default 'silver'
    check (progress_tier is null or progress_tier in ('silver', 'gold', 'diamond')),
  progress_count integer not null default 0 check (progress_count >= 0),
  gate_status text not null default 'open'
    check (gate_status in ('open', 'proof_required', 'proof_pending', 'complete')),
  reward_pending boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.premium_referrals (
  id uuid primary key default gen_random_uuid(),
  ambassador_user_id uuid not null references public.profiles(id) on delete cascade,
  invite_code_id uuid not null references public.invite_codes(id),
  referred_user_id uuid not null unique references public.profiles(id) on delete cascade,
  progress_tier text check (progress_tier in ('silver', 'gold', 'diamond')),
  created_at timestamptz not null default now()
);

create index if not exists premium_referrals_ambassador_created_idx
  on public.premium_referrals (ambassador_user_id, created_at desc);

create table if not exists public.ambassador_premium_awards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  award_tier text not null check (award_tier in ('silver', 'gold', 'diamond')),
  reward_days integer not null check (reward_days between 1 and 3650),
  source text not null check (source in ('referral_milestone', 'mission')),
  source_id uuid,
  boost_id uuid references public.profile_boosts(id),
  ep_cost integer not null check (ep_cost > 0),
  usd_equivalent numeric not null check (usd_equivalent > 0),
  created_at timestamptz not null default now(),
  unique (user_id, award_tier, source, source_id)
);

create unique index if not exists ambassador_referral_award_once_idx
  on public.ambassador_premium_awards (user_id, award_tier)
  where source = 'referral_milestone';

create table if not exists public.ambassador_mission_claims (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.ambassador_missions(id),
  user_id uuid not null references public.profiles(id) on delete cascade,
  proof_url text not null check (length(trim(proof_url)) between 8 and 2048),
  proof_note text not null default '' check (length(proof_note) <= 1000),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  review_note text not null default '',
  award_id uuid references public.ambassador_premium_awards(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (mission_id, user_id)
);

create table if not exists public.premium_referral_proofs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  shown_tier text not null check (shown_tier in ('silver', 'gold')),
  next_tier text not null check (next_tier in ('gold', 'diamond')),
  post_url text not null check (length(trim(post_url)) between 8 and 2048),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  review_note text not null default '',
  created_at timestamptz not null default now()
);

alter table public.ambassador_program_settings enable row level security;
alter table public.ambassador_missions enable row level security;
alter table public.premium_referral_progress enable row level security;
alter table public.premium_referrals enable row level security;
alter table public.ambassador_premium_awards enable row level security;
alter table public.ambassador_mission_claims enable row level security;
alter table public.premium_referral_proofs enable row level security;

drop policy if exists ambassador_settings_admin_read on public.ambassador_program_settings;
create policy ambassador_settings_admin_read on public.ambassador_program_settings
  for select to authenticated using (public.current_admin_role() = 'ceo_owner');

drop policy if exists ambassador_missions_read on public.ambassador_missions;
create policy ambassador_missions_read on public.ambassador_missions
  for select to authenticated using (is_active or public.current_admin_role() = 'ceo_owner');

drop policy if exists premium_referral_progress_owner_read on public.premium_referral_progress;
create policy premium_referral_progress_owner_read on public.premium_referral_progress
  for select to authenticated using (user_id = auth.uid() or public.current_admin_role() = 'ceo_owner');

drop policy if exists premium_referrals_owner_read on public.premium_referrals;
create policy premium_referrals_owner_read on public.premium_referrals
  for select to authenticated using (ambassador_user_id = auth.uid() or public.current_admin_role() = 'ceo_owner');

drop policy if exists ambassador_awards_owner_read on public.ambassador_premium_awards;
create policy ambassador_awards_owner_read on public.ambassador_premium_awards
  for select to authenticated using (user_id = auth.uid() or public.current_admin_role() = 'ceo_owner');

drop policy if exists ambassador_claims_owner_read on public.ambassador_mission_claims;
create policy ambassador_claims_owner_read on public.ambassador_mission_claims
  for select to authenticated using (user_id = auth.uid() or public.current_admin_role() = 'ceo_owner');

drop policy if exists ambassador_proofs_owner_read on public.premium_referral_proofs;
create policy ambassador_proofs_owner_read on public.premium_referral_proofs
  for select to authenticated using (user_id = auth.uid() or public.current_admin_role() = 'ceo_owner');

revoke all on public.ambassador_program_settings from anon, authenticated;
grant select on public.ambassador_program_settings to authenticated;
revoke all on public.ambassador_missions from anon, authenticated;
grant select on public.ambassador_missions to authenticated;
revoke all on public.premium_referral_progress from anon, authenticated;
grant select on public.premium_referral_progress to authenticated;
revoke all on public.premium_referrals from anon, authenticated;
grant select on public.premium_referrals to authenticated;
revoke all on public.ambassador_premium_awards from anon, authenticated;
grant select on public.ambassador_premium_awards to authenticated;
revoke all on public.ambassador_mission_claims from anon, authenticated;
grant select on public.ambassador_mission_claims to authenticated;
revoke all on public.premium_referral_proofs from anon, authenticated;
grant select on public.premium_referral_proofs to authenticated;

alter table public.profiles
  drop constraint if exists profiles_engagement_points_check;

create or replace function public.guard_ceo_negative_ep_balance()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  credit_limit integer;
begin
  if new.engagement_points < 0 and (
    tg_op = 'INSERT'
    or (tg_op = 'UPDATE' and new.engagement_points is distinct from old.engagement_points)
  ) then
    if current_setting('xeevia.allow_ceo_ep_credit', true) is distinct from 'on'
       or not exists (
         select 1
         from public.admin_team
         where user_id = new.id
           and role = 'ceo_owner'
           and status = 'active'
       ) then
      raise exception 'Negative EP balances are restricted to the CEO credit facility';
    end if;

    select ceo_ep_credit_limit
      into credit_limit
    from public.ambassador_program_settings
    where id = true;

    if new.engagement_points < -coalesce(credit_limit, 25000) then
      raise exception 'CEO EP credit limit reached';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_ceo_negative_ep_guard on public.profiles;
create trigger profiles_ceo_negative_ep_guard
  before insert or update of engagement_points on public.profiles
  for each row execute function public.guard_ceo_negative_ep_balance();

revoke all on function public.guard_ceo_negative_ep_balance() from public, anon, authenticated;

create or replace function public.issue_ceo_funded_boost(
  p_user_id uuid,
  p_tier text,
  p_days integer,
  p_reason text,
  p_source text,
  p_source_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  ceo_id uuid;
  ceo_balance numeric;
  credit_limit integer;
  monthly_usd numeric;
  bonus_pct integer;
  ep_cost integer;
  usd_cost numeric;
  started_at timestamptz := now();
  expires_at timestamptz;
  inserted_boost_id uuid;
  inserted_award_id uuid;
begin
  if p_user_id is null or p_tier not in ('silver', 'gold', 'diamond')
     or p_days is null or p_days < 1 or p_days > 3650
     or p_reason is null or length(trim(p_reason)) < 4 or length(trim(p_reason)) > 500
     or p_source is null
     or p_source not in ('ceo_admin_grant', 'referral_milestone', 'mission') then
    raise exception 'Invalid boost grant parameters';
  end if;
  if p_source in ('referral_milestone', 'mission')
     and not exists (
       select 1 from public.ambassador_program_settings
       where id = true and active_model = 'premium_referral'
     ) then
    raise exception 'Premium referral rewards are not active';
  end if;

  perform 1 from public.profiles
  where id = p_user_id and deleted_at is null and account_status = 'active';
  if not found then raise exception 'Recipient is not active'; end if;

  select usd_equiv, ep_bonus_pct
    into monthly_usd, bonus_pct
  from public.boost_ep_prices
  where tier = p_tier and billing = 'monthly'
  for share;
  if not found or monthly_usd is null or monthly_usd <= 0 then
    raise exception 'Monthly USD price is not configured for this boost tier';
  end if;

  ep_cost := ceil(monthly_usd * p_days / 30 * 100)::integer;
  usd_cost := ep_cost / 100.0;
  expires_at := started_at + make_interval(days => p_days);

  select user_id into ceo_id
  from public.admin_team
  where role = 'ceo_owner' and status = 'active'
  order by created_at
  limit 1
  for update;
  if not found then raise exception 'Active CEO account is missing'; end if;

  select coalesce(engagement_points, 0)
    into ceo_balance
  from public.profiles
  where id = ceo_id
  for update;
  if not found then raise exception 'CEO profile is missing'; end if;

  select ceo_ep_credit_limit
    into credit_limit
  from public.ambassador_program_settings
  where id = true;
  credit_limit := coalesce(credit_limit, 25000);
  if ceo_balance - ep_cost < -credit_limit then
    raise exception 'CEO EP credit limit reached: balance %, cost %, limit -% EP',
      ceo_balance, ep_cost, credit_limit;
  end if;

  perform set_config('xeevia.allow_ceo_ep_credit', 'on', true);
  update public.profiles
  set engagement_points = ceo_balance - ep_cost,
      updated_at = started_at
  where id = ceo_id;
  perform set_config('xeevia.allow_ceo_ep_credit', 'off', true);

  insert into public.ep_transactions (
    user_id, amount, balance_after, type, reason, metadata
  )
  values (
    ceo_id,
    -ep_cost,
    ceo_balance - ep_cost,
    'spend',
    p_reason,
    jsonb_build_object(
      'recipient_id', p_user_id,
      'tier', p_tier,
      'duration_days', p_days,
      'usd_equivalent', usd_cost,
      'ep_per_usd', 100,
      'source', p_source,
      'source_id', p_source_id,
      'credit_balance_after', least(ceo_balance - ep_cost, 0)
    )
  );

  update public.profile_boosts
  set status = 'expired', updated_at = started_at
  where user_id = p_user_id
    and is_system_grant
    and status = 'active'
    and expires_at > started_at;

  insert into public.profile_boosts (
    user_id, boost_tier, billing, price_usd, ep_bonus_pct,
    starts_at, expires_at, status, auto_renew, ep_cost,
    is_system_grant, grant_reason, granted_by, updated_at
  )
  values (
    p_user_id, p_tier, 'monthly', usd_cost, bonus_pct,
    started_at, expires_at, 'active', false, ep_cost,
    true, trim(p_reason), ceo_id, started_at
  )
  returning id into inserted_boost_id;

  update public.profiles
  set subscription_tier = p_tier,
      subscription_expires = expires_at,
      updated_at = started_at
  where id = p_user_id;

  if p_source in ('referral_milestone', 'mission') then
    insert into public.ambassador_premium_awards (
      user_id, award_tier, reward_days, source, source_id,
      boost_id, ep_cost, usd_equivalent
    )
    values (
      p_user_id, p_tier, p_days, p_source, p_source_id,
      inserted_boost_id, ep_cost, usd_cost
    )
    returning id into inserted_award_id;
  end if;

  return jsonb_build_object(
    'success', true,
    'boost_id', inserted_boost_id,
    'award_id', inserted_award_id,
    'tier', p_tier,
    'days', p_days,
    'ep_cost', ep_cost,
    'price_usd', usd_cost,
    'expires_at', expires_at,
    'ceo_ep_balance_after', ceo_balance - ep_cost
  );
end;
$$;

revoke all on function public.issue_ceo_funded_boost(uuid, text, integer, text, text, uuid) from public, anon, authenticated;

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
set search_path = pg_catalog, public, pg_temp
as $$
declare
  price_usd numeric;
  ep_cost integer;
  monthly_usd numeric;
begin
  if auth.uid() is null or public.current_admin_role() is distinct from 'ceo_owner' then
    raise exception 'Only the CEO can grant premium boosts';
  end if;
  if p_user_id is null or p_tier not in ('silver', 'gold', 'diamond')
     or p_days is null or p_days < 1 or p_days > 3650 then
    raise exception 'Invalid boost grant parameters';
  end if;
  perform 1 from public.profiles
  where id = p_user_id and deleted_at is null and account_status = 'active';
  if not found then raise exception 'Target user is not active or was not found'; end if;
  if p_confirm is true and (p_reason is null or length(trim(p_reason)) < 4 or length(trim(p_reason)) > 500) then
    raise exception 'Grant reason must contain between 4 and 500 characters';
  end if;

  select usd_equiv into monthly_usd
  from public.boost_ep_prices
  where tier = p_tier and billing = 'monthly'
  for share;
  if not found or monthly_usd is null or monthly_usd <= 0 then
    raise exception 'Monthly USD price is not configured for this boost tier';
  end if;
  ep_cost := ceil(monthly_usd * p_days / 30 * 100)::integer;
  price_usd := ep_cost / 100.0;

  if p_confirm is not true then
    return jsonb_build_object('success', true, 'quote', true, 'tier', p_tier, 'days', p_days, 'ep_cost', ep_cost, 'price_usd', price_usd);
  end if;
  if p_expected_ep_cost is null or p_expected_ep_cost <> ep_cost then
    raise exception 'Boost price changed; request a new quote before confirming';
  end if;

  return public.issue_ceo_funded_boost(
    p_user_id, p_tier, p_days, trim(p_reason), 'ceo_admin_grant', null
  );
end;
$$;

revoke all on function public.admin_grant_profile_boost(uuid, text, integer, text, boolean, integer) from public, anon;
grant execute on function public.admin_grant_profile_boost(uuid, text, integer, text, boolean, integer) to authenticated;

create or replace function public.admin_set_ambassador_program_settings(
  p_active_model text,
  p_tier_settings jsonb,
  p_ceo_ep_credit_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  tier_name text;
  tier_rule jsonb;
  ceo_balance numeric;
begin
  if auth.uid() is null or public.current_admin_role() is distinct from 'ceo_owner' then
    raise exception 'CEO authorization required';
  end if;
  if p_active_model not in ('commission', 'premium_referral') then
    raise exception 'Select a valid ambassador model';
  end if;
  if p_ceo_ep_credit_limit is null or p_ceo_ep_credit_limit < 0 or p_ceo_ep_credit_limit > 25000 then
    raise exception 'CEO credit limit must be between 0 and 25,000 EP';
  end if;
  if jsonb_typeof(p_tier_settings) is distinct from 'object' then
    raise exception 'Tier settings must be an object';
  end if;

  foreach tier_name in array array['silver', 'gold', 'diamond'] loop
    tier_rule := p_tier_settings -> tier_name;
    if jsonb_typeof(tier_rule) is distinct from 'object'
       or coalesce((tier_rule ->> 'referrals')::integer, 0) < 1
       or coalesce((tier_rule ->> 'referrals')::integer, 0) > 100000
       or coalesce((tier_rule ->> 'days')::integer, 0) < 1
       or coalesce((tier_rule ->> 'days')::integer, 0) > 3650 then
      raise exception 'Each tier needs 1–100,000 referrals and 1–3,650 boost days';
    end if;
  end loop;

  select coalesce(p.engagement_points, 0)
    into ceo_balance
  from public.profiles p
  join public.admin_team a on a.user_id = p.id
  where a.role = 'ceo_owner' and a.status = 'active'
  order by a.created_at
  limit 1
  for update of p;
  if ceo_balance is null then raise exception 'Active CEO profile is missing'; end if;
  if ceo_balance < -p_ceo_ep_credit_limit then
    raise exception 'Credit limit cannot be set above the current CEO debt';
  end if;

  insert into public.ambassador_program_settings (
    id, active_model, tier_settings, ceo_ep_credit_limit, updated_by, updated_at
  )
  values (true, p_active_model, p_tier_settings, p_ceo_ep_credit_limit, auth.uid(), now())
  on conflict (id) do update
  set active_model = excluded.active_model,
      tier_settings = excluded.tier_settings,
      ceo_ep_credit_limit = excluded.ceo_ep_credit_limit,
      updated_by = excluded.updated_by,
      updated_at = excluded.updated_at;

  return jsonb_build_object('success', true, 'active_model', p_active_model);
end;
$$;

create or replace function public.admin_save_ambassador_mission(
  p_id uuid,
  p_title text,
  p_description text,
  p_proof_instructions text,
  p_reward_tier text,
  p_reward_days integer,
  p_is_active boolean
)
returns public.ambassador_missions
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  mission public.ambassador_missions;
begin
  if auth.uid() is null or public.current_admin_role() is distinct from 'ceo_owner' then
    raise exception 'CEO authorization required';
  end if;
  if nullif(trim(p_title), '') is null or length(trim(p_title)) > 100
     or nullif(trim(p_description), '') is null or length(trim(p_description)) > 1000
     or length(coalesce(p_proof_instructions, '')) > 1000
     or p_reward_tier not in ('silver', 'gold', 'diamond')
     or p_reward_days is null or p_reward_days < 1 or p_reward_days > 3650 then
    raise exception 'Mission details, reward tier, and duration are invalid';
  end if;

  if p_id is null then
    insert into public.ambassador_missions (
      title, description, proof_instructions, reward_tier, reward_days,
      is_active, created_by, created_at, updated_at
    )
    values (
      trim(p_title), trim(p_description), coalesce(trim(p_proof_instructions), ''),
      p_reward_tier, p_reward_days, coalesce(p_is_active, true),
      auth.uid(), now(), now()
    )
    returning * into mission;
  else
    update public.ambassador_missions
    set title = trim(p_title),
        description = trim(p_description),
        proof_instructions = coalesce(trim(p_proof_instructions), ''),
        reward_tier = p_reward_tier,
        reward_days = p_reward_days,
        is_active = coalesce(p_is_active, false),
        updated_at = now()
    where id = p_id
    returning * into mission;
    if not found then raise exception 'Mission not found'; end if;
  end if;
  return mission;
end;
$$;

create or replace function public.get_ambassador_program_config()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  config public.ambassador_program_settings;
  missions jsonb;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into config from public.ambassador_program_settings where id = true;
  select coalesce(jsonb_agg(to_jsonb(m) order by m.sort_order, m.created_at), '[]'::jsonb)
    into missions
  from public.ambassador_missions m
  where m.is_active or public.current_admin_role() = 'ceo_owner';
  return jsonb_build_object(
    'active_model', config.active_model,
    'tier_settings', config.tier_settings,
    'missions', missions
  );
end;
$$;

create or replace function public.submit_ambassador_mission_claim(
  p_mission_id uuid,
  p_proof_url text,
  p_proof_note text default ''
)
returns public.ambassador_mission_claims
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  claim public.ambassador_mission_claims;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not exists (
    select 1 from public.ambassador_program_settings
    where id = true and active_model = 'premium_referral'
  ) then
    raise exception 'Premium referral missions are not active';
  end if;
  if p_proof_url !~ '^https://[^[:space:]]+$' or length(p_proof_url) > 2048 then
    raise exception 'Submit a valid HTTPS proof link';
  end if;
  if length(coalesce(p_proof_note, '')) > 1000 then raise exception 'Proof note is too long'; end if;
  if not exists (select 1 from public.ambassador_missions where id = p_mission_id and is_active) then
    raise exception 'Mission is not active';
  end if;

  insert into public.ambassador_mission_claims (
    mission_id, user_id, proof_url, proof_note, status, created_at, updated_at
  )
  values (p_mission_id, auth.uid(), trim(p_proof_url), coalesce(trim(p_proof_note), ''), 'pending', now(), now())
  on conflict (mission_id, user_id) do update
  set proof_url = excluded.proof_url,
      proof_note = excluded.proof_note,
      status = 'pending',
      reviewed_by = null,
      reviewed_at = null,
      review_note = '',
      award_id = null,
      updated_at = now()
  where public.ambassador_mission_claims.status = 'rejected'
  returning * into claim;

  if not found then raise exception 'This mission already has a pending or approved submission'; end if;
  return claim;
end;
$$;

create or replace function public.submit_premium_referral_tier_proof(p_post_url text)
returns public.premium_referral_proofs
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  progress public.premium_referral_progress;
  proof public.premium_referral_proofs;
  shown text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_post_url !~ '^https://(www[.])?(x[.]com|twitter[.]com)/[^[:space:]]+$'
     or length(p_post_url) > 2048 then
    raise exception 'Submit the public X post link containing your premium profile screenshot';
  end if;
  select * into progress
  from public.premium_referral_progress
  where user_id = auth.uid()
  for update;
  if not found or progress.gate_status <> 'proof_required' then
    raise exception 'A tier share proof is not currently required';
  end if;
  shown := progress.current_tier;

  insert into public.premium_referral_proofs (
    user_id, shown_tier, next_tier, post_url, status
  )
  values (auth.uid(), shown, progress.progress_tier, trim(p_post_url), 'pending')
  returning * into proof;

  update public.premium_referral_progress
  set gate_status = 'proof_pending', updated_at = now()
  where user_id = auth.uid();
  return proof;
end;
$$;

create or replace function public.admin_review_ambassador_mission_claim(
  p_claim_id uuid,
  p_approve boolean,
  p_note text default ''
)
returns public.ambassador_mission_claims
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  claim public.ambassador_mission_claims;
  mission public.ambassador_missions;
  grant_result jsonb;
begin
  if auth.uid() is null or public.current_admin_role() is distinct from 'ceo_owner' then
    raise exception 'CEO authorization required';
  end if;
  if p_approve and not exists (
    select 1 from public.ambassador_program_settings
    where id = true and active_model = 'premium_referral'
  ) then
    raise exception 'Premium referral missions are not active';
  end if;
  select * into claim from public.ambassador_mission_claims where id = p_claim_id for update;
  if not found or claim.status <> 'pending' then raise exception 'Pending mission submission not found'; end if;
  if length(coalesce(p_note, '')) > 1000 then raise exception 'Review note is too long'; end if;

  if p_approve then
    select * into mission from public.ambassador_missions where id = claim.mission_id;
    grant_result := public.issue_ceo_funded_boost(
      claim.user_id,
      mission.reward_tier,
      mission.reward_days,
      'Ambassador mission reward: ' || mission.title,
      'mission',
      claim.id
    );
    update public.ambassador_mission_claims
    set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(),
        review_note = coalesce(trim(p_note), ''), award_id = (grant_result ->> 'award_id')::uuid,
        updated_at = now()
    where id = claim.id
    returning * into claim;
  else
    update public.ambassador_mission_claims
    set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now(),
        review_note = coalesce(trim(p_note), ''), updated_at = now()
    where id = claim.id
    returning * into claim;
  end if;
  return claim;
end;
$$;

create or replace function public.admin_review_premium_referral_proof(
  p_proof_id uuid,
  p_approve boolean,
  p_note text default ''
)
returns public.premium_referral_proofs
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  proof public.premium_referral_proofs;
begin
  if auth.uid() is null or public.current_admin_role() is distinct from 'ceo_owner' then
    raise exception 'CEO authorization required';
  end if;
  if p_approve and not exists (
    select 1 from public.ambassador_program_settings
    where id = true and active_model = 'premium_referral'
  ) then
    raise exception 'Premium referral tier proofs are not active';
  end if;
  select * into proof from public.premium_referral_proofs where id = p_proof_id for update;
  if not found or proof.status <> 'pending' then raise exception 'Pending tier proof not found'; end if;
  if length(coalesce(p_note, '')) > 1000 then raise exception 'Review note is too long'; end if;

  update public.premium_referral_progress
  set gate_status = case when p_approve then 'open' else 'proof_required' end,
      progress_count = case when p_approve then 0 else progress_count end,
      updated_at = now()
  where user_id = proof.user_id
    and gate_status = 'proof_pending'
    and current_tier = proof.shown_tier
    and progress_tier = proof.next_tier;
  if not found then raise exception 'The user is no longer waiting on this tier proof'; end if;

  update public.premium_referral_proofs
  set status = case when p_approve then 'approved' else 'rejected' end,
      reviewed_by = auth.uid(), reviewed_at = now(),
      review_note = coalesce(trim(p_note), '')
  where id = proof.id
  returning * into proof;
  return proof;
end;
$$;

create or replace function public.process_premium_referral_award(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  progress public.premium_referral_progress;
  settings public.ambassador_program_settings;
  tier_rule jsonb;
  grant_result jsonb;
begin
  select * into settings from public.ambassador_program_settings where id = true;
  if settings.active_model <> 'premium_referral' then
    return jsonb_build_object('success', false, 'error', 'Premium referrals are not the active program');
  end if;

  select * into progress from public.premium_referral_progress
  where user_id = p_user_id for update;
  if not found or progress.progress_tier is null then
    return jsonb_build_object('success', false, 'error', 'No premium referral reward is ready');
  end if;

  tier_rule := settings.tier_settings -> progress.progress_tier;
  if progress.progress_count < (tier_rule ->> 'referrals')::integer then
    update public.premium_referral_progress
    set reward_pending = false, updated_at = now()
    where user_id = p_user_id;
    return jsonb_build_object('success', false, 'error', 'Referral milestone is incomplete');
  end if;

  begin
    grant_result := public.issue_ceo_funded_boost(
      p_user_id,
      progress.progress_tier,
      (tier_rule ->> 'days')::integer,
      'Premium referral milestone: ' || progress.progress_tier,
      'referral_milestone',
      null
    );

    update public.premium_referral_progress
    set current_tier = progress.progress_tier,
        progress_tier = case progress.progress_tier when 'silver' then 'gold' when 'gold' then 'diamond' else null end,
        progress_count = 0,
        gate_status = case progress.progress_tier when 'diamond' then 'complete' else 'proof_required' end,
        reward_pending = false,
        updated_at = now()
    where user_id = p_user_id;

    return grant_result || jsonb_build_object('success', true);
  exception when others then
    update public.premium_referral_progress
    set updated_at = now()
    where user_id = p_user_id;
    return jsonb_build_object('success', false, 'error', sqlerrm, 'pending_funding', true);
  end;
end;
$$;

create or replace function public.record_premium_referral(
  p_invite_id uuid,
  p_referred_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  settings public.ambassador_program_settings;
  invite_row public.invite_codes%rowtype;
  ambassador_id uuid;
  progress public.premium_referral_progress;
  inserted_referral uuid;
  tier_rule jsonb;
  new_count integer;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service role required';
  end if;
  if p_invite_id is null or p_referred_user_id is null then
    raise exception 'Invite and referred user are required';
  end if;

  select * into settings from public.ambassador_program_settings where id = true;
  if settings.active_model <> 'premium_referral' then
    return jsonb_build_object('success', true, 'counted', false, 'reason', 'inactive_model');
  end if;

  select * into invite_row from public.invite_codes where id = p_invite_id;
  if not found or invite_row.status <> 'active'
     or coalesce(invite_row.metadata ->> 'ambassador_code', 'false') <> 'true' then
    return jsonb_build_object('success', true, 'counted', false, 'reason', 'not_ambassador_invite');
  end if;
  begin
    ambassador_id := (invite_row.metadata ->> 'ambassador_user_id')::uuid;
  exception when invalid_text_representation then
    return jsonb_build_object('success', false, 'error', 'Ambassador invite owner is invalid');
  end;
  if ambassador_id = p_referred_user_id then
    return jsonb_build_object('success', true, 'counted', false, 'reason', 'self_referral');
  end if;
  if not exists (
    select 1 from public.profiles
    where id = p_referred_user_id
      and account_status = 'active'
      and coalesce(account_activated, false)
      and deleted_at is null
  ) then
    return jsonb_build_object('success', false, 'error', 'Referred account is not activated');
  end if;

  insert into public.premium_referral_progress (user_id, invite_code_id)
  values (ambassador_id, p_invite_id)
  on conflict (user_id) do nothing;

  select * into progress
  from public.premium_referral_progress
  where user_id = ambassador_id
  for update;

  insert into public.premium_referrals (
    ambassador_user_id, invite_code_id, referred_user_id, progress_tier
  )
  values (
    ambassador_id,
    p_invite_id,
    p_referred_user_id,
    case when progress.gate_status = 'open' then progress.progress_tier else null end
  )
  on conflict (referred_user_id) do nothing
  returning id into inserted_referral;

  if inserted_referral is null then
    return jsonb_build_object('success', true, 'counted', false, 'reason', 'already_attributed');
  end if;

  if progress.gate_status = 'open' and progress.progress_tier is not null then
    new_count := progress.progress_count + 1;
    tier_rule := settings.tier_settings -> progress.progress_tier;
    update public.premium_referral_progress
    set progress_count = new_count,
        reward_pending = new_count >= (tier_rule ->> 'referrals')::integer,
        updated_at = now()
    where user_id = ambassador_id;

    if new_count >= (tier_rule ->> 'referrals')::integer then
      perform public.process_premium_referral_award(ambassador_id);
    end if;
  end if;

  return jsonb_build_object('success', true, 'counted', true, 'ambassador_user_id', ambassador_id);
end;
$$;

create or replace function public.get_my_premium_referral_status()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  settings public.ambassador_program_settings;
  progress public.premium_referral_progress;
  invite_row public.invite_codes%rowtype;
  missions jsonb;
  claims jsonb;
  awards jsonb;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;

  select * into settings from public.ambassador_program_settings where id = true;
  select * into invite_row
  from public.invite_codes
  where metadata ->> 'ambassador_user_id' = v_user_id::text
    and metadata ->> 'ambassador_code' = 'true'
  order by created_at desc
  limit 1;

  if invite_row.id is not null then
    insert into public.premium_referral_progress (user_id, invite_code_id)
    values (v_user_id, invite_row.id)
    on conflict (user_id) do nothing;
    perform public.process_premium_referral_award(v_user_id);
    select p.* into progress
    from public.premium_referral_progress p
    where p.user_id = v_user_id;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id, 'title', m.title, 'description', m.description,
    'proof_instructions', m.proof_instructions, 'reward_tier', m.reward_tier,
    'reward_days', m.reward_days, 'is_active', m.is_active,
    'claim', case when c.id is null then null else jsonb_build_object(
      'id', c.id, 'status', c.status, 'proof_url', c.proof_url,
      'proof_note', c.proof_note, 'review_note', c.review_note
    ) end
  ) order by m.sort_order, m.created_at), '[]'::jsonb)
  into missions
  from public.ambassador_missions m
  left join public.ambassador_mission_claims c
    on c.mission_id = m.id and c.user_id = v_user_id
  where m.is_active;

  select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc), '[]'::jsonb)
    into awards
  from public.ambassador_premium_awards a
  where a.user_id = v_user_id;

  select coalesce(jsonb_agg(to_jsonb(c) order by c.created_at desc), '[]'::jsonb)
    into claims
  from public.premium_referral_proofs c
  where c.user_id = v_user_id;

  return jsonb_build_object(
    'active_model', settings.active_model,
    'tier_settings', settings.tier_settings,
    'invite_code', invite_row.code,
    'invite_url', case when invite_row.code is null then null else '/?ref=' || invite_row.code end,
    'progress', case when progress.user_id is null then null else to_jsonb(progress) end,
    'referral_count', (select count(*) from public.premium_referrals where ambassador_user_id = v_user_id),
    'missions', missions,
    'awards', awards,
    'tier_proofs', claims
  );
end;
$$;

revoke all on function public.admin_set_ambassador_program_settings(text, jsonb, integer) from public, anon;
grant execute on function public.admin_set_ambassador_program_settings(text, jsonb, integer) to authenticated;
revoke all on function public.admin_save_ambassador_mission(uuid, text, text, text, text, integer, boolean) from public, anon;
grant execute on function public.admin_save_ambassador_mission(uuid, text, text, text, text, integer, boolean) to authenticated;
revoke all on function public.get_ambassador_program_config() from public, anon;
grant execute on function public.get_ambassador_program_config() to authenticated;
revoke all on function public.submit_ambassador_mission_claim(uuid, text, text) from public, anon;
grant execute on function public.submit_ambassador_mission_claim(uuid, text, text) to authenticated;
revoke all on function public.submit_premium_referral_tier_proof(text) from public, anon;
grant execute on function public.submit_premium_referral_tier_proof(text) to authenticated;
revoke all on function public.admin_review_ambassador_mission_claim(uuid, boolean, text) from public, anon;
grant execute on function public.admin_review_ambassador_mission_claim(uuid, boolean, text) to authenticated;
revoke all on function public.admin_review_premium_referral_proof(uuid, boolean, text) from public, anon;
grant execute on function public.admin_review_premium_referral_proof(uuid, boolean, text) to authenticated;
revoke all on function public.process_premium_referral_award(uuid) from public, anon, authenticated;
grant execute on function public.process_premium_referral_award(uuid) to service_role;
revoke all on function public.record_premium_referral(uuid, uuid) from public, anon, authenticated;
grant execute on function public.record_premium_referral(uuid, uuid) to service_role;
revoke all on function public.get_my_premium_referral_status() from public, anon;
grant execute on function public.get_my_premium_referral_status() to authenticated;
