drop policy if exists "Users manage own tokens" on public.tokens;
drop policy if exists tokens_self on public.tokens;

drop policy if exists tokens_owner_select on public.tokens;
create policy tokens_owner_select on public.tokens
  for select
  using (
    exists (
      select 1
      from public.connections c
      where c.id = tokens.connection_id
        and c.user_id = auth.uid()
        and c.provider not in ('facebook', 'instagram')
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
        and c.provider not in ('facebook', 'instagram')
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
        and c.provider not in ('facebook', 'instagram')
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
        and c.provider not in ('facebook', 'instagram')
    )
  )
  with check (
    exists (
      select 1
      from public.connections c
      where c.id = tokens.connection_id
        and c.user_id = auth.uid()
        and c.provider not in ('facebook', 'instagram')
    )
  );
