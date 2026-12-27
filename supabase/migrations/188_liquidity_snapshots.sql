create table if not exists public.liquidity_snapshots (
  id uuid primary key default gen_random_uuid(),
  system_state text not null
    check (system_state in ('healthy', 'warning', 'critical')),
  liquidity_ratio numeric not null default 0
    check (liquidity_ratio >= 0),
  outstanding_ep numeric not null default 0
    check (outstanding_ep >= 0),
  available_liquidity_ep numeric not null default 0
    check (available_liquidity_ep >= 0),
  net_flow_ep numeric not null default 0,
  withdrawal_velocity_24h numeric not null default 0
    check (withdrawal_velocity_24h >= 0),
  engagement_flow_24h numeric not null default 0,
  queue_length integer not null default 0
    check (queue_length >= 0),
  notes text,
  taken_by uuid references public.profiles(id) on delete set null,
  snapshot_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists liquidity_snapshots_snapshot_at_idx
  on public.liquidity_snapshots (snapshot_at desc);

alter table public.liquidity_snapshots enable row level security;
revoke all on public.liquidity_snapshots from public, anon;
grant select, insert on public.liquidity_snapshots to authenticated;

drop policy if exists liquidity_snapshots_admin_read on public.liquidity_snapshots;
create policy liquidity_snapshots_admin_read on public.liquidity_snapshots
  for select to authenticated
  using (public.current_admin_role() is not null);

drop policy if exists liquidity_snapshots_admin_insert on public.liquidity_snapshots;
create policy liquidity_snapshots_admin_insert on public.liquidity_snapshots
  for insert to authenticated
  with check (public.current_admin_role() is not null);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'liquidity_snapshots'
    ) then
    alter publication supabase_realtime add table public.liquidity_snapshots;
  end if;
end;
$$;

notify pgrst, 'reload schema';
