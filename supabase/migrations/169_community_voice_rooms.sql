alter table public.active_calls
  add column if not exists community_id uuid
    references public.communities(id) on delete set null,
  add column if not exists community_channel_id uuid
    references public.community_channels(id) on delete set null;

update public.community_roles
set permissions = jsonb_set(
  jsonb_set(
    jsonb_set(
      coalesce(permissions, '{}'::jsonb),
      '{joinVoiceRooms}',
      to_jsonb(true),
      true
    ),
    '{speakInVoiceRooms}',
    to_jsonb(coalesce((permissions ->> 'sendMessages')::boolean, false)),
    true
  ),
  '{streamInVoiceRooms}',
  to_jsonb(coalesce((permissions ->> 'administrator')::boolean, false)),
  true
)
where name is not null;

drop function if exists public.start_call_invitation(text, text[], text, text, text);

create function public.start_call_invitation(
  p_call_id text,
  p_callee_ids text[],
  p_call_type text default 'audio',
  p_group_name text default null,
  p_group_id text default null,
  p_community_id uuid default null,
  p_community_channel_id uuid default null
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
  v_group_name text;
  v_group_member_ids uuid[];
  v_channel public.community_channels;
  v_effective_role_id uuid;
  v_role_permissions jsonb;
  v_member_ids uuid[];
begin
  if v_caller_id is null then
    raise exception 'Authenticated caller required' using errcode = '42501';
  end if;

  if p_call_id is null or p_call_id !~ '^[A-Za-z0-9_-]{1,128}$'
    or p_callee_ids is null
    or cardinality(p_callee_ids) < 1
    or cardinality(p_callee_ids) > 32
  then
    raise exception 'Invalid call invitation' using errcode = '22023';
  end if;

  if p_call_type is null or p_call_type not in (
    'audio', 'video', 'group', 'group-video', 'community', 'community-video'
  ) then
    raise exception 'Unsupported call type' using errcode = '22023';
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

  if cardinality(v_callee_ids) <> cardinality(p_callee_ids)
    or v_caller_id::text = any(v_callee_ids)
  then
    raise exception 'Invalid call recipient list' using errcode = '22023';
  end if;

  if p_group_id is not null then
    select group_row.name, group_row.member_ids
      into v_group_name, v_group_member_ids
      from public.group_chats group_row
      where group_row.id = p_group_id
        and (
          group_row.created_by = v_caller_id
          or v_caller_id = any(coalesce(group_row.member_ids, array[]::uuid[]))
        );

    if not found then
      raise exception 'Group call is unavailable' using errcode = '42501';
    end if;

    if exists (
      select 1
      from unnest(v_callee_ids) as recipient(id)
      where recipient.id <> all(array(
        select member_id::text
        from unnest(coalesce(v_group_member_ids, array[]::uuid[])) as member(member_id)
      ))
    ) then
      raise exception 'Call recipients must belong to the group' using errcode = '42501';
    end if;
  elsif p_community_id is not null or p_community_channel_id is not null then
    if p_community_id is null or p_community_channel_id is null then
      raise exception 'A community voice channel is required' using errcode = '22023';
    end if;

    select channel_row
      into v_channel
      from public.community_channels channel_row
      where channel_row.id = p_community_channel_id
        and channel_row.community_id = p_community_id
        and channel_row.type = 'voice'
        and channel_row.deleted_at is null;

    if not found then
      raise exception 'Community voice room is unavailable' using errcode = '42501';
    end if;

    if not public.community_user_can_access_channel(p_community_id, v_caller_id, p_community_channel_id, 'view') then
      raise exception 'You cannot join this community voice room' using errcode = '42501';
    end if;

    v_effective_role_id := public.get_effective_community_role_id(p_community_id, v_caller_id);
    if v_effective_role_id is null then
      raise exception 'You are not a member of this community' using errcode = '42501';
    end if;

    select role_row.permissions
      into v_role_permissions
      from public.community_roles role_row
      where role_row.id = v_effective_role_id;

    if coalesce((v_role_permissions ->> 'administrator')::boolean, false)
      or coalesce((v_role_permissions ->> 'joinVoiceRooms')::boolean, false)
    then
      null;
    else
      raise exception 'You do not have permission to join community voice rooms' using errcode = '42501';
    end if;

    select coalesce(array_agg(distinct member_row.user_id), array[]::uuid[])
      into v_member_ids
      from public.community_members member_row
      where member_row.community_id = p_community_id;

    if v_caller_id <> all(coalesce(v_member_ids, array[]::uuid[]))
      and not exists (
        select 1 from public.communities c
        where c.id = p_community_id and c.owner_id = v_caller_id
      )
    then
      raise exception 'You are not a member of this community' using errcode = '42501';
    end if;

    if exists (
      select 1
      from unnest(v_callee_ids) recipient(id)
      where recipient.id::uuid <> all(coalesce(v_member_ids, array[]::uuid[]))
    ) then
      raise exception 'Call recipients must belong to the community' using errcode = '42501';
    end if;
  elsif nullif(trim(p_group_name), '') is not null then
    raise exception 'A valid group or community is required for a group call' using errcode = '22023';
  end if;

  select count(*)
    into v_profile_count
    from public.profiles profile
    where profile.id::text = any(v_callee_ids);

  if v_profile_count <> cardinality(v_callee_ids) then
    raise exception 'One or more call recipients are unavailable' using errcode = '22023';
  end if;

  insert into public.active_calls (
    id, caller_id, callee_ids, call_type, group_name, group_id,
    community_id, community_channel_id, status
  )
  values (
    p_call_id, v_caller_id, v_callee_ids, p_call_type,
    v_group_name, p_group_id, p_community_id, p_community_channel_id, 'ringing'
  );

  return v_callee_ids;
end;
$$;

revoke all on function public.start_call_invitation(text, text[], text, text, text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.start_call_invitation(text, text[], text, text, text, uuid, uuid) to authenticated;

create or replace function public.leave_community_call(p_call_id text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_caller_id uuid;
  v_status text;
  v_community_id uuid;
  v_callee_ids text[];
begin
  if v_user_id is null then
    raise exception 'Authenticated user required' using errcode = '42501';
  end if;

  select caller_id, status, community_id, coalesce(callee_ids, array[]::text[])
    into v_caller_id, v_status, v_community_id, v_callee_ids
    from public.active_calls
    where id = p_call_id
    for update;

  if not found or v_community_id is null
    or v_status not in ('ringing', 'answered', 'connected')
    or (
      v_caller_id <> v_user_id
      and v_user_id::text <> all(v_callee_ids)
    )
  then
    raise exception 'Community call participant is unavailable' using errcode = '42501';
  end if;

  insert into public.call_participant_departures(call_id, user_id)
  values (p_call_id, v_user_id)
  on conflict do nothing;
end;
$$;

revoke all on function public.leave_community_call(text) from public, anon, authenticated;
grant execute on function public.leave_community_call(text) to authenticated;

create or replace function public.decline_community_call_invitation(p_call_id text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_caller_id uuid;
  v_community_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authenticated user required' using errcode = '42501';
  end if;

  select caller_id, community_id
    into v_caller_id, v_community_id
    from public.active_calls
    where id = p_call_id
      and v_user_id::text = any(coalesce(callee_ids, array[]::text[]))
    for update;

  if not found or v_community_id is null then
    raise exception 'Community call invitation is unavailable' using errcode = '42501';
  end if;

  insert into public.call_participant_departures(call_id, user_id)
  values (p_call_id, v_user_id)
  on conflict do nothing;
  return v_caller_id::text;
end;
$$;

revoke all on function public.decline_community_call_invitation(text) from public, anon, authenticated;
grant execute on function public.decline_community_call_invitation(text) to authenticated;

notify pgrst, 'reload schema';
