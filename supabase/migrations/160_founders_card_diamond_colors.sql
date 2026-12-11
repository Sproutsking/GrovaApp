create extension if not exists pgcrypto with schema extensions;

alter table public.founders_cards
  add column if not exists diamond_color text;

update public.founders_cards
set diamond_color = (array['Sapphire', 'Emerald', 'Ruby', 'Amethyst'])
  [1 + (get_byte(extensions.gen_random_bytes(1), 0) % 4)]
where tier = 'Diamond'
  and status = 'owned'
  and diamond_color is null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'founders_cards_diamond_color_check'
      and conrelid = 'public.founders_cards'::regclass
  ) then
    alter table public.founders_cards
      add constraint founders_cards_diamond_color_check
      check (
        (tier = 'Diamond' and (
          (status = 'owned' and diamond_color in ('Sapphire', 'Emerald', 'Ruby', 'Amethyst'))
          or (status <> 'owned' and diamond_color is null)
        ))
        or (tier <> 'Diamond' and diamond_color is null)
      );
  end if;
end;
$$;

create or replace function public.get_founders_card_catalog()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  perform public.expire_founders_card_orders();
  select jsonb_build_object(
    'tiers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'tier', t.tier,
        'supply', t.supply,
        'list_price', t.list_price,
        'price_currency', t.price_currency,
        'max_per_user', t.max_per_user,
        'sale_enabled', t.sale_enabled,
        'transfers_enabled', t.transfers_enabled,
        'available', (select count(*) from public.founders_cards c where c.tier = t.tier and c.status = 'available'),
        'reserved', (select count(*) from public.founders_cards c where c.tier = t.tier and c.status = 'reserved'),
        'owned', (select count(*) from public.founders_cards c where c.tier = t.tier and c.status = 'owned')
      ) order by case t.tier when 'Silver' then 1 when 'Gold' then 2 when 'Diamond' then 3 else 4 end)
      from public.founders_card_tiers t
    ), '[]'::jsonb),
    'cards', coalesce((
      select jsonb_agg(jsonb_build_object(
        'tier', c.tier,
        'serial', c.serial,
        'supply', c.supply,
        'serial_display', c.serial_display,
        'status', c.status,
        'diamond_color', case when c.status = 'owned' then c.diamond_color else null end
      ) order by case c.tier when 'Silver' then 1 when 'Gold' then 2 when 'Diamond' then 3 else 4 end, c.serial)
      from public.founders_cards c
    ), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;

alter function public.get_founders_card_catalog() owner to postgres;
revoke all on function public.get_founders_card_catalog() from public, anon;
grant execute on function public.get_founders_card_catalog() to authenticated;

create or replace function public.get_my_founders_cards()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id,
    'tier', c.tier,
    'serial', c.serial,
    'supply', c.supply,
    'serial_display', c.serial_display,
    'card_code', c.card_code,
    'issued_at', c.issued_at,
    'transfers_enabled', t.transfers_enabled,
    'diamond_color', c.diamond_color
  ) order by case c.tier when 'Silver' then 1 when 'Gold' then 2 when 'Diamond' then 3 else 4 end, c.serial), '[]'::jsonb)
  from public.founders_cards c
  join public.founders_card_tiers t on t.tier = c.tier
  where c.owner_id = auth.uid() and c.status = 'owned';
$$;

alter function public.get_my_founders_cards() owner to postgres;
revoke all on function public.get_my_founders_cards() from public, anon;
grant execute on function public.get_my_founders_cards() to authenticated;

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
        when tier = 'Diamond' then
          (array['Sapphire', 'Emerald', 'Ruby', 'Amethyst'])
          [1 + (get_byte(extensions.gen_random_bytes(1), 0) % 4)]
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
