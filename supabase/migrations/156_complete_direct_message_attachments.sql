create or replace function public.complete_direct_message_attachments(
  p_message_id uuid,
  p_sender_id uuid,
  p_media_url text,
  p_media_type text,
  p_attachments jsonb
)
returns public.messages
language plpgsql
security definer
set search_path = public
as $$
declare
  target public.messages;
  updated_message public.messages;
begin
  if auth.uid() is null or auth.uid() <> p_sender_id then
    raise exception 'Unauthorized';
  end if;

  if p_media_url is null or p_media_type is null then
    raise exception 'Uploaded attachment metadata is required';
  end if;

  if jsonb_typeof(coalesce(p_attachments, '[]'::jsonb)) <> 'array' then
    raise exception 'Attachment metadata must be an array';
  end if;

  if jsonb_array_length(coalesce(p_attachments, '[]'::jsonb)) = 0 then
    raise exception 'Uploaded attachment metadata is required';
  end if;

  select * into target
  from public.messages
  where id = p_message_id
  for update;

  if not found or target.sender_id <> p_sender_id then
    raise exception 'Message not found or access denied';
  end if;

  if jsonb_typeof(coalesce(target.attachments, '[]'::jsonb)) <> 'array' then
    raise exception 'Existing attachment metadata is invalid';
  end if;

  if target.media_url is not null or jsonb_array_length(coalesce(target.attachments, '[]'::jsonb)) > 0 then
    raise exception 'Message attachments have already been completed';
  end if;

  update public.messages
  set media_url = p_media_url,
      media_type = p_media_type,
      attachments = p_attachments
  where id = p_message_id
  returning * into updated_message;

  return updated_message;
end;
$$;

revoke all on function public.complete_direct_message_attachments(uuid, uuid, text, text, jsonb) from public;
grant execute on function public.complete_direct_message_attachments(uuid, uuid, text, text, jsonb) to authenticated;
