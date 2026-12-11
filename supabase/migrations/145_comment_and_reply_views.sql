alter table public.comments
  add column if not exists views integer not null default 0;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'comments_views_nonnegative'
      and conrelid = 'public.comments'::regclass
  ) then
    alter table public.comments
      add constraint comments_views_nonnegative check (views >= 0);
  end if;
end
$$;

create table if not exists public.comment_views (
  comment_id uuid not null references public.comments(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, viewer_id)
);

alter table public.comment_views enable row level security;
revoke all on public.comment_views from public, anon, authenticated;

create or replace function public.record_comment_view(p_comment_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_viewer_id uuid := auth.uid();
  v_author_id uuid;
  v_views integer;
  v_inserted integer;
begin
  if v_viewer_id is null then
    raise exception 'Authenticated viewer required';
  end if;

  select user_id, coalesce(views, 0)
    into v_author_id, v_views
    from public.comments
    where id = p_comment_id and deleted_at is null;

  if not found then
    raise exception 'Comment not found';
  end if;

  if v_author_id = v_viewer_id then
    return v_views;
  end if;

  insert into public.comment_views (comment_id, viewer_id)
    values (p_comment_id, v_viewer_id)
    on conflict (comment_id, viewer_id) do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted > 0 then
    update public.comments
      set views = coalesce(views, 0) + 1
      where id = p_comment_id and deleted_at is null
      returning views into v_views;
  else
    select coalesce(views, 0)
      into v_views
      from public.comments
      where id = p_comment_id and deleted_at is null;
  end if;

  return coalesce(v_views, 0);
end;
$$;

revoke all on function public.record_comment_view(uuid) from public, anon;
grant execute on function public.record_comment_view(uuid) to authenticated;

notify pgrst, 'reload schema';
