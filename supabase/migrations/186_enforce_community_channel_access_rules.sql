drop policy if exists community_channels_effective_role_read on public.community_channels;
create policy community_channels_effective_role_read
  on public.community_channels for select to authenticated
  using (
    public.community_user_can_access_channel(community_id, auth.uid(), id, 'view')
    or public.community_user_can_open_verification_panel(community_id, auth.uid(), id)
  );

drop policy if exists community_channels_effective_role_access on public.community_channels;
create policy community_channels_effective_role_access
  on public.community_channels as restrictive for select to authenticated
  using (
    public.community_user_can_access_channel(community_id, auth.uid(), id, 'view')
    or public.community_user_can_open_verification_panel(community_id, auth.uid(), id)
  );

drop policy if exists community_messages_effective_role_read on public.community_messages;
create policy community_messages_effective_role_read
  on public.community_messages for select to authenticated
  using (
    public.community_user_can_access_channel(
      (select ch.community_id from public.community_channels ch where ch.id = community_messages.channel_id),
      auth.uid(),
      community_messages.channel_id,
      'view'
    )
    or public.community_user_can_open_verification_panel(
      (select ch.community_id from public.community_channels ch where ch.id = community_messages.channel_id),
      auth.uid(),
      community_messages.channel_id
    )
  );

drop policy if exists community_messages_effective_role_access on public.community_messages;
create policy community_messages_effective_role_access
  on public.community_messages as restrictive for select to authenticated
  using (
    exists (
      select 1
      from public.community_channels ch
      where ch.id = community_messages.channel_id
        and (
          public.community_user_can_access_channel(ch.community_id, auth.uid(), ch.id, 'view')
          or public.community_user_can_open_verification_panel(ch.community_id, auth.uid(), ch.id)
        )
    )
  );

drop function if exists public.community_user_can_preview_public_channel(uuid, uuid, uuid);
