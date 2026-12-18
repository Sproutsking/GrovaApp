import { supabase } from "../config/supabase";

const STORE_FIELDS = "id,owner_id,name,slug,description,category,logo_url,banner_url,shipping_fee_minor,status,created_at";
const PRODUCT_FIELDS = "id,store_id,name,description,category,image_urls,price_minor,stock_quantity,status,created_at";

const throwIfError = (error) => {
  if (!error) return;
  if (error.code === "PGRST205") {
    const table = error.message?.match(/public\.(marketplace_[a-z_]+)/)?.[1];
    if (table) {
      throw new Error(`Marketplace setup is incomplete: ${table} is not available. Apply Supabase migration 163_marketplace.sql, then reload the API schema.`);
    }
  }
  throw error;
};

const marketplaceService = {
  async getFeaturedStores(limit = 16) {
    const { data: stores, error: storeError } = await supabase
      .from("marketplace_stores")
      .select(`${STORE_FIELDS},marketplace_products(count)`)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(limit);
    throwIfError(storeError);
    if (!stores?.length) return [];

    const { data: products, error: productError } = await supabase
      .from("marketplace_products")
      .select(PRODUCT_FIELDS)
      .in("store_id", stores.map((store) => store.id))
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(limit * 6);
    throwIfError(productError);

    const productByStore = new Map();
    (products || []).forEach((product) => {
      if (!productByStore.has(product.store_id)) productByStore.set(product.store_id, product);
    });
    return stores
      .filter((store) => productByStore.has(store.id))
      .map((store) => ({
        ...store,
        product_count: Number(store.marketplace_products?.[0]?.count || 0),
        products: [productByStore.get(store.id)],
      }));
  },

  async getStore(storeId) {
    const { data, error } = await supabase
      .from("marketplace_stores")
      .select(STORE_FIELDS)
      .eq("id", storeId)
      .eq("status", "active")
      .maybeSingle();
    throwIfError(error);
    return data;
  },

  async getStoreProducts(storeId, { includeArchived = false } = {}) {
    let query = supabase
      .from("marketplace_products")
      .select(PRODUCT_FIELDS)
      .eq("store_id", storeId)
      .order("created_at", { ascending: false });
    if (!includeArchived) query = query.eq("status", "active");
    const { data, error } = await query;
    throwIfError(error);
    return data || [];
  },

  async getMyStore(userId) {
    const { data, error } = await supabase
      .from("marketplace_stores")
      .select(STORE_FIELDS)
      .eq("owner_id", userId)
      .maybeSingle();
    throwIfError(error);
    return data;
  },

  async createStore(userId, values) {
    const { data, error } = await supabase
      .from("marketplace_stores")
      .insert({
        owner_id: userId,
        name: values.name.trim(),
        slug: values.slug.trim().toLowerCase(),
        description: values.description.trim(),
        category: values.category.trim() || "General",
        logo_url: values.logo_url.trim() || null,
        banner_url: values.banner_url.trim() || null,
        shipping_fee_minor: Math.max(0, Math.round(Number(values.shipping_fee_minor) || 0)),
      })
      .select(STORE_FIELDS)
      .single();
    throwIfError(error);
    return data;
  },

  async updateStore(storeId, values) {
    const { data, error } = await supabase
      .from("marketplace_stores")
      .update({
        name: values.name.trim(),
        description: values.description.trim(),
        category: values.category.trim() || "General",
        logo_url: values.logo_url.trim() || null,
        banner_url: values.banner_url.trim() || null,
        shipping_fee_minor: Math.max(0, Math.round(Number(values.shipping_fee_minor) || 0)),
        updated_at: new Date().toISOString(),
      })
      .eq("id", storeId)
      .select(STORE_FIELDS)
      .single();
    throwIfError(error);
    return data;
  },

  async createProduct(storeId, values) {
    const imageUrl = values.image_url.trim();
    const { data, error } = await supabase
      .from("marketplace_products")
      .insert({
        store_id: storeId,
        name: values.name.trim(),
        description: values.description.trim(),
        category: values.category.trim() || "General",
        image_urls: imageUrl ? [imageUrl] : [],
        price_minor: Math.round(Number(values.price_minor)),
        stock_quantity: Math.round(Number(values.stock_quantity)),
      })
      .select(PRODUCT_FIELDS)
      .single();
    throwIfError(error);
    return data;
  },

  async updateProduct(productId, values) {
    const imageUrl = values.image_url.trim();
    const { data, error } = await supabase
      .from("marketplace_products")
      .update({
        name: values.name.trim(),
        description: values.description.trim(),
        category: values.category.trim() || "General",
        image_urls: imageUrl ? [imageUrl] : [],
        price_minor: Math.round(Number(values.price_minor)),
        stock_quantity: Math.round(Number(values.stock_quantity)),
        updated_at: new Date().toISOString(),
      })
      .eq("id", productId)
      .select(PRODUCT_FIELDS)
      .single();
    throwIfError(error);
    return data;
  },

  async setProductStatus(productId, status) {
    const { error } = await supabase
      .from("marketplace_products")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", productId);
    throwIfError(error);
  },

  async getWishlist(userId) {
    const { data, error } = await supabase
      .from("marketplace_wishlist")
      .select(`product:marketplace_products(${PRODUCT_FIELDS},store:marketplace_stores(id,name,slug,logo_url,shipping_fee_minor))`)
      .eq("user_id", userId);
    throwIfError(error);
    return (data || []).map((row) => row.product).filter(Boolean);
  },

  async addToWishlist(userId, productId) {
    const { error } = await supabase
      .from("marketplace_wishlist")
      .upsert({ user_id: userId, product_id: productId }, { onConflict: "user_id,product_id" });
    throwIfError(error);
  },

  async removeFromWishlist(userId, productId) {
    const { error } = await supabase
      .from("marketplace_wishlist")
      .delete()
      .eq("user_id", userId)
      .eq("product_id", productId);
    throwIfError(error);
  },

  async checkout({ items, shippingAddress, idempotencyKey }) {
    const { data, error } = await supabase.functions.invoke("marketplace-create-checkout", {
      body: {
        items: items.map(({ productId, quantity }) => ({ product_id: productId, quantity })),
        shipping_address: shippingAddress,
        idempotency_key: idempotencyKey,
        callback_url: `${window.location.origin}${window.location.pathname}`,
      },
    });
    if (error) {
      let message = error.message || "Checkout could not be started.";
      if (error.context?.json) {
        try {
          const responseBody = await error.context.json();
          message = responseBody?.error || message;
        } catch {
          message = error.message || message;
        }
      }
      throw new Error(message);
    }
    if (!data?.authorization_url || !data?.order_id) {
      throw new Error(data?.error || "Checkout could not be started.");
    }
    return data;
  },

  async getBuyerOrders(userId) {
    const { data, error } = await supabase
      .from("marketplace_orders")
      .select("id,status,currency,subtotal_minor,shipping_minor,total_minor,created_at,paid_at,marketplace_order_items(id,product_id,store_id,seller_id,product_name,quantity,unit_price_minor,line_total_minor,fulfillment_status)")
      .eq("buyer_id", userId)
      .order("created_at", { ascending: false });
    throwIfError(error);
    return data || [];
  },

  async getSellerOrderItems(userId) {
    const { data, error } = await supabase
      .from("marketplace_order_items")
      .select("id,order_id,product_name,quantity,unit_price_minor,line_total_minor,fulfillment_status,order:marketplace_orders(id,buyer_id,status,shipping_address,created_at)")
      .eq("seller_id", userId)
      .order("created_at", { ascending: false });
    throwIfError(error);
    return data || [];
  },

  async setFulfillmentStatus(itemId, status) {
    const { data, error } = await supabase.rpc("set_marketplace_item_fulfillment", {
      p_item_id: itemId,
      p_status: status,
    });
    throwIfError(error);
    if (!data) throw new Error("This order item is no longer available for fulfillment.");
  },

  async getSellerLedger(userId) {
    const { data, error } = await supabase
      .from("marketplace_seller_ledger")
      .select("id,order_id,amount_minor,status,created_at,paid_at")
      .eq("seller_id", userId)
      .order("created_at", { ascending: false });
    throwIfError(error);
    return data || [];
  },

  async getOrder(orderId) {
    const { data, error } = await supabase
      .from("marketplace_orders")
      .select("id,status,currency,total_minor,created_at,paid_at")
      .eq("id", orderId)
      .maybeSingle();
    throwIfError(error);
    return data;
  },
};

export default marketplaceService;
