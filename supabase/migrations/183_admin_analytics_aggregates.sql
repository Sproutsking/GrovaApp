-- Aggregate analytics in PostgreSQL so admin metrics are not capped by
-- PostgREST pagination and only aggregate results leave the database.

create table if not exists public.admin_analytics_user_activity (
  user_id uuid not null references public.profiles(id) on delete cascade,
  activity_day date not null,
  primary key (user_id, activity_day)
);

create index if not exists admin_analytics_user_activity_day_idx
  on public.admin_analytics_user_activity (activity_day, user_id);

alter table public.admin_analytics_user_activity enable row level security;
revoke all on table public.admin_analytics_user_activity from public, anon, authenticated;

create table if not exists public.admin_analytics_tracking_state (
  id boolean primary key default true check (id),
  activity_tracking_started_on date not null
);

insert into public.admin_analytics_tracking_state (id, activity_tracking_started_on)
values (true, (now() at time zone 'UTC')::date)
on conflict (id) do nothing;

alter table public.admin_analytics_tracking_state enable row level security;
revoke all on table public.admin_analytics_tracking_state from public, anon, authenticated;

create or replace function public.capture_admin_analytics_activity()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_activity_changed boolean;
begin
  if tg_op = 'INSERT' then
    v_activity_changed := true;
  else
    v_activity_changed := new.last_activity is distinct from old.last_activity;
  end if;

  if v_activity_changed and new.last_activity is not null then
    insert into public.admin_analytics_user_activity (user_id, activity_day)
    values (new.user_id, (new.last_activity at time zone 'UTC')::date)
    on conflict (user_id, activity_day) do nothing;
  end if;

  return new;
end;
$$;

revoke all on function public.capture_admin_analytics_activity() from public, anon, authenticated;

drop trigger if exists capture_admin_analytics_activity on public.user_sessions;
create trigger capture_admin_analytics_activity
  after insert or update of last_activity on public.user_sessions
  for each row execute function public.capture_admin_analytics_activity();

create index if not exists analytics_profiles_created_at_idx
  on public.profiles (created_at)
  where deleted_at is null;

create index if not exists analytics_profiles_status_idx
  on public.profiles (account_status)
  where deleted_at is null;

create index if not exists analytics_sessions_last_activity_idx
  on public.user_sessions (last_activity, user_id);

create index if not exists analytics_posts_created_at_idx
  on public.posts (created_at)
  where deleted_at is null;

create index if not exists analytics_reels_created_at_idx
  on public.reels (created_at)
  where deleted_at is null;

create index if not exists analytics_stories_created_at_idx
  on public.stories (created_at)
  where deleted_at is null;

create index if not exists analytics_payments_completed_at_idx
  on public.payments ((coalesce(completed_at, created_at)))
  where status = 'completed';

