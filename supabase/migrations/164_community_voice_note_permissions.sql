-- Keep voice notes independently configurable from general file uploads.
update public.community_roles
set permissions = jsonb_set(
  coalesce(permissions, '{}'::jsonb),
  '{sendVoiceNotes}',
  to_jsonb(coalesce((permissions ->> 'attachFiles')::boolean, false)),
  true
)
where not (coalesce(permissions, '{}'::jsonb) ? 'sendVoiceNotes');

alter table public.channel_permission_overrides
  drop constraint if exists channel_permission_overrides_permission_check;
alter table public.channel_permission_overrides
  add constraint channel_permission_overrides_permission_check
  check (permission in ('viewChannel', 'sendMessages', 'addReactions', 'attachFiles', 'sendVoiceNotes', 'mentionEveryone', 'manageMessages'));

alter table public.category_permission_overrides
  drop constraint if exists category_permission_overrides_permission_check;
alter table public.category_permission_overrides
  add constraint category_permission_overrides_permission_check
  check (permission in ('viewChannel', 'sendMessages', 'addReactions', 'attachFiles', 'sendVoiceNotes', 'mentionEveryone', 'manageMessages'));

create or replace function public.send_community_message(
  p_channel_id uuid,
  p_user_id uuid,
  p_content text,
  p_reply_to_id uuid default null,
  p_attachments jsonb default '[]'::jsonb
)
returns public.community_messages
language plpgsql
security definer
set search_path = public
as $$
declare
  new_message public.community_messages;
  moderation_result jsonb;
  target_channel public.community_channels;
  member_role_id uuid;
  role_permissions jsonb := '{}'::jsonb;
  attachment jsonb;
  permission_name text;
  role_permission text;
  permission_allowed boolean;
  is_manager boolean;
  channel_override text;
  category_override text;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then raise exception 'Unauthorized'; end if;
  if nullif(trim(p_content), '') is null and jsonb_array_length(coalesce(p_attachments, '[]'::jsonb)) = 0 then
    raise exception 'Message cannot be empty';
  end if;

  select * into target_channel
  from public.community_channels
  where id = p_channel_id and deleted_at is null;
  if not found then raise exception 'Channel not found'; end if;

  select public.get_effective_community_role_id(target_channel.community_id, p_user_id)
    into member_role_id;
  if member_role_id is null then raise exception 'You are not a member of this community'; end if;
  if not public.community_user_can_access_channel(target_channel.community_id, p_user_id, p_channel_id, 'send') then
    raise exception 'You do not have permission to send messages in this channel';
  end if;

  if jsonb_array_length(coalesce(p_attachments, '[]'::jsonb)) > 0 then
    if not exists (
      select 1 from public.communities c
      where c.id = target_channel.community_id and c.owner_id = p_user_id
    ) then
      select r.permissions into role_permissions
      from public.community_roles r where r.id = member_role_id;
      is_manager := coalesce((role_permissions ->> 'administrator')::boolean, false)
        or coalesce((role_permissions ->> 'manageChannels')::boolean, false);

      for attachment in
        select value from jsonb_array_elements(coalesce(p_attachments, '[]'::jsonb))
      loop
        if attachment ->> 'type' = 'audio' and attachment ->> 'voiceNote' = 'true' then
          permission_name := 'sendVoiceNotes';
          role_permission := 'sendVoiceNotes';
        else
          permission_name := 'attachFiles';
          role_permission := 'attachFiles';
        end if;

        permission_allowed := is_manager
          or coalesce((role_permissions ->> role_permission)::boolean, false);
        channel_override := null;
        category_override := null;

        select cpo.state into channel_override
        from public.channel_permission_overrides cpo
        where cpo.channel_id = p_channel_id
          and cpo.role_id = member_role_id
          and cpo.permission = permission_name
        limit 1;

        if target_channel.category_id is not null then
          select cpo.state into category_override
          from public.category_permission_overrides cpo
          where cpo.category_id = target_channel.category_id
            and cpo.role_id = member_role_id
            and cpo.permission = permission_name
            and cpo.apply_to_channels = true
          limit 1;
        elsif target_channel.category is not null then
          select cpo.state into category_override
          from public.category_permission_overrides cpo
          join public.community_channel_categories cc on cc.id = cpo.category_id
          where cc.community_id = target_channel.community_id
            and cc.name = target_channel.category
            and cpo.role_id = member_role_id
            and cpo.permission = permission_name
            and cpo.apply_to_channels = true
          limit 1;
        end if;

        if not is_manager then
          if channel_override = 'deny' then
            permission_allowed := false;
          elsif channel_override = 'allow' then
            permission_allowed := true;
          elsif category_override = 'deny' then
            permission_allowed := false;
          elsif category_override = 'allow' then
            permission_allowed := true;
          end if;
        end if;

        if not permission_allowed then
          if permission_name = 'sendVoiceNotes' then
            raise exception 'You do not have permission to send voice notes in this channel';
          end if;
          raise exception 'You do not have permission to upload files in this channel';
        end if;
      end loop;
    end if;
  end if;

  moderation_result := public.moderate_community_message(p_channel_id, p_user_id, trim(coalesce(p_content, 'Attachment')));
  if coalesce((moderation_result->>'allowed')::boolean, true) = false then
    raise exception 'Message blocked by moderation: %', coalesce(moderation_result->>'reason', 'community rule');
  end if;

  insert into public.community_messages (channel_id, user_id, content, reply_to_id, attachments)
  values (p_channel_id, p_user_id, coalesce(nullif(trim(p_content), ''), 'Attachment'), p_reply_to_id, coalesce(p_attachments, '[]'::jsonb))
  returning * into new_message;
  return new_message;
end;
$$;

alter function public.send_community_message(uuid, uuid, text, uuid, jsonb) owner to postgres;
revoke all on function public.send_community_message(uuid, uuid, text, uuid, jsonb) from public;
grant execute on function public.send_community_message(uuid, uuid, text, uuid, jsonb) to authenticated;
