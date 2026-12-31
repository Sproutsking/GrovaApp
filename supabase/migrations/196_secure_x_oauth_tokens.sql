alter table public.tokens
  add column if not exists refresh_locked_until timestamptz;

update public.connections legacy
set provider = 'x'
where legacy.provider = 'twitter'
  and not exists (
    select 1
    from public.connections current_x
    where current_x.user_id = legacy.user_id
      and current_x.provider = 'x'
  );

drop policy if exists tokens_owner_select on public.tokens;
create policy tokens_owner_select on public.tokens
  for select
  using (
    exists (
      select 1
      from public.connections c
      where c.id = tokens.connection_id
        and c.user_id = auth.uid()
        and c.provider not in ('facebook', 'instagram', 'x', 'twitter')
    )
  );

drop policy if exists tokens_owner_insert on public.tokens;
create policy tokens_owner_insert on public.tokens
  for insert
  with check (
    exists (
      select 1
      from public.connections c
      where c.id = tokens.connection_id
        and c.user_id = auth.uid()
        and c.provider not in ('facebook', 'instagram', 'x', 'twitter')
    )
  );

drop policy if exists tokens_owner_update on public.tokens;
create policy tokens_owner_update on public.tokens
  for update
  using (
    exists (
      select 1
      from public.connections c
      where c.id = tokens.connection_id
        and c.user_id = auth.uid()
        and c.provider not in ('facebook', 'instagram', 'x', 'twitter')
    )
  )
  with check (
    exists (
      select 1
      from public.connections c
      where c.id = tokens.connection_id
        and c.user_id = auth.uid()
        and c.provider not in ('facebook', 'instagram', 'x', 'twitter')
    )
  );

drop policy if exists tokens_owner_delete on public.tokens;
create policy tokens_owner_delete on public.tokens
  for delete
  using (
    exists (
      select 1
      from public.connections c
      where c.id = tokens.connection_id
        and c.user_id = auth.uid()
        and c.provider not in ('facebook', 'instagram', 'x', 'twitter')
    )
  );

create or replace function public.claim_x_oauth_token_refresh(p_connection_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_claimed boolean := false;
begin
  update public.tokens token
  set refresh_locked_until = clock_timestamp() + interval '45 seconds'
  from public.connections connection
  where token.connection_id = p_connection_id
    and token.revoked = false
    and (token.refresh_locked_until is null or token.refresh_locked_until <= clock_timestamp())
    and connection.id = token.connection_id
    and connection.provider in ('x', 'twitter')
  returning true into v_claimed;

  return coalesce(v_claimed, false);
end;
$$;

create or replace function public.release_x_oauth_token_refresh(p_connection_id uuid)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_released boolean := false;
begin
  update public.tokens token
  set refresh_locked_until = null
  from public.connections connection
  where token.connection_id = p_connection_id
    and connection.id = token.connection_id
    and connection.provider in ('x', 'twitter')
  returning true into v_released;

  return coalesce(v_released, false);
end;
$$;

alter function public.claim_x_oauth_token_refresh(uuid) owner to postgres;
alter function public.release_x_oauth_token_refresh(uuid) owner to postgres;
revoke all on function public.claim_x_oauth_token_refresh(uuid) from public, anon, authenticated;
revoke all on function public.release_x_oauth_token_refresh(uuid) from public, anon, authenticated;
grant execute on function public.claim_x_oauth_token_refresh(uuid) to service_role;
grant execute on function public.release_x_oauth_token_refresh(uuid) to service_role;

comment on column public.tokens.refresh_locked_until is
  'Short-lived server-only lease preventing concurrent X OAuth refresh-token rotations.';

notify pgrst, 'reload schema';
