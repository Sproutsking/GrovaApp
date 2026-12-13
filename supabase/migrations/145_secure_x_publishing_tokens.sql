-- X provider credentials are server-managed and must never be readable or
-- writable through the authenticated browser role.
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

-- Purge legacy browser-written X tokens before denying browser access to the
-- table. Those grants must be reauthorized through the secure flow.
update public.tokens t
set encrypted_token = null,
    refresh_token = null,
    expires_at = null,
    revoked = true
from public.connections c
where c.id = t.connection_id
  and c.provider in ('x', 'twitter')
  and (
    t.encrypted_token is null
    or substring(t.encrypted_token from 1 for 4) <> convert_to('xv1.', 'UTF8')
    or left(coalesce(t.refresh_token, ''), 2) <> (chr(92) || 'x')
  );

update public.connections c
set auth_status = 'expired'
where c.provider in ('x', 'twitter')
  and c.auth_status = 'active'
  and not exists (
    select 1
    from public.tokens t
    where t.connection_id = c.id
      and not t.revoked
      and t.encrypted_token is not null
      and substring(t.encrypted_token from 1 for 4) = convert_to('xv1.', 'UTF8')
      and left(coalesce(t.refresh_token, ''), 2) = (chr(92) || 'x')
  );

-- Use a short-lived database lease so concurrent publishing/sync requests do
-- not race to consume the same rotating X refresh token.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.x_token_refresh_locks (
  connection_id uuid primary key references public.connections(id) on delete cascade,
  lock_id uuid not null,
  locked_until timestamptz not null
);
revoke all on private.x_token_refresh_locks from public, anon, authenticated, service_role;

create or replace function public.try_acquire_x_token_refresh_lock(
  p_connection_id uuid,
  p_lock_id uuid,
  p_lock_ttl_seconds integer default 30
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_acquired boolean;
begin
  insert into private.x_token_refresh_locks (connection_id, lock_id, locked_until)
  values (
    p_connection_id,
    p_lock_id,
    clock_timestamp() + make_interval(secs => least(greatest(coalesce(p_lock_ttl_seconds, 30), 5), 120))
  )
  on conflict (connection_id) do update
    set lock_id = excluded.lock_id,
        locked_until = excluded.locked_until
    where private.x_token_refresh_locks.locked_until <= clock_timestamp()
  returning true into v_acquired;

  return coalesce(v_acquired, false);
end;
$$;

create or replace function public.release_x_token_refresh_lock(
  p_connection_id uuid,
  p_lock_id uuid
)
returns void
language sql
security definer
set search_path = pg_catalog, public, private
as $$
  delete from private.x_token_refresh_locks
  where connection_id = p_connection_id
    and lock_id = p_lock_id;
$$;

revoke all on function public.try_acquire_x_token_refresh_lock(uuid, uuid, integer) from public, anon, authenticated;
revoke all on function public.release_x_token_refresh_lock(uuid, uuid) from public, anon, authenticated;
grant execute on function public.try_acquire_x_token_refresh_lock(uuid, uuid, integer) to service_role;
grant execute on function public.release_x_token_refresh_lock(uuid, uuid) to service_role;

-- Legacy browser-stored X tokens are not accepted as secure publishing grants.
create or replace function public.get_distribution_connection_states(p_user_id uuid)
returns table (
  provider text,
  auth_status text,
  platform_user_id text,
  has_valid_token boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    c.provider,
    c.auth_status,
    c.platform_user_id,
    exists (
      select 1
      from public.tokens t
      where t.connection_id = c.id
        and t.revoked = false
        and t.encrypted_token is not null
        and (
          c.provider not in ('x', 'twitter')
          or (
            substring(t.encrypted_token from 1 for 4) = convert_to('xv1.', 'UTF8')
            and left(coalesce(t.refresh_token, ''), 2) = (chr(92) || 'x')
          )
        )
        and (t.expires_at is null or t.expires_at > now())
    ) as has_valid_token
  from public.connections c
  where c.user_id = auth.uid()
    and c.user_id = p_user_id;
$$;

revoke all on function public.get_distribution_connection_states(uuid) from public;
grant execute on function public.get_distribution_connection_states(uuid) to authenticated;
