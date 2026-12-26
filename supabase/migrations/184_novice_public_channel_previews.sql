-- Keep public-channel previews read-only for members who still hold Novice.
create or replace function public.community_user_can_preview_public_channel(
  p_community_id uuid,
  p_user_id uuid,
  p_channel_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  effective_role_id uuid;
  role_is_novice boolean := false;
  role_can_view boolean := false;
  target_channel public.community_channels;
  target_category_id uuid;
  has_target_rules boolean := false;
  has_novice_rule boolean := false;
  permission_override text;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then return false; end if;

  select * into target_channel
  from public.community_channels ch
  where ch.id = p_channel_id
    and ch.community_id = p_community_id
    and ch.deleted_at is null;
  if not found or coalesce(target_channel.is_private, false) then return false; end if;

  if not exists (
    select 1 from public.community_members m
    where m.community_id = p_community_id and m.user_id = p_user_id
  ) then return false; end if;

  effective_role_id := public.get_effective_community_role_id(p_community_id, p_user_id);
  if effective_role_id is null then return false; end if;

  select
    r.is_default and lower(trim(r.name)) in ('novice', 'novis'),
    coalesce((r.permissions ->> 'viewChannels')::boolean, false)
  into role_is_novice, role_can_view
  from public.community_roles r
  where r.id = effective_role_id and r.community_id = p_community_id;
  if not role_is_novice or not role_can_view then return false; end if;

  if exists (
    select 1 from public.community_member_channel_access mca
    where mca.community_id = p_community_id
      and mca.channel_id = p_channel_id
      and mca.user_id = p_user_id
  ) then return false; end if;

  select cpo.state into permission_override
  from public.channel_permission_overrides cpo
  where cpo.community_id = p_community_id
    and cpo.channel_id = p_channel_id
    and cpo.role_id = effective_role_id
    and cpo.permission = 'viewChannel'
  limit 1;
  if permission_override = 'deny' then return false; end if;

  target_category_id := target_channel.category_id;
  if target_category_id is null and target_channel.category is not null then
    select cc.id into target_category_id
    from public.community_channel_categories cc
    where cc.community_id = p_community_id
      and cc.name = target_channel.category
    limit 1;
  end if;

  if target_category_id is not null then
    select cpo.state into permission_override
    from public.category_permission_overrides cpo
    where cpo.community_id = p_community_id
      and cpo.category_id = target_category_id
      and cpo.role_id = effective_role_id
      and cpo.permission = 'viewChannel'
      and cpo.apply_to_channels = true
    limit 1;
    if permission_override = 'deny' then return false; end if;
  end if;

  select exists (
    select 1 from public.community_access_rules ar
    where ar.community_id = p_community_id
      and ar.target_type = 'channel'
      and ar.target_id = p_channel_id
  ) into has_target_rules;

  if has_target_rules then
    select exists (
      select 1 from public.community_access_rules ar
      where ar.community_id = p_community_id
        and ar.target_type = 'channel'
        and ar.target_id = p_channel_id
        and ar.role_id = effective_role_id
    ) into has_novice_rule;
  elsif target_category_id is not null then
    select exists (
      select 1 from public.community_access_rules ar
      where ar.community_id = p_community_id
        and ar.target_type = 'category'
        and ar.target_id = target_category_id
    ) into has_target_rules;

    if has_target_rules then
      select exists (
        select 1 from public.community_access_rules ar
        where ar.community_id = p_community_id
          and ar.target_type = 'category'
          and ar.target_id = target_category_id
          and ar.role_id = effective_role_id
      ) into has_novice_rule;
    end if;
  end if;

  return has_target_rules and not has_novice_rule;
end;
$$;

alter function public.community_user_can_preview_public_channel(uuid, uuid, uuid) owner to postgres;
revoke all on function public.community_user_can_preview_public_channel(uuid, uuid, uuid) from public;
grant execute on function public.community_user_can_preview_public_channel(uuid, uuid, uuid) to authenticated;

drop policy if exists community_channels_effective_role_read on public.community_channels;
create policy community_channels_effective_role_read
  on public.community_channels for select to authenticated
  using (
    public.community_user_can_access_channel(community_id, auth.uid(), id, 'view')
    or public.community_user_can_open_verification_panel(community_id, auth.uid(), id)
    or public.community_user_can_preview_public_channel(community_id, auth.uid(), id)
  );

drop policy if exists community_channels_effective_role_access on public.community_channels;
create policy community_channels_effective_role_access
  on public.community_channels as restrictive for select to authenticated
  using (
    public.community_user_can_access_channel(community_id, auth.uid(), id, 'view')
    or public.community_user_can_open_verification_panel(community_id, auth.uid(), id)
    or public.community_user_can_preview_public_channel(community_id, auth.uid(), id)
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
    or public.community_user_can_preview_public_channel(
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
          or public.community_user_can_preview_public_channel(ch.community_id, auth.uid(), ch.id)
        )
    )
  );
