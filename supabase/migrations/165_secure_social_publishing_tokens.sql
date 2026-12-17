-- Publishing credentials for X and LinkedIn are now encrypted and managed by
-- Edge Functions. Force one-time reauthorization for legacy plaintext tokens.
alter table public.tokens
  add column if not exists refresh_locked_until timestamptz;

update public.tokens t
set revoked = true
from public.connections c
where c.id = t.connection_id
  and c.provider in ('x', 'linkedin')
  and t.revoked = false;

update public.connections c
set auth_status = 'expired'
where c.provider in ('x', 'linkedin')
  and c.auth_status = 'active'
  and exists (
    select 1
    from public.tokens t
    where t.connection_id = c.id
      and t.revoked = true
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
        and c.provider not in ('facebook', 'instagram', 'x', 'linkedin')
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
        and c.provider not in ('facebook', 'instagram', 'x', 'linkedin')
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
        and c.provider not in ('facebook', 'instagram', 'x', 'linkedin')
    )
  )
  with check (
    exists (
      select 1
      from public.connections c
      where c.id = tokens.connection_id
        and c.user_id = auth.uid()
        and c.provider not in ('facebook', 'instagram', 'x', 'linkedin')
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
        and c.provider not in ('facebook', 'instagram', 'x', 'linkedin')
    )
  );
