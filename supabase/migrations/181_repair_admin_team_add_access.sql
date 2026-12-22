-- Keep the dashboard roster readable to admins and handle duplicate checks in
-- the security-definer RPC instead of requiring a client-side table read.
grant select on table public.admin_team to authenticated;

drop policy if exists admin_team_admin_roster_read on public.admin_team;
create policy admin_team_admin_roster_read on public.admin_team
for select to authenticated
using (
  status = 'active'
  and public.current_admin_role() is not null
);

create sequence if not exists public.admin_team_xa_id_seq;

do $$
declare
  next_sequence_value bigint;
  next_available_id bigint;
begin
  select last_value + case when is_called then 1 else 0 end
  into next_sequence_value
  from public.admin_team_xa_id_seq;

  select coalesce(max(xa_id)::bigint + 1, 1)
  into next_available_id
  from public.admin_team;

  perform setval(
    'public.admin_team_xa_id_seq',
    greatest(next_sequence_value, next_available_id),
    false
  );
end;
$$;

create or replace function public.assign_admin_team_xa_id()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.xa_id is null then
    new.xa_id := nextval('public.admin_team_xa_id_seq');
  end if;
  return new;
end;
$$;

revoke all on function public.assign_admin_team_xa_id() from public;

drop trigger if exists admin_team_assign_xa_id on public.admin_team;
create trigger admin_team_assign_xa_id
before insert on public.admin_team
for each row execute function public.assign_admin_team_xa_id();

drop function if exists public.manage_admin_member(text, uuid, uuid, text, jsonb);

create or replace function public.manage_admin_member(
  p_action text,
  p_member_id uuid default null,
  p_user_id uuid default null,
  p_role text default null,
  p_permissions text[] default null
)
returns public.admin_team
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_role text := public.current_admin_role();
  target public.admin_team;
begin
  if caller_role is distinct from 'ceo_owner' then
    raise exception 'Only the CEO can manage admin access';
  end if;

  if p_action is null or p_action not in ('add', 'remove', 'restore', 'update') then
    raise exception 'Invalid admin action';
  end if;

  if p_action = 'add' then
    if p_user_id is null then
      raise exception 'User id is required';
    end if;

    if p_user_id = auth.uid() then
      raise exception 'You cannot add or change your own admin account';
    end if;

    if p_role is not null and p_role not in ('ceo_owner', 'super_admin', 'a_admin', 'b_admin', 'admin', 'support') then
      raise exception 'Invalid admin role';
    end if;

    if p_role = 'ceo_owner' then
      raise exception 'The CEO role cannot be assigned to another account';
    end if;

    select * into target
    from public.admin_team
    where user_id = p_user_id
    for update;

    if target.id is not null and target.status = 'active' then
      raise exception 'This user is already an active admin team member';
    end if;

    insert into public.admin_team(user_id, email, full_name, role, permissions, status, created_at, created_by)
    select p.id, p.email, p.full_name, coalesce(p_role, 'support'),
      coalesce(p_permissions, ARRAY[]::text[]), 'active', now(), auth.uid()
    from public.profiles p
    where p.id = p_user_id
    on conflict (user_id) do update set
      role = excluded.role,
      permissions = excluded.permissions,
      status = 'active',
      full_name = excluded.full_name,
      email = excluded.email
    returning * into target;

    if target.id is null then
      raise exception 'User profile not found';
    end if;

    return target;
  end if;

  select * into target
  from public.admin_team
  where id = p_member_id
  for update;

  if target.id is null then
    raise exception 'Admin member not found';
  end if;

  if p_action = 'update' and p_role is not null
     and p_role not in ('ceo_owner', 'super_admin', 'a_admin', 'b_admin', 'admin', 'support') then
    raise exception 'Invalid admin role';
  end if;

  if p_action = 'update' and p_role = 'ceo_owner' and target.user_id <> auth.uid() then
    raise exception 'The CEO role cannot be assigned to another account';
  end if;

  if target.user_id = auth.uid() and p_action in ('remove', 'update') then
    raise exception 'You cannot remove or demote your own active admin account';
  end if;

  if p_action = 'remove' then
    update public.admin_team
    set status = 'inactive'
    where id = target.id
    returning * into target;
  elsif p_action = 'restore' then
    update public.admin_team
    set status = 'active'
    where id = target.id
    returning * into target;
  else
    update public.admin_team
    set role = coalesce(p_role, role), permissions = coalesce(p_permissions, permissions)
    where id = target.id
    returning * into target;
  end if;

  return target;
end;
$$;

revoke all on function public.manage_admin_member(text, uuid, uuid, text, text[]) from public;
grant execute on function public.manage_admin_member(text, uuid, uuid, text, text[]) to authenticated;
