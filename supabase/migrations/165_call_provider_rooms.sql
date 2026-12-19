create table if not exists public.call_provider_rooms (
  call_id text primary key references public.active_calls(id) on delete cascade,
  provider text not null default 'cloudflare_realtimekit'
    check (provider = 'cloudflare_realtimekit'),
  meeting_id text unique,
  provisioning_token uuid,
  provisioning_until timestamptz,
  created_at timestamptz not null default now()
);

alter table public.call_provider_rooms enable row level security;
revoke all privileges on table public.call_provider_rooms from public, anon, authenticated;
grant all privileges on table public.call_provider_rooms to service_role;
