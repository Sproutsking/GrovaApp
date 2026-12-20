create or replace function public.mark_direct_message_delivered(p_message_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.messages as message
  set delivered = true
  from public.conversations as conversation
  where message.id = p_message_id
    and message.conversation_id = conversation.id
    and auth.uid() is not null
    and auth.uid() in (conversation.user1_id, conversation.user2_id)
    and message.sender_id <> auth.uid()
    and message.delivered is distinct from true;
end;
$$;

revoke all on function public.mark_direct_message_delivered(uuid) from public;
grant execute on function public.mark_direct_message_delivered(uuid) to authenticated;
