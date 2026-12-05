create table if not exists public.community_user_notification_preferences (
  user_id uuid not null references public.profiles(id) on delete cascade,
  community_id uuid not null references public.communities(id) on delete cascade,
  message_mode text not null default 'all'
    check (message_mode in ('all', 'mentions', 'none')),
  updated_at timestamptz not null default now(),
  primary key (user_id, community_id)
);

alter table public.community_user_notification_preferences enable row level security;

drop policy if exists community_user_notification_preferences_member
  on public.community_user_notification_preferences;
create policy community_user_notification_preferences_member
  on public.community_user_notification_preferences
  for all
  using (
    auth.uid() = user_id
    and exists (
      select 1
      from public.community_members member
      where member.community_id = community_user_notification_preferences.community_id
        and member.user_id = auth.uid()
    )
  )
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.community_members member
      where member.community_id = community_user_notification_preferences.community_id
        and member.user_id = auth.uid()
    )
  );

create or replace function public.can_receive_community_channel_push(
  p_community_id uuid,
  p_channel_id uuid,
  p_user_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  previous_subject text;
  previous_claims text;
  can_view boolean := false;
begin
  if auth.role() is distinct from 'service_role' then
    return false;
  end if;

  previous_subject := current_setting('request.jwt.claim.sub', true);
  previous_claims := current_setting('request.jwt.claims', true);
  perform set_config('request.jwt.claim.sub', p_user_id::text, true);
  perform set_config(
    'request.jwt.claims',
    jsonb_set(
      coalesce(nullif(previous_claims, '')::jsonb, '{}'::jsonb),
      '{sub}',
      to_jsonb(p_user_id::text),
      true
    )::text,
    true
  );
  can_view := public.community_user_can_access_channel(
    p_community_id,
    p_user_id,
    p_channel_id,
    'view'
  );
  perform set_config('request.jwt.claim.sub', coalesce(previous_subject, ''), true);
  perform set_config('request.jwt.claims', coalesce(previous_claims, '{}'), true);
  return can_view;
end;
$$;

revoke all on function public.can_receive_community_channel_push(uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.can_receive_community_channel_push(uuid, uuid, uuid)
  to service_role;
