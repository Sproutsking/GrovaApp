alter table public.active_calls enable row level security;

revoke all privileges on table public.active_calls from public, anon, authenticated;
grant select on table public.active_calls to authenticated;

drop policy if exists active_calls_participant_read on public.active_calls;
create policy active_calls_participant_read
  on public.active_calls
  for select
  to authenticated
  using (
    caller_id = auth.uid()
    or auth.uid()::text = any(coalesce(callee_ids, array[]::text[]))
  );

drop policy if exists active_calls_participant_read_guard on public.active_calls;
create policy active_calls_participant_read_guard
  on public.active_calls
  as restrictive
  for select
  to authenticated
  using (
    caller_id = auth.uid()
    or auth.uid()::text = any(coalesce(callee_ids, array[]::text[]))
  );

create or replace function public.start_call_invitation(
  p_call_id text,
  p_callee_ids text[],
  p_call_type text default 'audio',
  p_group_name text default null
)
returns text[]
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller_id uuid := auth.uid();
  v_callee_ids text[];
  v_profile_count integer;
begin
  if v_caller_id is null then
    raise exception 'Authenticated caller required' using errcode = '42501';
  end if;

  if p_call_id is null or p_call_id !~ '^[A-Za-z0-9_-]{1,128}$' then
    raise exception 'Invalid call ID' using errcode = '22023';
  end if;

  if p_call_type is null or p_call_type not in ('audio', 'video', 'group', 'group-video') then
    raise exception 'Unsupported call type' using errcode = '22023';
  end if;

  if p_group_name is not null and length(p_group_name) > 120 then
    raise exception 'Group name is too long' using errcode = '22023';
  end if;

  if p_callee_ids is null
    or cardinality(p_callee_ids) < 1
    or cardinality(p_callee_ids) > 32 then
    raise exception 'Call recipient count is invalid' using errcode = '22023';
  end if;

  if exists (
    select 1
    from unnest(p_callee_ids) as recipient(id)
    where id is null
      or id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ) then
    raise exception 'Invalid call recipient' using errcode = '22023';
  end if;

  select array_agg(distinct recipient.id order by recipient.id)
    into v_callee_ids
    from unnest(p_callee_ids) as recipient(id);

  if cardinality(v_callee_ids) <> cardinality(p_callee_ids) then
    raise exception 'Duplicate call recipient' using errcode = '22023';
  end if;

  if v_caller_id::text = any(v_callee_ids) then
    raise exception 'Caller cannot be a recipient' using errcode = '22023';
  end if;

  select count(*)
    into v_profile_count
    from public.profiles p
    where p.id::text = any(v_callee_ids);

  if v_profile_count <> cardinality(v_callee_ids) then
    raise exception 'One or more call recipients are unavailable' using errcode = '22023';
  end if;

  insert into public.active_calls (
    id,
    caller_id,
    callee_ids,
    call_type,
    group_name,
    status
  )
  values (
    p_call_id,
    v_caller_id,
    v_callee_ids,
    p_call_type,
    nullif(trim(p_group_name), ''),
    'ringing'
  );

  return v_callee_ids;
end;
$$;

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
    for update;

  if not found then
    raise exception 'Call is unavailable' using errcode = '42501';
  end if;

  if v_status is distinct from 'ringing' then
    return null;
  end if;

  update public.active_calls
    set status = 'answered'
    where id = p_call_id;

  return v_caller_id::text;
end;
$$;

create or replace function public.decline_call_invitation(p_call_id text)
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
    for update;

  if not found then
    raise exception 'Call is unavailable' using errcode = '42501';
  end if;

  if v_status is null or v_status not in ('ringing', 'answered', 'connected') then
    return null;
  end if;

  update public.active_calls
    set status = 'declined',
        ended_at = now()
    where id = p_call_id;

  return v_caller_id::text;
end;
$$;

create or replace function public.finish_call_invitation(
  p_call_id text,
  p_status text default 'ended'
)
returns text[]
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_caller_id uuid;
  v_callee_ids text[];
  v_status text;
begin
  if v_user_id is null then
    raise exception 'Authenticated user required' using errcode = '42501';
  end if;

  if p_status is null or p_status not in ('ended', 'no_answer') then
    raise exception 'Unsupported call status' using errcode = '22023';
  end if;

  select caller_id, coalesce(callee_ids, array[]::text[]), status
    into v_caller_id, v_callee_ids, v_status
    from public.active_calls
    where id = p_call_id
    for update;

  if not found
    or (
      v_caller_id is distinct from v_user_id
      and v_user_id::text <> all(v_callee_ids)
    ) then
    raise exception 'Call is unavailable' using errcode = '42501';
  end if;

  if v_status is null or v_status not in ('ringing', 'answered', 'connected') then
    return array[]::text[];
  end if;

  update public.active_calls
    set status = p_status,
        ended_at = now()
    where id = p_call_id;

  return array(
    select participant_id
    from unnest(array_cat(array[v_caller_id::text], v_callee_ids)) as participant(participant_id)
    where participant_id <> v_user_id::text
  );
end;
$$;

revoke all on function public.start_call_invitation(text, text[], text, text) from public, anon, authenticated;
revoke all on function public.accept_call_invitation(text) from public, anon, authenticated;
revoke all on function public.decline_call_invitation(text) from public, anon, authenticated;
revoke all on function public.finish_call_invitation(text, text) from public, anon, authenticated;

grant execute on function public.start_call_invitation(text, text[], text, text) to authenticated;
grant execute on function public.accept_call_invitation(text) to authenticated;
grant execute on function public.decline_call_invitation(text) to authenticated;
grant execute on function public.finish_call_invitation(text, text) to authenticated;

notify pgrst, 'reload schema';
