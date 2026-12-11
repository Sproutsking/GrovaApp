create or replace function public.call_signaling_allowed(
  p_topic text,
  p_publish boolean,
  p_payload jsonb
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when p_topic like 'user_calls:%' then
      case
        when not p_publish and coalesce(
          p_payload ->> 'callId',
          p_payload ->> 'call_id',
          p_payload #>> '{payload,callId}',
          p_payload #>> '{payload,call_id}'
        ) is null then
          p_topic = 'user_calls:' || auth.uid()::text
          or exists (
            select 1
            from public.active_calls c
            where c.status in ('ringing', 'answered', 'connected')
              and (
                c.caller_id = auth.uid()
                or auth.uid()::text = any(c.callee_ids)
              )
              and (
                c.caller_id::text = substring(p_topic from 12)
                or substring(p_topic from 12) = any(c.callee_ids)
              )
          )
        else
          exists (
            select 1
            from public.active_calls c
            where c.id = coalesce(
                p_payload ->> 'callId',
                p_payload ->> 'call_id',
                p_payload #>> '{payload,callId}',
                p_payload #>> '{payload,call_id}'
              )
              and c.status in ('ringing', 'answered', 'connected')
              and (
                c.caller_id = auth.uid()
                or auth.uid()::text = any(c.callee_ids)
              )
              and (
                c.caller_id::text = substring(p_topic from 12)
                or substring(p_topic from 12) = any(c.callee_ids)
              )
              and (
                not p_publish
                or substring(p_topic from 12) <> auth.uid()::text
              )
          )
      end
    when p_topic like 'call:%' then
      exists (
        select 1
        from public.active_calls c
        where c.id = substring(p_topic from 6)
          and c.status in ('ringing', 'answered', 'connected')
          and (
            c.caller_id = auth.uid()
            or auth.uid()::text = any(c.callee_ids)
          )
      )
    else false
  end
$$;

revoke all on function public.call_signaling_allowed(text, boolean, jsonb) from public, anon;
grant execute on function public.call_signaling_allowed(text, boolean, jsonb) to authenticated;

drop policy if exists call_signaling_receive on realtime.messages;
create policy call_signaling_receive
  on realtime.messages
  for select
  to authenticated
  using (
    extension = 'broadcast'
    and (
      realtime.topic() like 'call:%'
      or realtime.topic() like 'user_calls:%'
    )
    and public.call_signaling_allowed(realtime.topic(), false, realtime.messages.payload)
  );

drop policy if exists call_signaling_publish on realtime.messages;
create policy call_signaling_publish
  on realtime.messages
  for insert
  to authenticated
  with check (
    extension = 'broadcast'
    and (
      realtime.topic() like 'call:%'
      or realtime.topic() like 'user_calls:%'
    )
    and public.call_signaling_allowed(realtime.topic(), true, realtime.messages.payload)
  );

drop policy if exists call_signaling_receive_guard on realtime.messages;
create policy call_signaling_receive_guard
  on realtime.messages
  as restrictive
  for select
  to authenticated
  using (
    extension <> 'broadcast'
    or (
      realtime.topic() not like 'call:%'
      and realtime.topic() not like 'user_calls:%'
    )
    or public.call_signaling_allowed(realtime.topic(), false, realtime.messages.payload)
  );

drop policy if exists call_signaling_publish_guard on realtime.messages;
create policy call_signaling_publish_guard
  on realtime.messages
  as restrictive
  for insert
  to authenticated
  with check (
    extension <> 'broadcast'
    or (
      realtime.topic() not like 'call:%'
      and realtime.topic() not like 'user_calls:%'
    )
    or public.call_signaling_allowed(realtime.topic(), true, realtime.messages.payload)
  );
