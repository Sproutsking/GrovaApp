alter table public.ambassador_program_settings
  add column if not exists ambassador_enabled boolean not null default true;

update public.ambassador_program_settings
set active_model = 'premium_referral'
where active_model <> 'premium_referral';

alter table public.ambassador_program_settings
  add constraint ambassador_program_settings_premium_referral_only
  check (active_model = 'premium_referral');

create or replace function public.current_admin_has_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select exists (
    select 1
    from public.admin_team a
    where a.user_id = auth.uid()
      and a.status = 'active'
      and (
        a.role = 'ceo_owner'
        or p_permission = any(coalesce(a.permissions, array[]::text[]))
        or (
          a.role <> 'support'
          and 'all' = any(coalesce(a.permissions, array[]::text[]))
        )
      )
  )
$$;

revoke all on function public.current_admin_has_permission(text) from public, anon;
grant execute on function public.current_admin_has_permission(text) to authenticated;

drop policy if exists ambassador_missions_read on public.ambassador_missions;
create policy ambassador_missions_read on public.ambassador_missions
  for select to authenticated
  using (
    is_active
    or public.current_admin_role() = 'ceo_owner'
    or public.current_admin_has_permission('manage_referrals')
  );

drop policy if exists ambassador_claims_owner_read on public.ambassador_mission_claims;
create policy ambassador_claims_owner_read on public.ambassador_mission_claims
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.current_admin_role() = 'ceo_owner'
    or public.current_admin_has_permission('manage_referrals')
  );

drop policy if exists ambassador_proofs_owner_read on public.premium_referral_proofs;
create policy ambassador_proofs_owner_read on public.premium_referral_proofs
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.current_admin_role() = 'ceo_owner'
    or public.current_admin_has_permission('manage_referrals')
  );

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
  if not found then raise exception 'Ambassador program settings are missing'; end if;
  select coalesce(jsonb_agg(to_jsonb(m) order by m.sort_order, m.created_at), '[]'::jsonb)
    into missions
  from public.ambassador_missions m
  where m.is_active
     or public.current_admin_role() = 'ceo_owner'
     or public.current_admin_has_permission('manage_referrals');
  return jsonb_build_object(
    'active_model', config.active_model,
    'ambassador_enabled', config.ambassador_enabled,
    'tier_settings', config.tier_settings,
    'missions', missions
  );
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
  if auth.uid() is null or not public.current_admin_has_permission('manage_referrals') then
    raise exception 'Referral management permission required';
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
  if auth.uid() is null or not public.current_admin_has_permission('manage_referrals') then
    raise exception 'Referral management permission required';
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
  if auth.uid() is null or not public.current_admin_has_permission('manage_referrals') then
    raise exception 'Referral management permission required';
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

create or replace function public.admin_set_premium_referral_tiers(p_tier_settings jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  tier_name text;
  tier_rule jsonb;
begin
  if auth.uid() is null or not public.current_admin_has_permission('manage_referrals') then
    raise exception 'Referral management permission required';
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
  update public.ambassador_program_settings
  set tier_settings = p_tier_settings, updated_by = auth.uid(), updated_at = now()
  where id = true;
  if not found then raise exception 'Program settings are missing'; end if;
  return jsonb_build_object('success', true, 'tier_settings', p_tier_settings);
end;
$$;

create or replace function public.admin_set_ambassador_visibility(p_enabled boolean)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if auth.uid() is null or public.current_admin_role() is distinct from 'ceo_owner' then
    raise exception 'CEO authorization required';
  end if;
  if p_enabled is null then raise exception 'Choose whether the Ambassador program is enabled'; end if;

  update public.ambassador_program_settings
  set ambassador_enabled = p_enabled, updated_by = auth.uid(), updated_at = now()
  where id = true;
  if not found then raise exception 'Program settings are missing'; end if;

  return jsonb_build_object('success', true, 'ambassador_enabled', p_enabled);
end;
$$;

revoke all on function public.admin_set_premium_referral_tiers(jsonb) from public, anon;
grant execute on function public.admin_set_premium_referral_tiers(jsonb) to authenticated;
revoke all on function public.admin_set_ambassador_visibility(boolean) from public, anon;
grant execute on function public.admin_set_ambassador_visibility(boolean) to authenticated;
