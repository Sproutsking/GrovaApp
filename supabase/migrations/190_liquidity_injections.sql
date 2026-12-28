create table if not exists public.liquidity_injections (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.profiles(id) on delete restrict,
  ep_amount numeric not null check (ep_amount > 0),
  reason text not null check (length(trim(reason)) > 0),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists liquidity_injections_created_at_idx
  on public.liquidity_injections (created_at desc);

alter table public.liquidity_injections enable row level security;
revoke all on public.liquidity_injections from public, anon;
grant select, insert on public.liquidity_injections to authenticated;

drop policy if exists liquidity_injections_admin_read on public.liquidity_injections;
create policy liquidity_injections_admin_read on public.liquidity_injections
  for select to authenticated
  using (public.current_admin_role() is not null);

drop policy if exists liquidity_injections_ceo_insert on public.liquidity_injections;
create policy liquidity_injections_ceo_insert on public.liquidity_injections
  for insert to authenticated
  with check (
    admin_id = auth.uid()
    and public.current_admin_role() = 'ceo_owner'
  );

notify pgrst, 'reload schema';
