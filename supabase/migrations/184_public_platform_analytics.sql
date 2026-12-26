-- Public analytics expose platform-wide aggregates only; no account, wallet,
-- payment, or session-level data is returned.

create or replace function public.get_public_platform_analytics(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_days integer := coalesce(p_days, 30);
  v_today_utc date := (now() at time zone 'UTC')::date;
  v_start_date date;
  v_start_at timestamptz;
  v_end_at timestamptz;
  v_result jsonb;
begin
  if v_days not in (7, 30, 90, 365) then
    raise exception 'Unsupported analytics period' using errcode = '22023';
  end if;

  v_start_date := v_today_utc - (v_days - 1);
  v_start_at := v_start_date::timestamp at time zone 'UTC';
  v_end_at := (v_today_utc + 1)::timestamp at time zone 'UTC';

  with calendar as (
    select generate_series(
      v_start_date::timestamp,
      v_today_utc::timestamp,
      interval '1 day'
    )::date as day
  ),
  members_daily as (
    select (p.created_at at time zone 'UTC')::date as day,
           count(*)::bigint as members_joined
    from public.profiles p
    where p.deleted_at is null
      and p.created_at >= v_start_at and p.created_at < v_end_at
    group by 1
  ),
  content_daily as (
    select items.day,
           sum(items.posts)::bigint as posts,
           sum(items.reels)::bigint as reels,
           sum(items.stories)::bigint as stories
    from (
      select (p.created_at at time zone 'UTC')::date as day,
             count(*)::bigint as posts, 0::bigint as reels, 0::bigint as stories
      from public.posts p
      join public.profiles owner on owner.id = p.user_id and owner.deleted_at is null
      where p.deleted_at is null and p.audience = 'public'
        and p.created_at >= v_start_at and p.created_at < v_end_at
      group by 1
      union all
      select (r.created_at at time zone 'UTC')::date,
             0::bigint, count(*)::bigint, 0::bigint
      from public.reels r
      join public.profiles owner on owner.id = r.user_id and owner.deleted_at is null
      where r.deleted_at is null and r.created_at >= v_start_at and r.created_at < v_end_at
      group by 1
      union all
      select (s.created_at at time zone 'UTC')::date,
             0::bigint, 0::bigint, count(*)::bigint
      from public.stories s
      join public.profiles owner on owner.id = s.user_id and owner.deleted_at is null
      where s.deleted_at is null and s.created_at >= v_start_at and s.created_at < v_end_at
      group by 1
    ) items
    group by items.day
  ),
  content_totals as (
    select count(*)::bigint as total_content,
           coalesce(sum(content.views), 0)::bigint as total_views,
           coalesce(sum(content.likes), 0)::bigint as total_likes,
           coalesce(sum(content.comments), 0)::bigint as total_comments,
           coalesce(sum(content.shares), 0)::bigint as total_shares,
           count(*) filter (where content.kind = 'post')::bigint as posts,
           count(*) filter (where content.kind = 'reel')::bigint as reels,
           count(*) filter (where content.kind = 'story')::bigint as stories
    from (
      select 'post'::text as kind,
             coalesce(p.views, 0)::bigint as views,
             coalesce(p.likes, 0)::bigint as likes,
             coalesce(p.comments_count, 0)::bigint as comments,
             coalesce(p.shares, 0)::bigint as shares
      from public.posts p
      join public.profiles owner on owner.id = p.user_id and owner.deleted_at is null
      where p.deleted_at is null and p.audience = 'public'
      union all
      select 'reel',
             coalesce(r.views, 0)::bigint,
             coalesce(r.likes, 0)::bigint,
             coalesce(r.comments_count, 0)::bigint,
             coalesce(r.shares, 0)::bigint
      from public.reels r
      join public.profiles owner on owner.id = r.user_id and owner.deleted_at is null
      where r.deleted_at is null
      union all
      select 'story',
             coalesce(s.views, 0)::bigint,
             coalesce(s.likes, 0)::bigint,
             coalesce(s.comments_count, 0)::bigint,
             0::bigint
      from public.stories s
      join public.profiles owner on owner.id = s.user_id and owner.deleted_at is null
      where s.deleted_at is null
    ) content
  )
  select jsonb_build_object(
    'generated_at', now(),
    'timezone', 'UTC',
    'period_days', v_days,
    'summary', jsonb_build_object(
      'members', (
        select count(*)::bigint from public.profiles p where p.deleted_at is null
      ),
      'members_joined', (
        select count(*)::bigint
        from public.profiles p
        where p.deleted_at is null
          and p.created_at >= v_start_at and p.created_at < v_end_at
      ),
      'posts', (select totals.posts from content_totals totals),
      'reels', (select totals.reels from content_totals totals),
      'stories', (select totals.stories from content_totals totals),
      'published_content', (select totals.total_content from content_totals totals),
      'content_published', (
        select coalesce(sum(coalesce(d.posts, 0) + coalesce(d.reels, 0) + coalesce(d.stories, 0)), 0)::bigint
        from content_daily d
      ),
      'active_communities', (
        select count(*)::bigint from public.communities c where c.deleted_at is null
      ),
      'views', (select totals.total_views from content_totals totals),
      'interactions', (
        select totals.total_likes + totals.total_comments + totals.total_shares
        from content_totals totals
      )
    ),
    'daily', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'date', c.day,
          'members_joined', coalesce(m.members_joined, 0),
          'posts', coalesce(cd.posts, 0),
          'reels', coalesce(cd.reels, 0),
          'stories', coalesce(cd.stories, 0),
          'content_published', coalesce(cd.posts, 0) + coalesce(cd.reels, 0) + coalesce(cd.stories, 0)
        ) order by c.day
      ), '[]'::jsonb)
      from calendar c
      left join members_daily m on m.day = c.day
      left join content_daily cd on cd.day = c.day
    )
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.get_public_platform_analytics(integer) from public;
grant execute on function public.get_public_platform_analytics(integer) to anon, authenticated;
