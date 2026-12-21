create or replace function public.get_active_home_feed_model()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when value->>'model' in ('latest', 'fresh_mix', 'interest') then value->>'model'
    else 'fresh_mix'
  end
  from public.platform_settings
  where key = 'home_feed_model'
  union all
  select 'fresh_mix'
  where not exists (
    select 1 from public.platform_settings where key = 'home_feed_model'
  )
  limit 1
$$;

create or replace function public.set_active_home_feed_model(p_model text)
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or public.current_admin_role() is distinct from 'ceo_owner' then
    raise exception 'Only the CEO can change the home feed model.';
  end if;

  if p_model is null or p_model not in ('latest', 'fresh_mix', 'interest') then
    raise exception 'Unsupported home feed model.';
  end if;

  insert into public.platform_settings (key, value, updated_at, updated_by)
  values ('home_feed_model', jsonb_build_object('model', p_model), now(), auth.uid())
  on conflict (key) do update
    set value = excluded.value,
        updated_at = excluded.updated_at,
        updated_by = excluded.updated_by;

  return p_model;
end;
$$;

revoke all on function public.get_active_home_feed_model() from public, anon;
revoke all on function public.set_active_home_feed_model(text) from public, anon;
grant execute on function public.get_active_home_feed_model() to authenticated;
grant execute on function public.set_active_home_feed_model(text) to authenticated;
