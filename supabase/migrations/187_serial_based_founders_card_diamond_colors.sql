create or replace function public.founders_card_diamond_color(p_serial integer)
returns text
language sql
immutable
strict
set search_path = public
as $$
  select case
    when p_serial > 0 then
      (array['Ruby', 'Amethyst', 'Sapphire', 'Emerald'])
        [1 + ((p_serial - 1) % 4)]
    else null
  end;
$$;

alter function public.founders_card_diamond_color(integer) owner to postgres;
revoke all on function public.founders_card_diamond_color(integer) from public, anon, authenticated;

update public.founders_cards
set diamond_color = public.founders_card_diamond_color(serial)
where tier = 'Diamond'
  and status = 'owned';

create or replace function public.settle_founders_card_order(
  p_order_id uuid,
  p_provider text,
  p_provider_reference text,
  p_amount_minor bigint,
  p_currency text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  order_row public.founders_card_orders;
  payment_row public.founders_card_payments;
  issued_ids uuid[];
  updated_count integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Only verified payment services may settle founders-card orders';
  end if;
  select * into order_row
  from public.founders_card_orders
  where id = p_order_id
  for update;
  if not found then
    raise exception 'Founders-card order not found';
  end if;
  if order_row.status = 'paid' then
    return;
  end if;
  if order_row.status <> 'pending' or order_row.provider <> p_provider
    or order_row.expires_at <= now() then
    raise exception 'Founders-card order is not awaiting this payment provider';
  end if;

  select * into payment_row
  from public.founders_card_payments
  where order_id = order_row.id
    and provider = p_provider
    and provider_reference = p_provider_reference
  for update;
  if not found
    or payment_row.status not in ('initializing', 'pending', 'completed')
    or payment_row.amount_minor <> p_amount_minor
    or payment_row.currency <> p_currency then
    raise exception 'Payment reference, amount, or currency does not match the reserved order';
  end if;
  if (p_provider = 'paystack' and p_currency <> 'NGN')
    or (p_provider = 'web3' and p_currency <> 'USD')
    or (p_provider = 'web3' and p_amount_minor <> round(order_row.total_price * 100)::bigint) then
    raise exception 'Payment denomination does not match the founders-card order';
  end if;

  select array_agg(id) into issued_ids
  from public.founders_cards
  where reserved_order_id = order_row.id and status = 'reserved';
  if coalesce(cardinality(issued_ids), 0) <> order_row.quantity then
    raise exception 'The reserved card allocation is incomplete; order was not settled';
  end if;

  update public.founders_cards
  set status = 'owned',
      owner_id = order_row.user_id,
      reserved_order_id = null,
      issued_at = now(),
      diamond_color = case
        when tier = 'Diamond' then public.founders_card_diamond_color(serial)
        else null
      end
  where reserved_order_id = order_row.id and status = 'reserved';
  get diagnostics updated_count = row_count;
  if updated_count <> order_row.quantity then
    raise exception 'The reserved card allocation is incomplete; order was not settled';
  end if;

  update public.founders_card_orders
  set status = 'paid',
      provider_reference = p_provider_reference,
      paid_at = now(),
      updated_at = now()
  where id = order_row.id;
  update public.founders_card_payments
  set status = 'completed', completed_at = now()
  where id = payment_row.id;

  insert into public.founders_card_events (card_id, event_type, to_user_id, order_id, actor_id)
  select unnest(issued_ids), 'issued', order_row.user_id, order_row.id, order_row.user_id;
end;
$$;

alter function public.settle_founders_card_order(uuid, text, text, bigint, text) owner to postgres;
revoke all on function public.settle_founders_card_order(uuid, text, text, bigint, text) from public, anon, authenticated;
grant execute on function public.settle_founders_card_order(uuid, text, text, bigint, text) to service_role;
