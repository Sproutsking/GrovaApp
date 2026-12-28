create table if not exists public.ad_campaign_viewer_daily_caps (
  campaign_id uuid not null references public.ad_campaigns(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  event_date date not null,
  created_at timestamptz not null default now(),
  primary key (campaign_id, viewer_id, event_date)
);

alter table public.ad_campaign_viewer_daily_caps enable row level security;
revoke all on public.ad_campaign_viewer_daily_caps from anon, authenticated;

insert into public.ad_campaign_viewer_daily_caps(campaign_id, viewer_id, event_date)
select distinct campaign_id, viewer_id, event_date
from public.ad_campaign_events
where event_type = 'impression'
on conflict do nothing;

create table if not exists public.ad_campaign_reports (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.ad_campaigns(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(trim(reason)) between 1 and 500),
  status text not null default 'pending' check (status in ('pending', 'resolved', 'dismissed')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now()
);

create unique index if not exists ad_campaign_reports_one_pending_per_viewer_idx
  on public.ad_campaign_reports(campaign_id, viewer_id)
  where status = 'pending';
create index if not exists ad_campaign_reports_queue_idx
  on public.ad_campaign_reports(created_at desc)
  where status = 'pending';

alter table public.ad_campaign_reports enable row level security;
drop policy if exists ad_campaign_reports_admin_read on public.ad_campaign_reports;
create policy ad_campaign_reports_admin_read on public.ad_campaign_reports
  for select to authenticated
  using (public.current_admin_role() in ('ceo_owner', 'super_admin'));
revoke all on public.ad_campaign_reports from anon;
revoke insert, update, delete on public.ad_campaign_reports from authenticated;
grant select on public.ad_campaign_reports to authenticated;

insert into public.ad_campaign_reports(campaign_id, viewer_id, reason, created_at)
select campaign_id, viewer_id, left(trim(reason), 500), created_at
from public.ad_viewer_controls
where action = 'reported' and nullif(trim(reason), '') is not null
on conflict do nothing;

alter table public.ad_creator_offers
  drop constraint if exists ad_creator_offers_status_check;
alter table public.ad_creator_offers
  add constraint ad_creator_offers_status_check
  check (status in ('pending', 'accepted', 'declined', 'expired', 'withdrawn'));

create or replace function public.get_sponsored_ads_for_feed(p_limit integer default 3)
returns table(
  campaign_id uuid,
  creator_id uuid,
  campaign_name text,
  objective text,
  creative_url text,
  destination_url text,
  creator_name text,
  creator_username text,
  advertiser_name text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    campaign.id,
    offer.creator_id,
    campaign.name,
    campaign.objective,
    campaign.audience_definition->>'creative_url',
    campaign.audience_definition->>'destination_url',
    creator.full_name,
    creator.username,
    advertiser.full_name
  from public.ad_campaigns campaign
  join public.ad_creator_offers offer
    on offer.campaign_id = campaign.id and offer.status = 'accepted'
  join public.follows followed
    on followed.following_id = offer.creator_id and followed.follower_id = auth.uid()
  join public.profiles creator on creator.id = offer.creator_id
  join public.profiles advertiser on advertiser.id = campaign.owner_id
  where auth.uid() is not null
    and campaign.status = 'active'
    and campaign.owner_id <> auth.uid()
    and campaign.starts_at <= now()
    and campaign.ends_at > now()
    and not exists (
      select 1
      from public.ad_viewer_controls control
      where control.viewer_id = auth.uid()
        and control.campaign_id = campaign.id
        and control.action = 'hidden'
    )
    and not exists (
      select 1
      from public.ad_campaign_viewer_daily_caps cap
      where cap.viewer_id = auth.uid()
        and cap.campaign_id = campaign.id
        and cap.event_date = (now() at time zone 'utc')::date
    )
  order by md5(campaign.id::text || auth.uid()::text || (now() at time zone 'utc')::date::text)
  limit least(greatest(coalesce(p_limit, 3), 0), 3)
$$;

create or replace function public.record_ad_campaign_event(
  p_campaign_id uuid,
  p_creator_id uuid,
  p_event_type text
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_inserted integer;
  v_event_date date := (now() at time zone 'utc')::date;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_event_type is null or p_event_type not in ('impression', 'click') then
    raise exception 'Unsupported ad event';
  end if;

  if not exists (
    select 1
    from public.ad_campaigns campaign
    join public.ad_creator_offers offer
      on offer.campaign_id = campaign.id and offer.creator_id = p_creator_id
    join public.follows followed
      on followed.following_id = offer.creator_id and followed.follower_id = v_user
    where campaign.id = p_campaign_id
      and offer.status = 'accepted'
      and campaign.status = 'active'
      and campaign.starts_at <= now()
      and campaign.ends_at > now()
      and campaign.owner_id <> v_user
      and not exists (
        select 1 from public.ad_viewer_controls control
        where control.viewer_id = v_user
          and control.campaign_id = campaign.id
          and control.action = 'hidden'
      )
  ) then
    raise exception 'Campaign is not eligible for this viewer';
  end if;

  if p_event_type = 'impression' then
    insert into public.ad_campaign_viewer_daily_caps(campaign_id, viewer_id, event_date)
    values (p_campaign_id, v_user, v_event_date)
    on conflict do nothing;
    get diagnostics v_inserted = row_count;
    if v_inserted = 0 then return false; end if;
  end if;

  insert into public.ad_campaign_events(campaign_id, creator_id, viewer_id, event_type, event_date)
  values (p_campaign_id, p_creator_id, v_user, p_event_type, v_event_date)
  on conflict do nothing;
  get diagnostics v_inserted = row_count;
  return v_inserted > 0;
end;
$$;

create or replace function public.set_ad_viewer_control(
  p_campaign_id uuid,
  p_action text,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_action is null or p_action not in ('hidden', 'reported') then
    raise exception 'Invalid ad control';
  end if;
  if p_action = 'reported' and nullif(trim(p_reason), '') is null then
    raise exception 'Please include a report reason';
  end if;
  if not exists (
    select 1
    from public.ad_campaigns campaign
    join public.ad_creator_offers offer
      on offer.campaign_id = campaign.id and offer.status = 'accepted'
    join public.follows followed
      on followed.following_id = offer.creator_id and followed.follower_id = v_user
    where campaign.id = p_campaign_id
      and campaign.owner_id <> v_user
  ) then
    raise exception 'Campaign is not available to this viewer';
  end if;

  if p_action = 'reported' then
    insert into public.ad_campaign_reports(campaign_id, viewer_id, reason)
    values (p_campaign_id, v_user, left(trim(p_reason), 500))
    on conflict (campaign_id, viewer_id) where status = 'pending'
    do update set reason = excluded.reason, created_at = now();
    return;
  end if;

  insert into public.ad_viewer_controls(viewer_id, campaign_id, action, reason)
  values (v_user, p_campaign_id, 'hidden', null)
  on conflict (viewer_id, campaign_id)
  do update set action = 'hidden', reason = null, created_at = now();
end;
$$;

create or replace function public.list_open_ad_campaign_reports()
returns table(
  report_id uuid,
  campaign_id uuid,
  campaign_name text,
  advertiser_name text,
  reason text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or public.current_admin_role() not in ('ceo_owner', 'super_admin') then
    raise exception 'Not authorized to review ad reports';
  end if;

  return query
  select
    report.id,
    report.campaign_id,
    campaign.name,
    coalesce(advertiser.full_name, advertiser.username, 'Advertiser'),
    report.reason,
    report.created_at
  from public.ad_campaign_reports report
  join public.ad_campaigns campaign on campaign.id = report.campaign_id
  join public.profiles advertiser on advertiser.id = campaign.owner_id
  where report.status = 'pending'
  order by report.created_at asc;
end;
$$;

create or replace function public.resolve_ad_campaign_report(
  p_report_id uuid,
  p_status text,
  p_review_note text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or public.current_admin_role() not in ('ceo_owner', 'super_admin') then
    raise exception 'Not authorized to resolve ad reports';
  end if;
  if p_status not in ('resolved', 'dismissed') then
    raise exception 'Invalid ad report resolution';
  end if;

  update public.ad_campaign_reports
  set status = p_status,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      review_note = nullif(left(trim(p_review_note), 500), '')
  where id = p_report_id and status = 'pending';

  if not found then raise exception 'Ad report is no longer pending'; end if;
end;
$$;

create or replace function public.withdraw_ad_offer(p_offer_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_campaign_id uuid;
begin
  update public.ad_creator_offers
  set status = 'withdrawn', responded_at = now()
  where id = p_offer_id
    and creator_id = auth.uid()
    and status = 'accepted'
    and exists (
      select 1
      from public.ad_campaigns campaign
      where campaign.id = ad_creator_offers.campaign_id
        and campaign.status in ('active', 'paused')
        and campaign.ends_at > now()
    )
  returning campaign_id into v_campaign_id;

  if not found then raise exception 'Accepted campaign offer is no longer available'; end if;

  update public.ad_campaigns campaign
  set status = 'paused', updated_at = now()
  where campaign.id = v_campaign_id
    and campaign.status = 'active'
    and not exists (
      select 1
      from public.ad_creator_offers remaining
      where remaining.campaign_id = campaign.id
        and remaining.status = 'accepted'
    );
end;
$$;

create or replace function public.set_ad_campaign_delivery_status(
  p_campaign_id uuid,
  p_action text
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_campaign public.ad_campaigns%rowtype;
  v_next_status text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_campaign
  from public.ad_campaigns
  where id = p_campaign_id and owner_id = auth.uid()
  for update;
  if not found then raise exception 'Campaign not found'; end if;

  if p_action = 'pause' and v_campaign.status in ('funded', 'active') then
    v_next_status := 'paused';
  elsif p_action = 'resume' and v_campaign.status = 'paused' then
    if v_campaign.ends_at <= now() then raise exception 'Campaign has ended'; end if;
    if exists (
      select 1 from public.ad_creator_offers offer
      where offer.campaign_id = p_campaign_id and offer.status = 'accepted'
    ) then
      v_next_status := 'active';
    else
      v_next_status := 'funded';
    end if;
  else
    raise exception 'Campaign cannot perform this action';
  end if;

  update public.ad_campaigns
  set status = v_next_status, updated_at = now()
  where id = p_campaign_id;
  return v_next_status;
end;
$$;

create or replace function public.cancel_funded_ad_campaign(p_campaign_id uuid)
returns numeric
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner uuid := auth.uid();
  v_campaign public.ad_campaigns%rowtype;
  v_balance numeric;
  v_refund numeric;
begin
  if v_owner is null then raise exception 'Authentication required'; end if;
  select * into v_campaign
  from public.ad_campaigns
  where id = p_campaign_id and owner_id = v_owner
  for update;
  if not found then raise exception 'Campaign not found'; end if;
  if v_campaign.status <> 'funded' or exists (
    select 1 from public.ad_creator_offers offer
    where offer.campaign_id = p_campaign_id and offer.status = 'accepted'
  ) then
    raise exception 'Only a funded campaign with no accepted creators can be cancelled';
  end if;

  v_refund := v_campaign.escrow_ep;
  if v_refund > 0 then
    insert into public.wallets(user_id, xev_tokens, engagement_points, paywave_balance)
    values (v_owner, 0, 0, 0)
    on conflict (user_id) do nothing;
    select engagement_points into v_balance
    from public.wallets where user_id = v_owner for update;
    update public.wallets
    set engagement_points = coalesce(engagement_points, 0) + v_refund,
        updated_at = now()
    where user_id = v_owner
    returning engagement_points into v_balance;

    insert into public.ep_transactions(user_id, amount, balance_after, type, reason, metadata)
    values (
      v_owner, v_refund, v_balance, 'refund', 'Cancelled creator campaign reserve',
      jsonb_build_object('campaign_id', p_campaign_id, 'rule_version', 'creator-market-v1')
    );
    insert into public.ad_campaign_settlements(campaign_id, user_id, component, amount_ep)
    values (p_campaign_id, v_owner, 'refund', v_refund);
  end if;

  update public.ad_creator_offers
  set status = 'expired', responded_at = now()
  where campaign_id = p_campaign_id and status = 'pending';
  update public.ad_campaigns
  set status = 'cancelled', escrow_ep = 0, updated_at = now()
  where id = p_campaign_id;

  return v_refund;
end;
$$;

drop function if exists public.list_creator_ad_offers();

create function public.list_creator_ad_offers()
returns table(
  offer_id uuid,
  campaign_id uuid,
  campaign_name text,
  objective text,
  creative_url text,
  destination_url text,
  creator_pool_ep numeric,
  commission_ep numeric,
  fee_mode text,
  starts_at timestamptz,
  ends_at timestamptz,
  status text,
  owner_name text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    offer.id,
    campaign.id,
    campaign.name,
    campaign.objective,
    campaign.audience_definition->>'creative_url',
    campaign.audience_definition->>'destination_url',
    (campaign.audience_definition->>'creator_pool_ep')::numeric,
    (campaign.audience_definition->>'commission_ep')::numeric,
    campaign.audience_definition->>'fee_mode',
    campaign.starts_at,
    campaign.ends_at,
    case
      when offer.status = 'pending'
        and (campaign.ends_at <= now() or campaign.status not in ('funded', 'active'))
        then 'expired'
      else offer.status
    end,
    profile.full_name
  from public.ad_creator_offers offer
  join public.ad_campaigns campaign on campaign.id = offer.campaign_id
  join public.profiles profile on profile.id = campaign.owner_id
  where offer.creator_id = auth.uid()
  order by offer.created_at desc
$$;

revoke all on function public.list_creator_ad_offers() from public, anon;
grant execute on function public.list_creator_ad_offers() to authenticated;

create or replace function public.record_creator_ad_follow_conversion(p_creator_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_count integer := 0;
  v_action_at timestamptz := now();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  insert into public.ad_campaign_events(campaign_id, creator_id, viewer_id, event_type, event_date, created_at)
  select distinct on (campaign.owner_id)
    click.campaign_id,
    click.creator_id,
    v_user,
    'follow',
    (v_action_at at time zone 'utc')::date,
    v_action_at
  from public.ad_campaign_events click
  join public.ad_campaigns campaign on campaign.id = click.campaign_id
  join public.follows follow
    on follow.follower_id = v_user and follow.following_id = campaign.owner_id
  where click.creator_id = p_creator_id
    and click.viewer_id = v_user
    and click.event_type = 'click'
    and click.created_at >= campaign.starts_at
    and click.created_at < campaign.ends_at
    and click.created_at between v_action_at - interval '7 days' and v_action_at
    and campaign.status in ('active', 'paused')
  order by campaign.owner_id, click.created_at desc, click.creator_id
  on conflict do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.record_creator_ad_community_conversion(p_community_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_count integer := 0;
  v_action_at timestamptz := now();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  insert into public.ad_campaign_events(campaign_id, creator_id, viewer_id, event_type, event_date, created_at)
  select distinct on (campaign.owner_id)
    click.campaign_id,
    click.creator_id,
    v_user,
    'community_join',
    (v_action_at at time zone 'utc')::date,
    v_action_at
  from public.communities community
  join public.community_members membership
    on membership.community_id = community.id and membership.user_id = v_user
  join public.ad_campaigns campaign
    on campaign.owner_id = community.owner_id and campaign.objective = 'community_growth'
  join public.ad_campaign_events click
    on click.campaign_id = campaign.id and click.viewer_id = v_user
  where community.id = p_community_id
    and click.event_type = 'click'
    and click.created_at >= campaign.starts_at
    and click.created_at < campaign.ends_at
    and click.created_at between v_action_at - interval '7 days' and v_action_at
    and campaign.status in ('active', 'paused')
  order by campaign.owner_id, click.created_at desc, click.creator_id
  on conflict do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.capture_ad_follow_conversion()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_action_at timestamptz := now();
begin
  insert into public.ad_campaign_events(campaign_id, creator_id, viewer_id, event_type, event_date, created_at)
  select distinct on (campaign.owner_id)
    click.campaign_id,
    click.creator_id,
    new.follower_id,
    'follow',
    (v_action_at at time zone 'utc')::date,
    v_action_at
  from public.ad_campaign_events click
  join public.ad_campaigns campaign on campaign.id = click.campaign_id
  where campaign.owner_id = new.following_id
    and click.viewer_id = new.follower_id
    and click.event_type = 'click'
    and click.created_at >= campaign.starts_at
    and click.created_at < campaign.ends_at
    and click.created_at between v_action_at - interval '7 days' and v_action_at
    and campaign.status in ('active', 'paused')
  order by campaign.owner_id, click.created_at desc, click.creator_id
  on conflict do nothing;
  return new;
end;
$$;

create or replace function public.capture_ad_community_conversion()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_action_at timestamptz := now();
begin
  insert into public.ad_campaign_events(campaign_id, creator_id, viewer_id, event_type, event_date, created_at)
  select distinct on (campaign.owner_id)
    click.campaign_id,
    click.creator_id,
    new.user_id,
    'community_join',
    (v_action_at at time zone 'utc')::date,
    v_action_at
  from public.communities community
  join public.ad_campaigns campaign
    on campaign.owner_id = community.owner_id
    and campaign.objective = 'community_growth'
  join public.ad_campaign_events click
    on click.campaign_id = campaign.id and click.viewer_id = new.user_id
  where community.id = new.community_id
    and click.event_type = 'click'
    and click.created_at >= campaign.starts_at
    and click.created_at < campaign.ends_at
    and click.created_at between v_action_at - interval '7 days' and v_action_at
    and campaign.status in ('active', 'paused')
  order by campaign.owner_id, click.created_at desc, click.creator_id
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists ad_campaign_follow_conversion on public.follows;
create trigger ad_campaign_follow_conversion
  after insert on public.follows
  for each row execute function public.capture_ad_follow_conversion();

drop trigger if exists ad_campaign_community_conversion on public.community_members;
create trigger ad_campaign_community_conversion
  after insert on public.community_members
  for each row execute function public.capture_ad_community_conversion();

revoke all on function public.capture_ad_follow_conversion() from public, anon, authenticated;
revoke all on function public.capture_ad_community_conversion() from public, anon, authenticated;
revoke all on function public.record_creator_ad_follow_conversion(uuid) from public, anon, authenticated;
revoke all on function public.record_creator_ad_community_conversion(uuid) from public, anon, authenticated;
revoke all on function public.list_open_ad_campaign_reports() from public, anon;
revoke all on function public.resolve_ad_campaign_report(uuid, text, text) from public, anon;
revoke all on function public.withdraw_ad_offer(uuid) from public, anon;
revoke all on function public.set_ad_campaign_delivery_status(uuid, text) from public, anon;
revoke all on function public.cancel_funded_ad_campaign(uuid) from public, anon;

grant execute on function public.list_open_ad_campaign_reports() to authenticated;
grant execute on function public.resolve_ad_campaign_report(uuid, text, text) to authenticated;
grant execute on function public.withdraw_ad_offer(uuid) to authenticated;
grant execute on function public.set_ad_campaign_delivery_status(uuid, text) to authenticated;
grant execute on function public.cancel_funded_ad_campaign(uuid) to authenticated;

revoke all on function public.record_ad_campaign_event(uuid, uuid, text) from public, anon;
grant execute on function public.record_ad_campaign_event(uuid, uuid, text) to authenticated;

revoke all on function public.set_ad_viewer_control(uuid, text, text) from public, anon;
grant execute on function public.set_ad_viewer_control(uuid, text, text) to authenticated;
