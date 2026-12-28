-- Store popup dismissals per admin so closing an alert does not hide it for others.
create table if not exists public.security_alert_dismissals (
  alert_id uuid not null references public.security_alerts(id) on delete cascade,
  admin_user_id uuid not null references public.profiles(id) on delete cascade,
  dismissed_at timestamptz not null default now(),
  primary key (alert_id, admin_user_id)
);

create index if not exists security_alert_dismissals_admin_idx
  on public.security_alert_dismissals(admin_user_id, alert_id);

alter table public.security_alert_dismissals enable row level security;
revoke all on table public.security_alert_dismissals from public, anon;
grant select on table public.security_alert_dismissals to authenticated;

drop policy if exists security_alert_dismissals_read_own
  on public.security_alert_dismissals;
create policy security_alert_dismissals_read_own
  on public.security_alert_dismissals
  for select to authenticated
  using (admin_user_id = auth.uid());

create or replace function public.dismiss_security_alert(p_alert_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or public.current_admin_role() is null then
    raise exception 'Unauthorized';
  end if;

  if not exists (
    select 1
    from public.security_alerts a
    where a.id = p_alert_id
      and (
        public.current_admin_role() = 'ceo_owner'
        or exists (
          select 1
          from public.security_alert_viewers v
          where v.alert_id = a.id and v.admin_user_id = auth.uid()
        )
      )
  ) then
    raise exception 'Alert is not visible to this admin';
  end if;

  insert into public.security_alert_dismissals(alert_id, admin_user_id)
  values (p_alert_id, auth.uid())
  on conflict (alert_id, admin_user_id) do nothing;
end;
$$;

revoke all on function public.dismiss_security_alert(uuid) from public;
grant execute on function public.dismiss_security_alert(uuid) to authenticated;
