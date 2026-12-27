create or replace function public.ep_treasury_send_to_user(
  p_recipient_id uuid,
  p_amount numeric,
  p_pin text,
  p_partition text default 'operations',
  p_notes text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $$
declare
  v_wallet public.wallets%rowtype;
  v_attempts integer;
  v_lock_until timestamptz;
  v_balance numeric;
  v_new_balance numeric;
  v_disbursement uuid;
  v_sender_name text;
  v_sender_logo_url text := '/logo192.png';
  v_purpose text;
  v_amount_text text;
  v_message text;
  v_notification_id text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not exists (
    select 1 from public.admin_team
    where user_id = auth.uid() and role = 'ceo_owner' and status = 'active'
  ) then raise exception 'CEO authorization required'; end if;
  if p_recipient_id is null or p_amount is null or p_amount <= 0 then
    raise exception 'Valid recipient and amount required';
  end if;
  if p_recipient_id = auth.uid() then raise exception 'Cannot send treasury EP to yourself'; end if;
  if p_partition not in ('operations', 'growth', 'xev_rewards', 'reserve', 'unallocated') then
    raise exception 'Invalid treasury partition';
  end if;
  if nullif(trim(coalesce(p_notes, '')), '') is null then raise exception 'Audit note is required'; end if;
  if p_pin is null or p_pin !~ '^[0-9]{4,12}$' then raise exception 'Invalid security PIN'; end if;

  v_sender_name := case p_partition
    when 'growth' then 'Xeevia Growth'
    when 'xev_rewards' then 'Xeevia Rewards'
    when 'reserve' then 'Xeevia Reserve'
    else 'Xeevia Treasury'
  end;
  v_purpose := case p_partition
    when 'growth' then 'growth_initiative'
    when 'xev_rewards' then 'xev_reward_fund'
    when 'reserve' then 'reserve_withdrawal'
    when 'operations' then 'operational_expense'
    else 'other'
  end;
  v_amount_text := case
    when position('.' in p_amount::text) > 0
      then rtrim(rtrim(p_amount::text, '0'), '.')
    else p_amount::text
  end;
  v_message := v_sender_name || ' sent you ' || v_amount_text || ' EP.';

  select * into v_wallet
  from public.wallets
  where user_id = auth.uid()
  for update;
  if not found or v_wallet.withdrawal_pin_hash is null then
    raise exception 'Set a transaction PIN before sending';
  end if;
  if v_wallet.pin_locked_until is not null and v_wallet.pin_locked_until > now() then
    return jsonb_build_object(
      'success', false,
      'error', 'PIN temporarily locked',
      'locked_until', v_wallet.pin_locked_until
    );
  end if;
  if not public.wallet_pin_matches(auth.uid(), p_pin, v_wallet.withdrawal_pin_hash) then
    v_attempts := coalesce(v_wallet.pin_attempts, 0) + 1;
    v_lock_until := case when v_attempts >= 5 then now() + interval '15 minutes' else null end;
    update public.wallets
    set pin_attempts = case when v_attempts >= 5 then 0 else v_attempts end,
        pin_locked_until = v_lock_until,
        updated_at = now()
    where user_id = auth.uid();
    insert into public.security_events (user_id, event_type, severity, metadata)
    values (
      auth.uid(),
      'withdrawal_pin_failed',
      'warning',
      jsonb_build_object('operation', 'treasury_send', 'attempts', v_attempts, 'locked_until', v_lock_until)
    );
    return jsonb_build_object(
      'success', false,
      'error', case
        when v_lock_until is null then 'Incorrect security PIN'
        else 'Too many incorrect attempts. PIN temporarily locked.'
      end,
      'locked_until', v_lock_until
    );
  end if;
  update public.wallets
  set withdrawal_pin_hash = case
        when v_wallet.withdrawal_pin_hash ~ '^\$2[aby]\$[0-9]{2}\$' then v_wallet.withdrawal_pin_hash
        else extensions.crypt(p_pin, extensions.gen_salt('bf', 12))
      end,
      pin_attempts = 0,
      pin_locked_until = null,
      updated_at = now()
  where user_id = auth.uid();

  if not exists (
    select 1 from public.profiles where id = auth.uid() and require_2fa = true
  ) then raise exception 'CEO 2FA must be enabled before sending treasury funds'; end if;
  perform 1 from public.profiles where id = p_recipient_id and account_status = 'active';
  if not found then raise exception 'Recipient is not active'; end if;

  select balance into v_balance
  from public.ep_treasury
  where partition = p_partition
  for update;
  if coalesce(v_balance, 0) < p_amount then raise exception 'Insufficient treasury balance'; end if;

  insert into public.wallets(user_id, xev_tokens, engagement_points, paywave_balance)
  values (p_recipient_id, 0, 0, 0)
  on conflict (user_id) do nothing;
  update public.ep_treasury
  set balance = balance - p_amount,
      total_disbursed = total_disbursed + p_amount,
      last_updated_at = now()
  where partition = p_partition
  returning balance into v_new_balance;
  update public.wallets
  set engagement_points = coalesce(engagement_points, 0) + p_amount,
      updated_at = now()
  where user_id = p_recipient_id;

  insert into public.ep_treasury_ledger(
    tx_type, partition, direction, amount, balance_after, ref_user_id, reason, metadata
  )
  values (
    'ceo_user_send', p_partition, 'debit', p_amount, v_new_balance, p_recipient_id,
    v_sender_name || ' EP grant',
    jsonb_build_object(
      'admin_id', auth.uid(),
      'notes', coalesce(p_notes, ''),
      'sender_name', v_sender_name,
      'sender_logo_url', v_sender_logo_url,
      'purpose', v_purpose
    )
  );
  insert into public.ep_treasury_disbursements(admin_id, recipient_id, partition, amount, purpose, notes)
  values (auth.uid(), p_recipient_id, p_partition, p_amount, v_purpose, coalesce(p_notes, ''))
  returning id into v_disbursement;
  v_notification_id := 'treasury-grant-' || v_disbursement::text;

  insert into public.ep_transactions(user_id, amount, balance_after, type, reason, metadata)
  select
    p_recipient_id,
    p_amount,
    engagement_points,
    'admin_grant',
    v_sender_name || ' EP grant',
    jsonb_build_object(
      'disbursement_id', v_disbursement,
      'partition', p_partition,
      'purpose', v_purpose,
      'sender_name', v_sender_name,
      'sender_logo_url', v_sender_logo_url
    )
  from public.wallets
  where user_id = p_recipient_id;

  insert into public.notifications(
    recipient_user_id, actor_user_id, type, entity_id, message, is_read, metadata
  )
  values (
    p_recipient_id,
    null,
    'payment_confirmed',
    null,
    v_message,
    false,
    jsonb_build_object(
      'notification_id', v_notification_id,
      'sender_name', v_sender_name,
      'sender_logo_url', v_sender_logo_url,
      'source_partition', p_partition,
      'purpose', v_purpose,
      'amount_ep', p_amount,
      'url', '/account',
      'kind', 'treasury_ep_grant'
    )
  );

  insert into public.security_events(user_id, event_type, severity, metadata)
  values (
    auth.uid(),
    'ceo_treasury_send',
    'critical',
    jsonb_build_object(
      'recipient_id', p_recipient_id,
      'amount', p_amount,
      'partition', p_partition,
      'purpose', v_purpose,
      'sender_name', v_sender_name,
      'disbursement_id', v_disbursement
    )
  );
  return jsonb_build_object(
    'success', true,
    'disbursement_id', v_disbursement,
    'notification_id', v_notification_id,
    'recipient_id', p_recipient_id,
    'amount', p_amount,
    'balance_after', v_new_balance,
    'sender_name', v_sender_name,
    'sender_logo_url', v_sender_logo_url,
    'purpose', v_purpose,
    'message', v_message
  );
end;
$$;

alter function public.ep_treasury_send_to_user(uuid, numeric, text, text, text) owner to postgres;
revoke all on function public.ep_treasury_send_to_user(uuid, numeric, text, text, text) from public, anon;
grant execute on function public.ep_treasury_send_to_user(uuid, numeric, text, text, text) to authenticated;

notify pgrst, 'reload schema';
