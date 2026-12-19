alter table public.active_calls
  add column if not exists group_id text
    references public.group_chats(id) on delete set null;

drop function if exists public.start_call_invitation(text, text[], text, text);

create function public.start_call_invitation(
  p_call_id text,
  p_callee_ids text[],
  p_call_type text default 'audio',
  p_group_name text default null,
  p_group_id text default null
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
  elsif nullif(trim(p_group_name), '') is not null then
    raise exception 'A valid group is required for a group call' using errcode = '22023';
  end if;

  select count(*)
    into v_profile_count
    from public.profiles profile
    where profile.id::text = any(v_callee_ids);

  if v_profile_count <> cardinality(v_callee_ids) then
    raise exception 'One or more call recipients are unavailable' using errcode = '22023';
  end if;

  insert into public.active_calls (
    id,
    caller_id,
    callee_ids,
    call_type,
    group_name,
    group_id,
    status
  )
  values (
    p_call_id,
    v_caller_id,
    v_callee_ids,
    p_call_type,
    v_group_name,
    p_group_id,
    'ringing'
  );

  return v_callee_ids;
end;
$$;

revoke all on function public.start_call_invitation(text, text[], text, text, text) from public, anon, authenticated;
grant execute on function public.start_call_invitation(text, text[], text, text, text) to authenticated;

notify pgrst, 'reload schema';
