create table if not exists public.content_view_metrics (
  viewer_id uuid not null references auth.users(id) on delete cascade,
  content_type text not null check (content_type in ('post', 'reel', 'story')),
  content_id uuid not null,
  qualified_views bigint not null default 0 check (qualified_views >= 0),
  engaged_views bigint not null default 0 check (engaged_views >= 0),
  deep_views bigint not null default 0 check (deep_views >= 0),
  total_dwell_seconds bigint not null default 0 check (total_dwell_seconds >= 0),
  last_viewed_at timestamptz not null default now(),
  primary key (viewer_id, content_type, content_id)
);

alter table public.content_view_metrics enable row level security;
revoke all on public.content_view_metrics from public, anon, authenticated;

create or replace function public.record_qualified_content_view(
  p_content_type text,
  p_content_id uuid,
  p_dwell_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_viewer_id uuid := auth.uid();
  v_owner_id uuid;
  v_minimum_seconds integer;
  v_recorded integer := 0;
begin
  if v_viewer_id is null then
    raise exception 'Authenticated viewer required' using errcode = '42501';
  end if;

  if p_content_type is null or p_content_id is null
    or p_content_type not in ('post', 'reel', 'story') then
    raise exception 'Unsupported content type' using errcode = '22023';
  end if;

  v_minimum_seconds := case p_content_type
    when 'story' then 4
    else 5
  end;
  if p_dwell_seconds is null or p_dwell_seconds < v_minimum_seconds then
    return false;
  end if;
  if p_dwell_seconds > 3600 then
    raise exception 'Dwell time exceeds the allowed maximum' using errcode = '22023';
  end if;

  if p_content_type = 'post' then
    select user_id into v_owner_id
      from public.posts
      where id = p_content_id and deleted_at is null
      for share;
  elsif p_content_type = 'reel' then
    select user_id into v_owner_id
      from public.reels
      where id = p_content_id and deleted_at is null
      for share;
  else
    select user_id into v_owner_id
      from public.stories
      where id = p_content_id and deleted_at is null
      for share;
  end if;

  if not found or v_owner_id is null or v_owner_id = v_viewer_id then
    return false;
  end if;

  insert into public.content_view_metrics (
    viewer_id,
    content_type,
    content_id,
    qualified_views,
    engaged_views,
    deep_views,
    total_dwell_seconds,
    last_viewed_at
  )
  values (
    v_viewer_id,
    p_content_type,
    p_content_id,
    1,
    (p_dwell_seconds >= 15)::integer,
    (p_dwell_seconds >= 60)::integer,
    p_dwell_seconds,
    now()
  )
  on conflict (viewer_id, content_type, content_id)
  do update set
    qualified_views = content_view_metrics.qualified_views + 1,
    engaged_views = content_view_metrics.engaged_views + (excluded.total_dwell_seconds >= 15)::integer,
    deep_views = content_view_metrics.deep_views + (excluded.total_dwell_seconds >= 60)::integer,
    total_dwell_seconds = content_view_metrics.total_dwell_seconds + excluded.total_dwell_seconds,
    last_viewed_at = now()
  where content_view_metrics.last_viewed_at <= now() - interval '24 hours';

  get diagnostics v_recorded = row_count;
  if v_recorded = 0 then
    return false;
  end if;

  if p_content_type = 'post' then
    update public.posts set views = coalesce(views, 0) + 1 where id = p_content_id;
  elsif p_content_type = 'reel' then
    update public.reels set views = coalesce(views, 0) + 1 where id = p_content_id;
  else
    update public.stories set views = coalesce(views, 0) + 1 where id = p_content_id;
  end if;

  return true;
end;
$$;

revoke all on function public.record_qualified_content_view(text, uuid, integer) from public, anon;
grant execute on function public.record_qualified_content_view(text, uuid, integer) to authenticated;

notify pgrst, 'reload schema';
