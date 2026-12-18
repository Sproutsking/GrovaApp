create table if not exists public.marketplace_stores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text not null default '' check (length(description) <= 2000),
  category text not null default 'General',
  logo_url text,
  banner_url text,
  shipping_fee_minor bigint not null default 0 check (shipping_fee_minor >= 0),
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.marketplace_products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.marketplace_stores(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 120),
  description text not null default '' check (length(description) <= 4000),
  category text not null default 'General',
  image_urls text[] not null default '{}',
  price_minor bigint not null check (price_minor > 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  reserved_quantity integer not null default 0 check (reserved_quantity >= 0),
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (reserved_quantity <= stock_quantity)
);

create index if not exists marketplace_products_store_status_idx
  on public.marketplace_products (store_id, status, created_at desc);
create index if not exists marketplace_products_active_created_idx
  on public.marketplace_products (created_at desc) where status = 'active';

create table if not exists public.marketplace_orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles(id),
  idempotency_key uuid not null,
  status text not null default 'pending_payment'
    check (status in ('pending_payment', 'paid', 'expired', 'cancelled', 'payment_review')),
  currency text not null default 'NGN' check (currency = 'NGN'),
  subtotal_minor bigint not null check (subtotal_minor > 0),
  shipping_minor bigint not null default 0 check (shipping_minor >= 0),
  total_minor bigint not null check (total_minor = subtotal_minor + shipping_minor),
  shipping_address jsonb not null,
  provider_reference text unique,
  checkout_url text,
  expires_at timestamptz not null default (now() + interval '30 minutes'),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (buyer_id, idempotency_key)
);

create index if not exists marketplace_orders_buyer_created_idx
  on public.marketplace_orders (buyer_id, created_at desc);
create index if not exists marketplace_orders_expiry_idx
  on public.marketplace_orders (expires_at) where status = 'pending_payment';

create table if not exists public.marketplace_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.marketplace_orders(id) on delete cascade,
  buyer_id uuid not null references public.profiles(id),
  product_id uuid not null references public.marketplace_products(id),
  store_id uuid not null references public.marketplace_stores(id),
  seller_id uuid not null references public.profiles(id),
  product_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price_minor bigint not null check (unit_price_minor > 0),
  line_total_minor bigint not null check (line_total_minor = quantity * unit_price_minor),
  shipping_minor bigint not null default 0 check (shipping_minor >= 0),
  fulfillment_status text not null default 'unfulfilled'
    check (fulfillment_status in ('unfulfilled', 'processing', 'shipped', 'completed')),
  created_at timestamptz not null default now(),
  unique (order_id, product_id)
);

create index if not exists marketplace_order_items_seller_idx
  on public.marketplace_order_items (seller_id, order_id);
create index if not exists marketplace_order_items_order_idx
  on public.marketplace_order_items (order_id);

