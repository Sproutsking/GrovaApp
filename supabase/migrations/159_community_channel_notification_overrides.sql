create table if not exists public.community_user_channel_notification_preferences (
  user_id uuid not null references public.profiles(id) on delete cascade,
  community_id uuid not null references public.communities(id) on delete cascade,
  channel_id uuid not null references public.community_channels(id) on delete cascade,
  mode text not null check (mode in ('all', 'mentions', 'none')),
  updated_at timestamptz not null default now(),
  primary key (user_id, channel_id)
);

alter table public.community_user_channel_notification_preferences enable row level security;

drop policy if exists community_user_channel_notification_preferences_member
  on public.community_user_channel_notification_preferences;
create policy community_user_channel_notification_preferences_member
  on public.community_user_channel_notification_preferences
  for all
  using (
    auth.uid() = user_id
    and public.community_user_can_access_channel(community_id, auth.uid(), channel_id, 'view')
  )
  with check (
    auth.uid() = user_id
    and public.community_user_can_access_channel(community_id, auth.uid(), channel_id, 'view')
  );

insert into public.community_user_channel_notification_preferences (
  user_id,
  community_id,
  channel_id,
  mode,
  updated_at
)
select
  channel_preferences.user_id,
  channel.community_id,
  channel_preferences.channel_id,
  channel_preferences.mode,
  channel_preferences.updated_at
from public.channel_notification_preferences channel_preferences
join public.community_channels channel on channel.id = channel_preferences.channel_id
where channel_preferences.mode in ('mentions', 'none')
on conflict (user_id, channel_id) do nothing;

create or replace function public.set_community_notification_preferences(
  p_community_id uuid,
  p_message_mode text default null,
  p_channel_modes jsonb default '{}'::jsonb
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  channel_setting record;
  target_channel_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if p_message_mode is not null and p_message_mode not in ('all', 'mentions', 'none') then
    raise exception 'Invalid community message notification mode';
  end if;
  if p_channel_modes is null or jsonb_typeof(p_channel_modes) <> 'object' then
    raise exception 'Channel notification overrides must be an object';
  end if;
  if not exists (
    select 1
    from public.community_members member
    where member.community_id = p_community_id
      and member.user_id = auth.uid()
  ) then
    raise exception 'Community membership required';
  end if;

  if p_message_mode is not null then
    insert into public.community_user_notification_preferences (
      user_id,
      community_id,
      message_mode,
      updated_at
    )
    values (auth.uid(), p_community_id, p_message_mode, now())
    on conflict (user_id, community_id) do update
      set message_mode = excluded.message_mode,
          updated_at = excluded.updated_at;
  end if;

  for channel_setting in
    select key, value
    from jsonb_each_text(p_channel_modes)
  loop
    begin
      target_channel_id := channel_setting.key::uuid;
    exception when invalid_text_representation then
      raise exception 'Invalid channel id in notification overrides';
    end;

    if not exists (
      select 1
      from public.community_channels channel
      where channel.id = target_channel_id
        and channel.community_id = p_community_id
        and public.community_user_can_access_channel(
          p_community_id,
          auth.uid(),
          target_channel_id,
          'view'
        )
    ) then
      raise exception 'Channel is unavailable for notification preferences';
    end if;

    if channel_setting.value = 'inherit' then
      delete from public.community_user_channel_notification_preferences
      where user_id = auth.uid()
        and community_id = p_community_id
        and channel_id = target_channel_id;
    elsif channel_setting.value in ('all', 'mentions', 'none') then
      insert into public.community_user_channel_notification_preferences (
        user_id,
        community_id,
        channel_id,
        mode,
        updated_at
      )
      values (
        auth.uid(),
        p_community_id,
        target_channel_id,
        channel_setting.value,
        now()
      )
      on conflict (user_id, channel_id) do update
        set mode = excluded.mode,
            updated_at = excluded.updated_at;
    else
      raise exception 'Invalid channel notification mode';
    end if;
  end loop;
end;
$$;

revoke all on function public.set_community_notification_preferences(uuid, text, jsonb)
  from public, anon;
grant execute on function public.set_community_notification_preferences(uuid, text, jsonb)
  to authenticated;
