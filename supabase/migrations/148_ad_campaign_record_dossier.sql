create index if not exists ad_campaign_events_campaign_viewer_created_idx
  on public.ad_campaign_events(campaign_id, viewer_id, created_at desc);

create index if not exists ad_campaign_events_viewer_campaign_created_idx
  on public.ad_campaign_events(viewer_id, campaign_id, created_at desc);

create index if not exists xrc_records_ad_campaign_entity_idx
  on public.xrc_records ((payload->>'campaign_id'), (payload->>'entity_id'))
  where stream_type = 'XTRC';

create or replace function public.get_ad_campaign_dossier(p_campaign_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_is_owner boolean := false;
  v_is_creator boolean := false;
  v_has_event boolean := false;
  v_campaign_status text;
  v_creator_pool numeric := 0;
  v_reach_pool numeric := 0;
  v_outcome_pool numeric := 0;
  v_total_impressions bigint := 0;
  v_total_clicks bigint := 0;
  v_total_follows bigint := 0;
  v_total_community_joins bigint := 0;
  v_unique_viewers bigint := 0;
  v_my_impressions bigint := 0;
  v_my_clicks bigint := 0;
  v_my_follows bigint := 0;
  v_my_community_joins bigint := 0;
  v_reach_paid numeric := 0;
  v_outcome_paid numeric := 0;
  v_commission_paid numeric := 0;
  v_refund_paid numeric := 0;
  v_rule_version text := 'creator-market-v1';
  v_xrc_event_count bigint := 0;
  v_xrc_settlement_count bigint := 0;
  v_result jsonb;
begin
  if v_user_id is null then
    raise exception 'Sign in to view an ad campaign record';
  end if;

  select
    campaign.owner_id = v_user_id,
    campaign.status,
    coalesce((campaign.audience_definition->>'creator_pool_ep')::numeric, 0)
  into v_is_owner, v_campaign_status, v_creator_pool
  from public.ad_campaigns campaign
  where campaign.id = p_campaign_id;

  if not found then
    raise exception 'Campaign record is not available';
  end if;

  v_reach_pool := floor(v_creator_pool * 0.70);
  v_outcome_pool := v_creator_pool - v_reach_pool;

  select exists (
    select 1
    from public.ad_creator_offers offer
    where offer.campaign_id = p_campaign_id
      and offer.creator_id = v_user_id
      and offer.status = 'accepted'
  )
  into v_is_creator;

  select exists (
    select 1
    from public.ad_campaign_events campaign_event
    where campaign_event.campaign_id = p_campaign_id
      and campaign_event.viewer_id = v_user_id
  )
  into v_has_event;

  if not (v_is_owner or v_is_creator or v_has_event) then
    raise exception 'Campaign record is not available';
  end if;

  select
    count(*) filter (where campaign_event.event_type = 'impression'),
    count(*) filter (where campaign_event.event_type = 'click'),
    count(*) filter (where campaign_event.event_type = 'follow'),
    count(*) filter (where campaign_event.event_type = 'community_join'),
    count(distinct campaign_event.viewer_id)
  into
    v_total_impressions, v_total_clicks, v_total_follows, v_total_community_joins, v_unique_viewers
  from public.ad_campaign_events campaign_event
  where campaign_event.campaign_id = p_campaign_id;

  select
    count(*) filter (where campaign_event.event_type = 'impression'),
    count(*) filter (where campaign_event.event_type = 'click'),
    count(*) filter (where campaign_event.event_type = 'follow'),
    count(*) filter (where campaign_event.event_type = 'community_join')
  into
    v_my_impressions, v_my_clicks, v_my_follows, v_my_community_joins
  from public.ad_campaign_events campaign_event
  where campaign_event.campaign_id = p_campaign_id
    and campaign_event.viewer_id = v_user_id;

  select
    coalesce(sum(settlement.amount_ep) filter (where settlement.component = 'reach'), 0),
    coalesce(sum(settlement.amount_ep) filter (where settlement.component = 'outcome'), 0),
    coalesce(sum(settlement.amount_ep) filter (where settlement.component = 'commission'), 0),
    coalesce(sum(settlement.amount_ep) filter (where settlement.component = 'refund'), 0),
    coalesce((
      select latest.rule_version
      from public.ad_campaign_settlements latest
      where latest.campaign_id = p_campaign_id
      order by latest.created_at desc
      limit 1
    ), 'creator-market-v1')
  into v_reach_paid, v_outcome_paid, v_commission_paid, v_refund_paid, v_rule_version
  from public.ad_campaign_settlements settlement
  where settlement.campaign_id = p_campaign_id;

  select count(*)
  into v_xrc_event_count
  from public.ad_campaign_events campaign_event
  where campaign_event.campaign_id = p_campaign_id
    and exists (
      select 1
      from public.xrc_records xrc
      where xrc.stream_type = 'XTRC'
        and xrc.payload->>'campaign_id' = p_campaign_id::text
        and xrc.payload->>'entity_type' = 'ad_campaign_events'
        and xrc.payload->>'entity_id' = campaign_event.id::text
    );

  select count(*)
  into v_xrc_settlement_count
  from public.ad_campaign_settlements settlement
  where settlement.campaign_id = p_campaign_id
    and exists (
      select 1
      from public.xrc_records xrc
      where xrc.stream_type = 'XTRC'
        and xrc.payload->>'campaign_id' = p_campaign_id::text
        and xrc.payload->>'entity_type' = 'ad_campaign_settlements'
        and xrc.payload->>'entity_id' = settlement.id::text
    );

  select jsonb_build_object(
    'campaign', (
      select jsonb_build_object(
        'id', campaign.id,
        'name', campaign.name,
        'objective', campaign.objective,
        'status', campaign.status,
        'starts_at', campaign.starts_at,
        'ends_at', campaign.ends_at,
        'owner_name', coalesce(owner.display_name, owner.username, 'Advertiser')
      )
      from public.ad_campaigns campaign
      join public.profiles owner on owner.id = campaign.owner_id
      where campaign.id = p_campaign_id
    ),
    'access', jsonb_build_object(
      'is_owner', v_is_owner,
      'is_accepted_creator', v_is_creator,
      'is_viewer_participant', v_has_event
    ),
    'events', jsonb_build_object(
      'totals', jsonb_build_object(
        'impression', v_total_impressions,
        'click', v_total_clicks,
        'follow', v_total_follows,
        'community_join', v_total_community_joins,
        'unique_viewers', v_unique_viewers
      ),
      'mine', jsonb_build_object(
        'impression', v_my_impressions,
        'click', v_my_clicks,
        'follow', v_my_follows,
        'community_join', v_my_community_joins
      ),
      'my_shares_pct', jsonb_build_object(
        'impression', case when v_total_impressions > 0 then round(v_my_impressions * 100.0 / v_total_impressions, 4) else 0 end,
        'click', case when v_total_clicks > 0 then round(v_my_clicks * 100.0 / v_total_clicks, 4) else 0 end,
        'follow', case when v_total_follows > 0 then round(v_my_follows * 100.0 / v_total_follows, 4) else 0 end,
        'community_join', case when v_total_community_joins > 0 then round(v_my_community_joins * 100.0 / v_total_community_joins, 4) else 0 end
      ),
      'my_recent_events', coalesce((
        select jsonb_agg(recent.event_json order by recent.created_at desc)
        from (
          select
            campaign_event.created_at,
            jsonb_build_object(
              'event_type', campaign_event.event_type,
              'event_date', campaign_event.event_date,
              'created_at', campaign_event.created_at,
              'creator_name', coalesce(creator.display_name, creator.username, 'Creator'),
              'xrc_captured', xrc_event_record.record_id is not null,
              'xrc_record_id', xrc_event_record.record_id,
              'xrc_record_hash', xrc_event_record.record_hash,
              'xrc_sequence', xrc_event_record.stream_sequence
            ) as event_json
          from public.ad_campaign_events campaign_event
          join public.profiles creator on creator.id = campaign_event.creator_id
          left join lateral (
            select xrc.record_id, xrc.record_hash, xrc.stream_sequence
            from public.xrc_records xrc
            where xrc.stream_type = 'XTRC'
              and xrc.payload->>'campaign_id' = p_campaign_id::text
              and xrc.payload->>'entity_type' = 'ad_campaign_events'
              and xrc.payload->>'entity_id' = campaign_event.id::text
            order by xrc.created_at desc
            limit 1
          ) xrc_event_record on true
          where campaign_event.campaign_id = p_campaign_id
            and campaign_event.viewer_id = v_user_id
          order by campaign_event.created_at desc
          limit 25
        ) recent
      ), '[]'::jsonb)
    ),
    'creator_attribution', case when v_is_owner or v_is_creator then coalesce((
      select jsonb_agg(jsonb_build_object(
        'creator_name', creator_rows.creator_name,
        'events', jsonb_build_object(
          'impression', creator_rows.impressions,
          'click', creator_rows.clicks,
          'follow', creator_rows.follows,
          'community_join', creator_rows.community_joins
        ),
        'event_shares_pct', jsonb_build_object(
          'impression', case when v_total_impressions > 0 then round(creator_rows.impressions * 100.0 / v_total_impressions, 4) else 0 end,
          'click', case when v_total_clicks > 0 then round(creator_rows.clicks * 100.0 / v_total_clicks, 4) else 0 end,
          'follow', case when v_total_follows > 0 then round(creator_rows.follows * 100.0 / v_total_follows, 4) else 0 end,
          'community_join', case when v_total_community_joins > 0 then round(creator_rows.community_joins * 100.0 / v_total_community_joins, 4) else 0 end
        ),
        'settlement_ep', jsonb_build_object(
          'reach', creator_rows.reach_ep,
          'outcome', creator_rows.outcome_ep,
          'total', creator_rows.reach_ep + creator_rows.outcome_ep
        ),
        'settlement_shares_pct', jsonb_build_object(
          'reach_pool', case when v_reach_pool > 0 then round(creator_rows.reach_ep * 100.0 / v_reach_pool, 4) else 0 end,
          'outcome_pool', case when v_outcome_pool > 0 then round(creator_rows.outcome_ep * 100.0 / v_outcome_pool, 4) else 0 end,
          'creator_pool', case when v_creator_pool > 0 then round((creator_rows.reach_ep + creator_rows.outcome_ep) * 100.0 / v_creator_pool, 4) else 0 end
        )
      ) order by creator_rows.creator_name)
      from (
        select
          offer.creator_id,
          coalesce(profile.display_name, profile.username, 'Creator') as creator_name,
          event_totals.impressions,
          event_totals.clicks,
          event_totals.follows,
          event_totals.community_joins,
          settlement_totals.reach_ep,
          settlement_totals.outcome_ep
        from public.ad_creator_offers offer
        join public.profiles profile on profile.id = offer.creator_id
        left join lateral (
          select
            count(*) filter (where campaign_event.event_type = 'impression') as impressions,
            count(*) filter (where campaign_event.event_type = 'click') as clicks,
            count(*) filter (where campaign_event.event_type = 'follow') as follows,
            count(*) filter (where campaign_event.event_type = 'community_join') as community_joins
          from public.ad_campaign_events campaign_event
          where campaign_event.campaign_id = p_campaign_id
            and campaign_event.creator_id = offer.creator_id
        ) event_totals on true
        left join lateral (
          select
            coalesce(sum(settlement.amount_ep) filter (where settlement.component = 'reach'), 0) as reach_ep,
            coalesce(sum(settlement.amount_ep) filter (where settlement.component = 'outcome'), 0) as outcome_ep
          from public.ad_campaign_settlements settlement
          where settlement.campaign_id = p_campaign_id
            and settlement.user_id = offer.creator_id
        ) settlement_totals on true
        where offer.campaign_id = p_campaign_id
          and offer.status = 'accepted'
      ) creator_rows
    ), '[]'::jsonb) else '[]'::jsonb end,
    'settlement', jsonb_build_object(
      'settled', v_campaign_status = 'completed',
      'rule_version', v_rule_version,
      'creator_pool_ep', v_creator_pool,
      'reach_pool_ep', v_reach_pool,
      'outcome_pool_ep', v_outcome_pool,
      'reach_paid_ep', v_reach_paid,
      'outcome_paid_ep', v_outcome_paid,
      'creator_paid_ep', v_reach_paid + v_outcome_paid,
      'commission_ep', v_commission_paid,
      'refund_ep', v_refund_paid
    ),
    'xrc', jsonb_build_object(
      'stream_type', 'XTRC',
      'event_records_captured', v_xrc_event_count,
      'event_records_expected', v_total_impressions + v_total_clicks + v_total_follows + v_total_community_joins,
      'settlement_records_captured', v_xrc_settlement_count
    )
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.get_ad_campaign_dossier(uuid) from public, anon;
grant execute on function public.get_ad_campaign_dossier(uuid) to authenticated;

create or replace function public.get_my_ad_campaign_records()
returns table(
  campaign_id uuid,
  campaign_name text,
  objective text,
  campaign_status text,
  last_event_at timestamptz,
  event_count bigint,
  event_types text[]
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    campaign.id,
    campaign.name,
    campaign.objective,
    campaign.status,
    max(campaign_event.created_at),
    count(campaign_event.id),
    array_agg(distinct campaign_event.event_type order by campaign_event.event_type)
  from public.ad_campaign_events campaign_event
  join public.ad_campaigns campaign on campaign.id = campaign_event.campaign_id
  where auth.uid() is not null
    and campaign_event.viewer_id = auth.uid()
  group by campaign.id, campaign.name, campaign.objective, campaign.status
  order by max(campaign_event.created_at) desc
  limit 100;
$$;

revoke all on function public.get_my_ad_campaign_records() from public, anon;
grant execute on function public.get_my_ad_campaign_records() to authenticated;
