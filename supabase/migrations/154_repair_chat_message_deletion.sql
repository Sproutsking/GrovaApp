create or replace function public.community_user_can_manage_channel_messages(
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
  v_owner_id uuid;
  v_channel_community_id uuid;
  v_category_id uuid;
  v_category_name text;
  v_role_id uuid;
  v_role_permissions jsonb;
  v_override_state text;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    return false;
  end if;

  select ch.community_id, ch.category_id, ch.category
    into v_channel_community_id, v_category_id, v_category_name
    from public.community_channels ch
   where ch.id = p_channel_id;
  if v_channel_community_id is distinct from p_community_id then
    return false;
  end if;
  if v_category_id is null and v_category_name is not null then
    select cc.id
      into v_category_id
      from public.community_channel_categories cc
     where cc.community_id = p_community_id
       and cc.name = v_category_name
     limit 1;
  end if;

  select c.owner_id
    into v_owner_id
    from public.communities c
   where c.id = p_community_id
     and c.deleted_at is null;
  if v_owner_id = p_user_id then
    return true;
  end if;

  if not exists (
    select 1
      from public.community_members m
     where m.community_id = p_community_id
       and m.user_id = p_user_id
  ) then
    return false;
  end if;

  v_role_id := public.get_effective_community_role_id(p_community_id, p_user_id);
  if v_role_id is null then
    return false;
  end if;

  select r.permissions
    into v_role_permissions
    from public.community_roles r
   where r.id = v_role_id
     and r.community_id = p_community_id;
  if coalesce((v_role_permissions ->> 'administrator')::boolean, false) then
    return true;
  end if;

  select cpo.state
    into v_override_state
    from public.channel_permission_overrides cpo
   where cpo.community_id = p_community_id
     and cpo.channel_id = p_channel_id
     and cpo.role_id = v_role_id
     and cpo.permission = 'manageMessages';
  if v_override_state is null and v_category_id is not null then
    select cpo.state
      into v_override_state
      from public.category_permission_overrides cpo
     where cpo.community_id = p_community_id
       and cpo.category_id = v_category_id
       and cpo.role_id = v_role_id
       and cpo.permission = 'manageMessages'
       and cpo.apply_to_channels = true;
  end if;

  if v_override_state is not null then
    return v_override_state = 'allow';
  end if;
  return coalesce((v_role_permissions ->> 'manageMessages')::boolean, false);
end;
$$;

create or replace function public.delete_community_message(p_message_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_community_id uuid;
  v_channel_id uuid;
  v_author_id uuid;
  v_changed integer;
begin
  if auth.uid() is null then
    raise exception 'Unauthorized';
  end if;

  select ch.community_id, cm.channel_id, cm.user_id
    into v_community_id, v_channel_id, v_author_id
    from public.community_messages cm
    join public.community_channels ch on ch.id = cm.channel_id
   where cm.id = p_message_id
     and cm.deleted_at is null
   for update of cm;

  if v_community_id is null then
    return false;
  end if;
  if v_author_id <> auth.uid()
    and not public.community_user_can_manage_channel_messages(v_community_id, auth.uid(), v_channel_id) then
    raise exception 'You do not have permission to delete this message';
  end if;

  update public.community_messages
     set deleted_at = now(), updated_at = now()
   where id = p_message_id
     and deleted_at is null;
  get diagnostics v_changed = row_count;
  return v_changed = 1;
end;
$$;

create or replace function public.submit_chat_message_deletion(
  p_message_kind text,
  p_conversation_id text,
  p_message_ids uuid[],
  p_action text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_channel_id uuid;
  v_community_id uuid;
  v_can_manage_messages boolean := false;
  v_message_id uuid;
  v_author_id uuid;
  v_batch_id uuid := gen_random_uuid();
  v_deleted_ids uuid[] := '{}';
  v_stale_ids uuid[] := '{}';
  v_requested_count integer := 0;
  v_hidden_count integer := 0;
begin
  if v_user_id is null then
    raise exception 'Unauthorized';
  end if;
  if p_message_kind not in ('direct', 'group', 'community')
    or p_action not in ('for_me', 'everyone', 'request')
    or p_conversation_id is null
    or p_message_ids is null
    or cardinality(p_message_ids) = 0
    or cardinality(p_message_ids) > 100 then
    raise exception 'Invalid message deletion request';
  end if;

  if p_message_kind = 'direct' then
    if not exists (
      select 1 from public.conversations c
      where c.id = p_conversation_id::uuid
        and v_user_id in (c.user1_id, c.user2_id)
    ) then
      raise exception 'Conversation not found or access denied';
    end if;
  elsif p_message_kind = 'group' then
    if not exists (
      select 1 from public.group_chats g
      where g.id = p_conversation_id
        and v_user_id::text = any(g.member_ids)
    ) then
      raise exception 'Group not found or access denied';
    end if;
  else
    begin
      v_channel_id := p_conversation_id::uuid;
    exception when invalid_text_representation then
      raise exception 'Invalid channel';
    end;

    select ch.community_id
      into v_community_id
      from public.community_channels ch
     where ch.id = v_channel_id
       and public.community_user_can_access_channel(ch.community_id, v_user_id, ch.id, 'view');
    if v_community_id is null then
      raise exception 'Channel not found or access denied';
    end if;
    v_can_manage_messages := public.community_user_can_manage_channel_messages(
      v_community_id, v_user_id, v_channel_id
    );
  end if;

  for v_message_id in
    select distinct selected.message_id
      from unnest(p_message_ids) as selected(message_id)
  loop
    v_author_id := null;
    if p_message_kind = 'direct' then
      select m.sender_id into v_author_id
        from public.messages m
       where m.id = v_message_id
         and m.conversation_id = p_conversation_id::uuid
       for update;
    elsif p_message_kind = 'group' then
      select m.user_id into v_author_id
        from public.group_messages m
       where m.id = v_message_id
         and m.group_id = p_conversation_id
         and m.deleted_at is null
       for update;
    else
      select m.user_id into v_author_id
        from public.community_messages m
       where m.id = v_message_id
         and m.channel_id = v_channel_id
         and m.deleted_at is null
       for update;
    end if;

    if v_author_id is null then
      v_stale_ids := array_append(v_stale_ids, v_message_id);
      continue;
    end if;

    if p_action = 'for_me' then
      insert into public.chat_message_hides (message_kind, conversation_id, message_id, user_id)
      values (p_message_kind, p_conversation_id, v_message_id, v_user_id)
      on conflict do nothing;
      v_hidden_count := v_hidden_count + 1;
    elsif p_action = 'everyone'
      and (
        v_author_id = v_user_id
        or (p_message_kind = 'community' and v_can_manage_messages)
      ) then
      if p_message_kind = 'direct' then
        delete from public.message_reactions where message_id = v_message_id;
        delete from public.messages where id = v_message_id;
      elsif p_message_kind = 'group' then
        delete from public.group_messages where id = v_message_id and user_id = v_user_id;
      else
        update public.community_messages
           set deleted_at = now(), updated_at = now()
         where id = v_message_id and deleted_at is null;
      end if;
      v_deleted_ids := array_append(v_deleted_ids, v_message_id);
    elsif p_action = 'request' and v_author_id = v_user_id then
      if p_message_kind = 'direct' then
        delete from public.message_reactions where message_id = v_message_id;
        delete from public.messages where id = v_message_id;
      elsif p_message_kind = 'group' then
        delete from public.group_messages where id = v_message_id and user_id = v_user_id;
      else
        update public.community_messages
           set deleted_at = now(), updated_at = now()
         where id = v_message_id and user_id = v_user_id and deleted_at is null;
      end if;
      v_deleted_ids := array_append(v_deleted_ids, v_message_id);
    elsif p_action = 'request' then
      insert into public.message_delete_requests (
        batch_id, message_kind, conversation_id, message_id, requester_id, author_id
      ) values (
        v_batch_id, p_message_kind, p_conversation_id, v_message_id, v_user_id, v_author_id
      );
      v_requested_count := v_requested_count + 1;
    else
      raise exception 'You can only delete your own messages for everyone';
    end if;
  end loop;

  return jsonb_build_object(
    'batch_id', v_batch_id,
    'deleted_ids', to_jsonb(v_deleted_ids),
    'stale_ids', to_jsonb(v_stale_ids),
    'requested_count', v_requested_count,
    'hidden_count', v_hidden_count
  );
end;
$$;

create or replace function public.respond_to_message_delete_request(
  p_batch_id uuid,
  p_accept boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.message_delete_requests%rowtype;
  v_channel_id uuid;
  v_message_id uuid;
  v_existing_id uuid;
  v_deleted_ids uuid[] := '{}';
  v_stale_ids uuid[] := '{}';
  v_processed_count integer := 0;
begin
  if auth.uid() is null or p_batch_id is null or p_accept is null then
    raise exception 'Invalid message deletion response';
  end if;

  for v_request in
    select *
      from public.message_delete_requests r
     where r.batch_id = p_batch_id
       and r.author_id = auth.uid()
       and r.status = 'pending'
     for update
  loop
    v_processed_count := v_processed_count + 1;
    v_message_id := null;

    if p_accept then
      if v_request.message_kind = 'direct' then
        select m.id into v_existing_id
          from public.messages m
         where m.id = v_request.message_id
           and m.conversation_id = v_request.conversation_id::uuid
           and m.sender_id = auth.uid()
         for update;
        if v_existing_id is not null then
          delete from public.message_reactions where message_id = v_request.message_id;
          delete from public.messages
           where id = v_request.message_id
             and conversation_id = v_request.conversation_id::uuid
             and sender_id = auth.uid()
          returning id into v_message_id;
        end if;
      elsif v_request.message_kind = 'group' then
        delete from public.group_messages
         where id = v_request.message_id
           and group_id = v_request.conversation_id
           and user_id = auth.uid()
        returning id into v_message_id;
      elsif v_request.message_kind = 'community' then
        v_channel_id := v_request.conversation_id::uuid;
        update public.community_messages
           set deleted_at = now(), updated_at = now()
         where id = v_request.message_id
           and channel_id = v_channel_id
           and user_id = auth.uid()
           and deleted_at is null
        returning id into v_message_id;
      end if;

      if v_message_id is null then
        v_stale_ids := array_append(v_stale_ids, v_request.message_id);
      else
        v_deleted_ids := array_append(v_deleted_ids, v_request.message_id);
      end if;
    end if;

    update public.message_delete_requests
       set status = case when p_accept then 'approved' else 'declined' end,
           responded_at = now()
     where id = v_request.id;
  end loop;

  if v_processed_count = 0 then
    raise exception 'No pending deletion request was found';
  end if;

  return jsonb_build_object(
    'deleted_ids', to_jsonb(v_deleted_ids),
    'stale_ids', to_jsonb(v_stale_ids),
    'accepted', p_accept
  );
end;
$$;

revoke all on function public.submit_chat_message_deletion(text, text, uuid[], text) from public;
revoke all on function public.respond_to_message_delete_request(uuid, boolean) from public;
revoke all on function public.community_user_can_manage_channel_messages(uuid, uuid, uuid) from public;
revoke all on function public.delete_community_message(uuid) from public;
grant execute on function public.submit_chat_message_deletion(text, text, uuid[], text) to authenticated;
grant execute on function public.respond_to_message_delete_request(uuid, boolean) to authenticated;
grant execute on function public.delete_community_message(uuid) to authenticated;
