create table if not exists public.call_participant_departures (
  call_id text not null references public.active_calls(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  left_at timestamptz not null default now(),
  primary key (call_id, user_id)
);

alter table public.call_participant_departures enable row level security;
revoke all privileges on table public.call_participant_departures from public, anon, authenticated;
grant all privileges on table public.call_participant_departures to service_role;

create or replace function public.leave_group_call(p_call_id text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_caller_id uuid;
  v_callee_ids text[];
  v_group_name text;
  v_status text;
begin
  if v_user_id is null then
    raise exception 'Authenticated user required' using errcode = '42501';
  end if;

  select caller_id, coalesce(callee_ids, array[]::text[]), group_name, status
    into v_caller_id, v_callee_ids, v_group_name, v_status
    from public.active_calls
    where id = p_call_id
    for update;

  if not found
    or v_user_id::text = v_caller_id::text
    or v_user_id::text <> all(v_callee_ids)
    or v_group_name is null then
    raise exception 'Call participant is unavailable' using errcode = '42501';
  end if;
  if v_status not in ('answered', 'connected') then
    raise exception 'Call is not active' using errcode = '22023';
  end if;

  insert into public.call_participant_departures (call_id, user_id)
  values (p_call_id, v_user_id)
  on conflict (call_id, user_id) do nothing;
end;
$$;

revoke all on function public.leave_group_call(text) from public, anon, authenticated;
grant execute on function public.leave_group_call(text) to authenticated;

create or replace function public.decline_group_call_invitation(p_call_id text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_caller_id uuid;
  v_callee_ids text[];
  v_group_name text;
  v_status text;
begin
  if v_user_id is null then
    raise exception 'Authenticated user required' using errcode = '42501';
  end if;

  select caller_id, coalesce(callee_ids, array[]::text[]), group_name, status
    into v_caller_id, v_callee_ids, v_group_name, v_status
    from public.active_calls
    where id = p_call_id
    for update;

  if not found
    or v_user_id::text = v_caller_id::text
    or v_user_id::text <> all(v_callee_ids)
    or v_group_name is null then
    raise exception 'Call participant is unavailable' using errcode = '42501';
  end if;
  if v_status not in ('ringing', 'answered', 'connected') then
    raise exception 'Call is no longer available' using errcode = '22023';
  end if;

  insert into public.call_participant_departures (call_id, user_id)
  values (p_call_id, v_user_id)
  on conflict (call_id, user_id) do nothing;
  return v_caller_id::text;
end;
$$;

revoke all on function public.decline_group_call_invitation(text) from public, anon, authenticated;
grant execute on function public.decline_group_call_invitation(text) to authenticated;

create or replace function public.call_participant_has_left(p_call_id text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authenticated user required' using errcode = '42501';
  end if;
  if not exists (
    select 1
    from public.active_calls call_row
    where call_row.id = p_call_id
      and (
        call_row.caller_id = v_user_id
        or v_user_id::text = any(coalesce(call_row.callee_ids, array[]::text[]))
      )
  ) then
    raise exception 'Call participant is unavailable' using errcode = '42501';
  end if;
  return exists (
    select 1
    from public.call_participant_departures departed
    where departed.call_id = p_call_id
      and departed.user_id = v_user_id
  );
end;
$$;

revoke all on function public.call_participant_has_left(text) from public, anon, authenticated;
grant execute on function public.call_participant_has_left(text) to authenticated;

create or replace function public.accept_call_invitation(p_call_id text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_caller_id uuid;
  v_status text;
begin
  if v_user_id is null then
    raise exception 'Authenticated user required' using errcode = '42501';
  end if;

  select caller_id, status
    into v_caller_id, v_status
    from public.active_calls
    where id = p_call_id
      and v_user_id::text = any(coalesce(callee_ids, array[]::text[]))
      and not exists (
        select 1
        from public.call_participant_departures departed
        where departed.call_id = active_calls.id
          and departed.user_id = v_user_id
      )
    for update;

  if not found then
    raise exception 'Call is unavailable' using errcode = '42501';
  end if;

  if v_status = 'ringing' then
    update public.active_calls
      set status = 'answered'
      where id = p_call_id;
  elsif v_status not in ('answered', 'connected') then
    raise exception 'Call is no longer available to answer' using errcode = '42501';
  end if;

  return v_caller_id::text;
end;
$$;

revoke all on function public.accept_call_invitation(text) from public, anon, authenticated;
grant execute on function public.accept_call_invitation(text) to authenticated;

notify pgrst, 'reload schema';