create table if not exists public.marketplace_wishlist (
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.marketplace_products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table if not exists public.marketplace_seller_ledger (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.marketplace_orders(id),
  seller_id uuid not null references public.profiles(id),
  amount_minor bigint not null check (amount_minor > 0),
  status text not null default 'payable' check (status in ('payable', 'paid', 'held')),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (order_id, seller_id)
);

alter table public.marketplace_stores enable row level security;
alter table public.marketplace_products enable row level security;
alter table public.marketplace_orders enable row level security;
alter table public.marketplace_order_items enable row level security;
alter table public.marketplace_wishlist enable row level security;
alter table public.marketplace_seller_ledger enable row level security;

grant select on public.marketplace_stores, public.marketplace_products to anon, authenticated;
grant insert, update, delete on public.marketplace_stores to authenticated;
grant insert (store_id, name, description, category, image_urls, price_minor, stock_quantity, status),
  update (name, description, category, image_urls, price_minor, stock_quantity, status, updated_at),
  delete on public.marketplace_products to authenticated;
grant select on public.marketplace_orders, public.marketplace_order_items to authenticated;
grant select, insert, update, delete on public.marketplace_wishlist to authenticated;
grant select on public.marketplace_seller_ledger to authenticated;
grant all on public.marketplace_stores, public.marketplace_products, public.marketplace_orders,
  public.marketplace_order_items, public.marketplace_wishlist, public.marketplace_seller_ledger to service_role;

create policy "Public can browse active marketplace stores"
  on public.marketplace_stores for select to anon, authenticated
  using (status = 'active' or owner_id = auth.uid());
create policy "Owners manage their marketplace store"
  on public.marketplace_stores for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "Public can browse active marketplace products"
  on public.marketplace_products for select to anon, authenticated
  using (
    status = 'active'
    and exists (
      select 1 from public.marketplace_stores s
      where s.id = store_id and s.status = 'active'
    )
    or exists (
      select 1 from public.marketplace_stores s
      where s.id = store_id and s.owner_id = auth.uid()
    )
  );
create policy "Store owners manage their marketplace products"
  on public.marketplace_products for all to authenticated
  using (
    exists (
      select 1 from public.marketplace_stores s
      where s.id = store_id and s.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.marketplace_stores s
      where s.id = store_id and s.owner_id = auth.uid()
    )
  );

create policy "Buyers and sellers can read marketplace orders"
  on public.marketplace_orders for select to authenticated
  using (
    buyer_id = auth.uid()
    or exists (
      select 1 from public.marketplace_order_items i
      where i.order_id = id and i.seller_id = auth.uid()
    )
  );
create policy "Buyers and sellers can read marketplace order items"
  on public.marketplace_order_items for select to authenticated
  using (buyer_id = auth.uid() or seller_id = auth.uid());
create policy "Users manage their marketplace wishlist"
  on public.marketplace_wishlist for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Sellers can read their marketplace ledger"
  on public.marketplace_seller_ledger for select to authenticated
  using (seller_id = auth.uid());

create or replace function public.release_expired_marketplace_orders()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  expired_order record;
  released_count integer := 0;
begin
  for expired_order in
    select id
    from public.marketplace_orders
    where status = 'pending_payment' and expires_at <= now()
    for update skip locked
  loop
    update public.marketplace_products p
    set reserved_quantity = greatest(0, p.reserved_quantity - i.quantity),
        updated_at = now()
    from public.marketplace_order_items i
    where i.order_id = expired_order.id and p.id = i.product_id;

    update public.marketplace_orders
    set status = 'expired', updated_at = now()
    where id = expired_order.id;
    released_count := released_count + 1;
  end loop;
  return released_count;
end;
$$;

create or replace function public.create_marketplace_order(
  p_user_id uuid,
  p_idempotency_key uuid,
  p_items jsonb,
  p_shipping_address jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_order public.marketplace_orders%rowtype;
  item record;
  product_row record;
  order_id uuid;
  item_snapshots jsonb := '[]'::jsonb;
  store_ids uuid[] := '{}';
  subtotal bigint := 0;
  shipping bigint := 0;
  total bigint;
begin
  if p_user_id is null or p_idempotency_key is null then
    raise exception 'Missing buyer or idempotency key';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1
      or jsonb_array_length(p_items) > 30 then
    raise exception 'Cart must contain between 1 and 30 products';
  end if;
  if jsonb_typeof(p_shipping_address) <> 'object' then
    raise exception 'Shipping details are required';
  end if;

  perform public.release_expired_marketplace_orders();

  select * into existing_order
  from public.marketplace_orders
  where buyer_id = p_user_id and idempotency_key = p_idempotency_key
  for update;
  if found then
    if existing_order.status = 'pending_payment'
        and existing_order.checkout_url is not null
        and existing_order.checkout_url <> '' then
      return jsonb_build_object(
        'id', existing_order.id, 'status', existing_order.status,
        'total_minor', existing_order.total_minor, 'currency', existing_order.currency,
        'provider_reference', existing_order.provider_reference, 'checkout_url', existing_order.checkout_url
      );
    end if;
    if existing_order.status = 'pending_payment' then
      raise exception 'Checkout is being initialized. Please retry shortly';
    else
      raise exception 'This checkout attempt is no longer available';
    end if;
  end if;

  for item in
    select product_id, sum(quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as request(product_id uuid, quantity integer)
    group by product_id
    order by product_id
  loop
    if item.product_id is null or item.quantity is null or item.quantity < 1 or item.quantity > 99 then
      raise exception 'Invalid product quantity';
    end if;

    select p.id, p.store_id, p.name, p.price_minor, p.stock_quantity, p.reserved_quantity,
           s.owner_id as seller_id, s.shipping_fee_minor
    into product_row
    from public.marketplace_products p
    join public.marketplace_stores s on s.id = p.store_id
    where p.id = item.product_id and p.status = 'active' and s.status = 'active'
    for update of p, s;

    if not found then
      raise exception 'A product in your cart is no longer available';
    end if;
    if product_row.stock_quantity - product_row.reserved_quantity < item.quantity then
      raise exception 'A product in your cart does not have enough stock';
    end if;

    subtotal := subtotal + product_row.price_minor * item.quantity;
    item_snapshots := item_snapshots || jsonb_build_array(jsonb_build_object(
      'product_id', product_row.id,
      'store_id', product_row.store_id,
      'seller_id', product_row.seller_id,
      'product_name', product_row.name,
      'quantity', item.quantity,
      'unit_price_minor', product_row.price_minor,
      'line_total_minor', product_row.price_minor * item.quantity
    ));
    if not product_row.store_id = any(store_ids) then
      store_ids := array_append(store_ids, product_row.store_id);
    end if;
  end loop;

  select coalesce(sum(shipping_fee_minor), 0) into shipping
  from public.marketplace_stores where id = any(store_ids);
  total := subtotal + shipping;

  if order_id is null then
    insert into public.marketplace_orders (
      buyer_id, idempotency_key, subtotal_minor, shipping_minor, total_minor, shipping_address
    ) values (
      p_user_id, p_idempotency_key, subtotal, shipping, total, p_shipping_address
    ) returning id into order_id;

    insert into public.marketplace_order_items (
      order_id, buyer_id, product_id, store_id, seller_id, product_name, quantity,
      unit_price_minor, line_total_minor, shipping_minor
    )
    with item_data as (
      select snapshot, position,
        row_number() over (
          partition by (snapshot->>'store_id')::uuid order by position
        ) as store_position
      from jsonb_array_elements(item_snapshots) with ordinality as items(snapshot, position)
    )
    select order_id,
      p_user_id,
      (item_data.snapshot->>'product_id')::uuid,
      (item_data.snapshot->>'store_id')::uuid,
      (item_data.snapshot->>'seller_id')::uuid,
      item_data.snapshot->>'product_name',
      (item_data.snapshot->>'quantity')::integer,
      (item_data.snapshot->>'unit_price_minor')::bigint,
      (item_data.snapshot->>'line_total_minor')::bigint,
      case when item_data.store_position = 1 then s.shipping_fee_minor else 0 end
    from item_data
    join public.marketplace_stores s on s.id = (item_data.snapshot->>'store_id')::uuid;
  end if;

  update public.marketplace_products p
  set reserved_quantity = p.reserved_quantity + requested.quantity,
      updated_at = now()
  from (
    select (snapshot->>'product_id')::uuid as product_id,
           (snapshot->>'quantity')::integer as quantity
    from jsonb_array_elements(item_snapshots) snapshot
  ) requested
  where p.id = requested.product_id;

  return jsonb_build_object(
    'id', order_id, 'status', 'pending_payment',
    'total_minor', total, 'currency', 'NGN'
  );
end;
$$;

create or replace function public.set_marketplace_checkout(
  p_order_id uuid,
  p_user_id uuid,
  p_reference text,
  p_checkout_url text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  updated_id uuid;
begin
  update public.marketplace_orders
  set provider_reference = p_reference,
      checkout_url = p_checkout_url,
      updated_at = now()
  where id = p_order_id
    and buyer_id = p_user_id
    and status = 'pending_payment'
    and (provider_reference is null or provider_reference = p_reference)
    and expires_at > now()
  returning id into updated_id;
  return updated_id is not null;
end;
$$;

create or replace function public.cancel_marketplace_order(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  cancelled_id uuid;
begin
  update public.marketplace_orders
  set status = 'cancelled', updated_at = now()
  where id = p_order_id and status = 'pending_payment'
  returning id into cancelled_id;
  if cancelled_id is null then return false; end if;

  update public.marketplace_products p
  set reserved_quantity = greatest(0, p.reserved_quantity - i.quantity),
      updated_at = now()
  from public.marketplace_order_items i
  where i.order_id = p_order_id and p.id = i.product_id;
  return true;
end;
$$;

create or replace function public.settle_marketplace_order(
  p_order_id uuid,
  p_buyer_id uuid,
  p_reference text,
  p_amount_minor bigint,
  p_currency text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  checkout public.marketplace_orders%rowtype;
  expected_items integer;
  settled_items integer;
begin
  select * into checkout
  from public.marketplace_orders
  where id = p_order_id
  for update;
  if not found
      or checkout.buyer_id is distinct from p_buyer_id
      or checkout.provider_reference is distinct from p_reference
      or checkout.total_minor is distinct from p_amount_minor
      or checkout.currency is distinct from upper(coalesce(p_currency, '')) then
    raise exception 'Marketplace payment does not match the order';
  end if;

  if checkout.status = 'paid' then return 'paid'; end if;
  if checkout.status = 'payment_review' then return 'payment_review'; end if;
  if checkout.status = 'expired' or checkout.status = 'cancelled' then
    update public.marketplace_orders
    set status = 'payment_review', paid_at = now(), updated_at = now()
    where id = p_order_id;
    return 'payment_review';
  end if;
  if checkout.status <> 'pending_payment' then
    raise exception 'Marketplace order is not awaiting payment';
  end if;

  update public.marketplace_products p
  set reserved_quantity = greatest(0, p.reserved_quantity - i.quantity),
      stock_quantity = p.stock_quantity - i.quantity,
      updated_at = now()
  from public.marketplace_order_items i
  where i.order_id = p_order_id and p.id = i.product_id
    and p.stock_quantity >= i.quantity and p.reserved_quantity >= i.quantity;
  get diagnostics settled_items = row_count;
  select count(*) into expected_items
  from public.marketplace_order_items where order_id = p_order_id;
  if settled_items <> expected_items then
    raise exception 'Reserved marketplace inventory could not be settled';
  end if;

  update public.marketplace_orders
  set status = 'paid', paid_at = now(), updated_at = now()
  where id = p_order_id;

  insert into public.marketplace_seller_ledger (order_id, seller_id, amount_minor, status)
  select p_order_id, i.seller_id,
         sum(i.line_total_minor + i.shipping_minor),
         'payable'
  from public.marketplace_order_items i
  where i.order_id = p_order_id
  group by i.seller_id
  on conflict (order_id, seller_id) do nothing;

  return 'paid';
end;
$$;

create or replace function public.set_marketplace_item_fulfillment(
  p_item_id uuid,
  p_status text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_status text;
  order_status text;
begin
  if p_status not in ('processing', 'shipped', 'completed') then
    raise exception 'Invalid fulfillment status';
  end if;
  select i.fulfillment_status, o.status
  into current_status, order_status
  from public.marketplace_order_items i
  join public.marketplace_orders o on o.id = i.order_id
  where i.id = p_item_id and i.seller_id = auth.uid()
  for update of i;
  if not found or order_status <> 'paid' then return false; end if;
  if not (
    (current_status = 'unfulfilled' and p_status = 'processing')
    or (current_status = 'processing' and p_status in ('processing', 'shipped'))
    or (current_status = 'shipped' and p_status in ('shipped', 'completed'))
    or (current_status = 'completed' and p_status = 'completed')
  ) then
    raise exception 'Fulfillment status cannot move backwards';
  end if;
  update public.marketplace_order_items
  set fulfillment_status = p_status where id = p_item_id;
  return true;
end;
$$;

alter function public.release_expired_marketplace_orders() owner to postgres;
alter function public.create_marketplace_order(uuid, uuid, jsonb, jsonb) owner to postgres;
alter function public.set_marketplace_checkout(uuid, uuid, text, text) owner to postgres;
alter function public.cancel_marketplace_order(uuid) owner to postgres;
alter function public.settle_marketplace_order(uuid, uuid, text, bigint, text) owner to postgres;
alter function public.set_marketplace_item_fulfillment(uuid, text) owner to postgres;

revoke all on function public.release_expired_marketplace_orders() from public, anon, authenticated;
revoke all on function public.create_marketplace_order(uuid, uuid, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.set_marketplace_checkout(uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.cancel_marketplace_order(uuid) from public, anon, authenticated;
revoke all on function public.settle_marketplace_order(uuid, uuid, text, bigint, text) from public, anon, authenticated;
revoke all on function public.set_marketplace_item_fulfillment(uuid, text) from public, anon, authenticated;
grant execute on function public.release_expired_marketplace_orders() to service_role;
grant execute on function public.create_marketplace_order(uuid, uuid, jsonb, jsonb) to service_role;
grant execute on function public.set_marketplace_checkout(uuid, uuid, text, text) to service_role;
grant execute on function public.cancel_marketplace_order(uuid) to service_role;
grant execute on function public.settle_marketplace_order(uuid, uuid, text, bigint, text) to service_role;
grant execute on function public.set_marketplace_item_fulfillment(uuid, text) to authenticated;

notify pgrst, 'reload schema';
