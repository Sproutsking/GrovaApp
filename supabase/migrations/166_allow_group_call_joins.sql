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