create or replace function public.get_admin_analytics(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_admin_role text;
  v_days integer := coalesce(p_days, 30);
  v_today_utc date := (now() at time zone 'UTC')::date;
  v_start_date date;
  v_start_at timestamptz;
  v_end_at timestamptz;
  v_activity_tracking_started_on date;
  v_result jsonb;
begin
  v_admin_role := public.current_admin_role();
  if auth.uid() is null
     or v_admin_role is null
     or v_admin_role not in ('ceo_owner', 'super_admin', 'a_admin', 'b_admin', 'admin') then
    raise exception 'Unauthorized' using errcode = '42501';
  end if;

  if v_days not in (7, 30, 90, 365) then
    raise exception 'Unsupported analytics period' using errcode = '22023';
  end if;

  select tracking.activity_tracking_started_on
    into v_activity_tracking_started_on
  from public.admin_analytics_tracking_state tracking
  where tracking.id = true;
  if v_activity_tracking_started_on is null then
    raise exception 'Analytics activity tracking is not initialized.';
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
  signup_daily as (
    select (p.created_at at time zone 'UTC')::date as day, count(*)::bigint as signups
    from public.profiles p
    where p.deleted_at is null
      and p.created_at >= v_start_at and p.created_at < v_end_at
    group by 1
  ),
  active_daily as (
    select a.activity_day as day,
           count(distinct a.user_id)::bigint as active_users
    from public.admin_analytics_user_activity a
    join public.profiles p on p.id = a.user_id and p.deleted_at is null
    where a.activity_day >= v_start_date and a.activity_day <= v_today_utc
    group by 1
  ),
  content_daily as (
    select content.day,
           sum(content.posts)::bigint as posts,
           sum(content.reels)::bigint as reels,
           sum(content.stories)::bigint as stories
    from (
      select (p.created_at at time zone 'UTC')::date as day,
             count(*)::bigint as posts, 0::bigint as reels, 0::bigint as stories
      from public.posts p
      where p.deleted_at is null and p.created_at >= v_start_at and p.created_at < v_end_at
      group by 1
      union all
      select (r.created_at at time zone 'UTC')::date,
             0::bigint, count(*)::bigint, 0::bigint
      from public.reels r
      where r.deleted_at is null and r.created_at >= v_start_at and r.created_at < v_end_at
      group by 1
      union all
      select (s.created_at at time zone 'UTC')::date,
             0::bigint, 0::bigint, count(*)::bigint
      from public.stories s
      where s.deleted_at is null and s.created_at >= v_start_at and s.created_at < v_end_at
      group by 1
    ) content
    group by content.day
  )
  select jsonb_build_object(
    'as_of', now(),
    'timezone', 'UTC',
    'period_days', v_days,
    'activity_tracking_started_on', v_activity_tracking_started_on,
    'summary', jsonb_build_object(
      'total_users', (
        select count(*)::bigint from public.profiles p where p.deleted_at is null
      ),
      'active_accounts', (
        select count(*)::bigint
        from public.profiles p
        where p.deleted_at is null and p.account_status = 'active'
      ),
      'suspended_accounts', (
        select count(*)::bigint
        from public.profiles p
        where p.deleted_at is null and p.account_status = 'suspended'
      ),
      'new_accounts', (
        select count(*)::bigint
        from public.profiles p
        where p.deleted_at is null
          and p.created_at >= v_start_at and p.created_at < v_end_at
      ),
      'new_accounts_today', (
        select count(*)::bigint
        from public.profiles p
        where p.deleted_at is null
          and p.created_at >= (v_today_utc::timestamp at time zone 'UTC')
          and p.created_at < v_end_at
      ),
      'daily_active_users', (
        select count(distinct a.user_id)::bigint
        from public.admin_analytics_user_activity a
        join public.profiles p on p.id = a.user_id and p.deleted_at is null
        where a.activity_day = v_today_utc
      ),
      'published_posts', (
        select count(*)::bigint from public.posts p where p.deleted_at is null
      ),
      'published_reels', (
        select count(*)::bigint from public.reels r where r.deleted_at is null
      ),
      'published_stories', (
        select count(*)::bigint from public.stories s where s.deleted_at is null
      ),
      'communities', (
        select count(*)::bigint from public.communities c where c.deleted_at is null
      ),
      'content_created', (
        select coalesce(sum(coalesce(d.posts, 0) + coalesce(d.reels, 0) + coalesce(d.stories, 0)), 0)::bigint
        from content_daily d
      ),
      'completed_payments', (
        select count(*)::bigint
        from public.payments p
        where p.status = 'completed'
          and coalesce(p.completed_at, p.created_at) >= v_start_at
          and coalesce(p.completed_at, p.created_at) < v_end_at
      ),
      'revenue_by_currency', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'currency', revenue.currency,
            'gross', revenue.gross,
            'net', revenue.net,
            'payments', revenue.payments
          ) order by revenue.currency
        )
        from (
          select upper(p.currency) as currency,
                 sum(p.amount_cents)::numeric / 100 as gross,
                 sum(coalesce(p.net_cents, p.amount_cents - coalesce(p.fee_cents, 0)))::numeric / 100 as net,
                 count(*)::bigint as payments
          from public.payments p
          where p.status = 'completed'
            and coalesce(p.completed_at, p.created_at) >= v_start_at
            and coalesce(p.completed_at, p.created_at) < v_end_at
          group by upper(p.currency)
        ) revenue
      ), '[]'::jsonb)
    ),
    'daily', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'date', c.day,
          'active_users', case
            when c.day < v_activity_tracking_started_on then null
            else coalesce(a.active_users, 0)
          end,
          'signups', coalesce(s.signups, 0),
          'posts', coalesce(cd.posts, 0),
          'reels', coalesce(cd.reels, 0),
          'stories', coalesce(cd.stories, 0)
        ) order by c.day
      ), '[]'::jsonb)
      from calendar c
      left join active_daily a on a.day = c.day
      left join signup_daily s on s.day = c.day
      left join content_daily cd on cd.day = c.day
    ),
    'revenue_daily', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'date', revenue.day,
          'currency', revenue.currency,
          'gross', revenue.gross,
          'net', revenue.net,
          'payments', revenue.payments
        ) order by revenue.day, revenue.currency
      ), '[]'::jsonb)
      from (
        select (coalesce(p.completed_at, p.created_at) at time zone 'UTC')::date as day,
               upper(p.currency) as currency,
               sum(p.amount_cents)::numeric / 100 as gross,
               sum(coalesce(p.net_cents, p.amount_cents - coalesce(p.fee_cents, 0)))::numeric / 100 as net,
               count(*)::bigint as payments
        from public.payments p
        where p.status = 'completed'
          and coalesce(p.completed_at, p.created_at) >= v_start_at
          and coalesce(p.completed_at, p.created_at) < v_end_at
        group by 1, 2
      ) revenue
    ),
    'providers', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'provider', revenue.provider,
          'currency', revenue.currency,
          'gross', revenue.gross,
          'net', revenue.net,
          'payments', revenue.payments
        ) order by revenue.provider, revenue.currency
      ), '[]'::jsonb)
      from (
        select p.provider,
               upper(p.currency) as currency,
               sum(p.amount_cents)::numeric / 100 as gross,
               sum(coalesce(p.net_cents, p.amount_cents - coalesce(p.fee_cents, 0)))::numeric / 100 as net,
               count(*)::bigint as payments
        from public.payments p
        where p.status = 'completed'
          and coalesce(p.completed_at, p.created_at) >= v_start_at
          and coalesce(p.completed_at, p.created_at) < v_end_at
        group by p.provider, upper(p.currency)
      ) revenue
    )
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.get_admin_analytics(integer) from public, anon;
grant execute on function public.get_admin_analytics(integer) to authenticated;
