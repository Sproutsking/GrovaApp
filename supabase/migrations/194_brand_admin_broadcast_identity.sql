update public.notifications
set actor_user_id = null,
    metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
      'sender_name', 'Xeevia',
      'sender_logo_url', '/logo192.png'
    )
where type = 'admin_broadcast';

create or replace function public.admin_insert_broadcast_notifications(
  p_notifications jsonb
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_inserted integer;
begin
  if v_admin_id is null then
    raise exception 'Authentication required';
  end if;

  if not exists (
    select 1
    from public.admin_team admin
    where admin.user_id = v_admin_id
      and admin.status = 'active'
      and (
        admin.role = 'ceo_owner'
        or coalesce(admin.permissions, '{}'::text[]) @> array['all']::text[]
        or coalesce(admin.permissions, '{}'::text[]) @> array['send_notifications']::text[]
      )
  ) then
    raise exception 'Notification permission required';
  end if;

  if jsonb_typeof(p_notifications) is distinct from 'array' then
    raise exception 'Notifications must be supplied as an array';
  end if;

  if jsonb_array_length(p_notifications) < 1
     or jsonb_array_length(p_notifications) > 100 then
    raise exception 'A batch must contain between 1 and 100 notifications';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_notifications) as item(
      recipient_user_id uuid,
      message text,
      metadata jsonb
    )
    left join public.profiles recipient
      on recipient.id = item.recipient_user_id
    where item.recipient_user_id is null
       or nullif(btrim(item.message), '') is null
       or jsonb_typeof(item.metadata) is distinct from 'object'
       or recipient.id is null
       or recipient.account_status is distinct from 'active'
       or recipient.deleted_at is not null
  ) then
    raise exception 'Invalid notification or inactive recipient';
  end if;

  insert into public.notifications(
    recipient_user_id,
    actor_user_id,
    type,
    message,
    is_read,
    metadata,
    created_at
  )
  select
    item.recipient_user_id,
    null,
    'admin_broadcast',
    item.message,
    false,
    item.metadata || jsonb_build_object(
      'sender_name', 'Xeevia',
      'sender_logo_url', '/logo192.png'
    ),
    now()
  from jsonb_to_recordset(p_notifications) as item(
    recipient_user_id uuid,
    message text,
    metadata jsonb
  );

  get diagnostics v_inserted = row_count;
  return v_inserted;
end;
$$;

alter function public.admin_insert_broadcast_notifications(jsonb) owner to postgres;
revoke all on function public.admin_insert_broadcast_notifications(jsonb) from public, anon;
grant execute on function public.admin_insert_broadcast_notifications(jsonb) to authenticated;

notify pgrst, 'reload schema';
