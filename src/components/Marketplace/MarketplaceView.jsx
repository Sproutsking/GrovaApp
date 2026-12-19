import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, CheckCircle, Heart, LoaderCircle, Minus, Package,
  Plus, Search, ShoppingBag, ShoppingCart, Store, Trash2, Truck,
} from "lucide-react";
import marketplaceService from "../../services/marketplace/marketplaceService";

const money = (minor) => `₦${(Number(minor || 0) / 100).toLocaleString("en-NG", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}`;
const slugify = (value) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const CART_STORAGE_PREFIX = "xeevia:marketplace-cart:";

const readCart = (userId) => {
  try {
    const saved = localStorage.getItem(`${CART_STORAGE_PREFIX}${userId}`);
    const parsed = saved ? JSON.parse(saved) : [];
    return Array.isArray(parsed)
      ? parsed.filter((item) => item
        && typeof item.productId === "string"
        && Number.isSafeInteger(item.quantity)
        && item.quantity > 0)
      : [];
  } catch (error) {
    console.warn("[Marketplace] Could not restore the saved cart:", error);
    return [];
  }
};

const StoreProductCard = ({ product, store, isWishlisted, onAdd, onWishlist }) => {
  const image = product.image_urls?.[0];
  return (
    <article className="mkt-product-card">
      <div className="mkt-product-image">
        {image
          ? <img src={image} alt={product.name} loading="lazy" decoding="async" />
          : <div className="mkt-product-placeholder"><Package size={28} /></div>}
        <button
          className={`mkt-wishlist${isWishlisted ? " active" : ""}`}
          type="button"
          onClick={() => onWishlist(product)}
          aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
        >
          <Heart size={17} fill={isWishlisted ? "currentColor" : "none"} />
        </button>
      </div>
      <div className="mkt-product-info">
        <span className="mkt-product-store">{store.name}</span>
        <h3>{product.name}</h3>
        <p>{product.description || product.category || "Available in the Xeevia marketplace"}</p>
        <div className="mkt-product-row">
          <strong>{money(product.price_minor)}</strong>
          <button type="button" onClick={() => onAdd(product, store)} disabled={product.stock_quantity < 1}>
            <Plus size={14} /> Add
          </button>
        </div>
      </div>
    </article>
  );
};

const StoreCard = ({ store, onVisit }) => {
  const firstProduct = store.products?.[0];
  const image = firstProduct?.image_urls?.[0] || store.banner_url;
  return (
    <button className="mkt-store-card" type="button" onClick={() => onVisit(store)}>
      <div className="mkt-store-image">
        {image
          ? <img src={image} alt="" loading="lazy" decoding="async" />
          : <div className="mkt-store-placeholder"><Store size={34} /></div>}
        <span>{store.category || "Shop"}</span>
      </div>
      <div className="mkt-store-card-body">
        <div className="mkt-store-card-heading">
          {store.logo_url
            ? <img src={store.logo_url} alt="" />
            : <span>{store.name.slice(0, 1).toUpperCase()}</span>}
          <div><strong>{store.name}</strong><small>{store.product_count ?? store.products?.length ?? 0} items</small></div>
        </div>
        <p>{firstProduct?.name || store.description || "Visit this Xeevia shop"}</p>
        <div className="mkt-store-card-footer">
          <strong>{firstProduct ? money(firstProduct.price_minor) : "Explore shop"}</strong>
          <span>Visit <ShoppingBag size={13} /></span>
        </div>
      </div>
    </button>
  );
};

const MarketplaceView = ({ currentUser, initialStoreId, onClose }) => {
  const userId = currentUser?.id;
  const [section, setSection] = useState("shop");
  const [stores, setStores] = useState([]);
  const [myStore, setMyStore] = useState(null);
  const [selectedStore, setSelectedStore] = useState(null);
  const [storeProducts, setStoreProducts] = useState([]);
  const [cart, setCart] = useState(() => userId ? readCart(userId) : []);
  const [wishlist, setWishlist] = useState([]);
  const [orders, setOrders] = useState([]);
  const [sellerItems, setSellerItems] = useState([]);
  const [sellerLedger, setSellerLedger] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [storeLoading, setStoreLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [storeForm, setStoreForm] = useState({
    name: "", slug: "", description: "", category: "General",
    logo_url: "", banner_url: "", shipping_fee: "0",
  });
  const [productForm, setProductForm] = useState({
    name: "", description: "", category: "General", image_url: "", price: "", stock: "1",
  });
  const [address, setAddress] = useState({
    recipient: currentUser?.name || currentUser?.fullName || "",
    phone: "", street: "", city: "", region: "", country: "Nigeria",
  });
  const idempotencyKey = useRef(null);
  const cartUserId = useRef(userId);
  const returnOrderId = useMemo(() => new URLSearchParams(window.location.search).get("marketplace_order"), []);

  const refreshStoreList = useCallback(async () => {
    const result = await marketplaceService.getFeaturedStores(24);
    setStores(result);
    return result;
  }, []);

  const refreshPrivateData = useCallback(async () => {
    if (!userId) return;
    setMyStore(null);
    setStoreProducts([]);
    setWishlist([]);
    setOrders([]);
    setSellerItems([]);
    setSellerLedger([]);
    const results = await Promise.allSettled([
      marketplaceService.getMyStore(userId),
      marketplaceService.getWishlist(userId),
      marketplaceService.getBuyerOrders(userId),
      marketplaceService.getSellerOrderItems(userId),
      marketplaceService.getSellerLedger(userId),
    ]);
    const errors = [];
    const [storeResult, wishlistResult, ordersResult, sellerItemsResult, ledgerResult] = results;
    if (storeResult.status === "fulfilled") setMyStore(storeResult.value);
    else errors.push(storeResult.reason);
    if (wishlistResult.status === "fulfilled") setWishlist(wishlistResult.value);
    else errors.push(wishlistResult.reason);
    if (ordersResult.status === "fulfilled") setOrders(ordersResult.value);
    else errors.push(ordersResult.reason);
    if (sellerItemsResult.status === "fulfilled") setSellerItems(sellerItemsResult.value);
    else errors.push(sellerItemsResult.reason);
    if (ledgerResult.status === "fulfilled") setSellerLedger(ledgerResult.value);
    else errors.push(ledgerResult.reason);

    const store = storeResult.status === "fulfilled" ? storeResult.value : null;
    if (store) {
      try {
        setStoreProducts(await marketplaceService.getStoreProducts(store.id, { includeArchived: true }));
      } catch (productsError) {
        errors.push(productsError);
      }
      setStoreForm({
        name: store.name,
        slug: store.slug,
        description: store.description || "",
        category: store.category || "General",
        logo_url: store.logo_url || "",
        banner_url: store.banner_url || "",
        shipping_fee: String(Number(store.shipping_fee_minor || 0) / 100),
      });
    }
    if (errors.length) throw errors[0];
  }, [userId]);

  const loadStore = useCallback(async (store) => {
    if (!store?.id) return;
    setSelectedStore(store);
    setSection("store");
    setStoreLoading(true);
    setError("");
    try {
      const [details, products] = await Promise.all([
        marketplaceService.getStore(store.id),
        marketplaceService.getStoreProducts(store.id),
      ]);
      if (!details) throw new Error("This shop is no longer available.");
      setSelectedStore(details);
      setStoreProducts(products);
    } catch (loadError) {
      console.error("[Marketplace] Could not load shop:", loadError);
      setError(loadError.message || "Could not load this shop.");
    } finally {
      setStoreLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([refreshStoreList(), refreshPrivateData()])
      .catch((loadError) => {
        console.error("[Marketplace] Could not load marketplace:", loadError);
        if (active) setError(loadError.message || "Could not load marketplace data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [refreshPrivateData, refreshStoreList]);

  useEffect(() => {
    if (cartUserId.current !== userId) {
      cartUserId.current = userId;
      setCart(userId ? readCart(userId) : []);
      return;
    }
    if (userId) {
      try {
        localStorage.setItem(`${CART_STORAGE_PREFIX}${userId}`, JSON.stringify(cart));
      } catch (storageError) {
        console.error("[Marketplace] Could not save the cart:", storageError);
        setError("Your cart could not be saved on this device. Check available storage and try again.");
      }
    }
  }, [cart, userId]);

  useEffect(() => {
    if (!initialStoreId || loading) return;
    const store = stores.find((item) => item.id === initialStoreId);
    if (store) loadStore(store);
    else loadStore({ id: initialStoreId });
  }, [initialStoreId, loading, loadStore, stores]);

  useEffect(() => {
    if (!returnOrderId || !userId) return undefined;
    let cancelled = false;
    setSection("orders");
    let attempts = 0;
    const checkOrder = async () => {
      try {
        const order = await marketplaceService.getOrder(returnOrderId);
        if (cancelled) return;
        if (order && ["paid", "payment_review", "expired", "cancelled"].includes(order.status)) {
          idempotencyKey.current = null;
          setNotice(order.status === "paid"
            ? "Payment confirmed. Your order is with the seller."
            : order.status === "payment_review"
              ? "Payment received and under review. Please contact support if this persists."
              : `This payment is ${order.status.replace("_", " ")}. Please review your orders.`);
          await refreshPrivateData();
          if (order.status === "paid" || order.status === "payment_review") setCart([]);
          const cleanUrl = new URL(window.location.href);
          cleanUrl.searchParams.delete("marketplace_order");
          window.history.replaceState({}, "", cleanUrl.toString());
          return;
        }
      } catch (loadError) {
        console.error("[Marketplace] Could not confirm order status:", loadError);
        if (!cancelled) setError("Could not confirm payment status. Check Orders again shortly.");
      }
      attempts += 1;
      if (!cancelled && attempts < 10) {
        window.setTimeout(checkOrder, 2500);
      } else if (!cancelled) {
        setNotice("Payment confirmation is taking longer than usual. Refresh Orders shortly.");
      }
    };
    checkOrder();
    return () => { cancelled = true; };
  }, [returnOrderId, userId, refreshPrivateData]);

  const availableStores = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return stores;
    return stores.filter((store) =>
      [store.name, store.description, store.category].some((value) => value?.toLowerCase().includes(query))
      || store.products?.some((product) => product.name?.toLowerCase().includes(query)),
    );
  }, [search, stores]);

  const cartTotal = useMemo(() => cart.reduce(
    (total, item) => total + Number(item.price_minor || 0) * item.quantity,
    0,
  ), [cart]);
  const cartShipping = useMemo(() => {
    const seenStores = new Set();
    return cart.reduce((total, item) => {
      if (seenStores.has(item.storeId)) return total;
      seenStores.add(item.storeId);
      return total + Number(item.shipping_minor || 0);
    }, 0);
  }, [cart]);
  const cartItemCount = useMemo(
    () => cart.reduce((total, item) => total + item.quantity, 0),
    [cart],
  );
  const marketplaceCategories = useMemo(
    () => [...new Set(stores.map((store) => store.category).filter(Boolean))].slice(0, 5),
    [stores],
  );

  const handleAddToCart = (product, store) => {
    setError("");
    setNotice("");
    const existing = cart.find((item) => item.productId === product.id);
    const nextQuantity = (existing?.quantity || 0) + 1;
    if (nextQuantity > product.stock_quantity) {
      setError("That is all the stock currently listed for this product.");
      return;
    }
    setCart((current) => {
      const currentItem = current.find((item) => item.productId === product.id);
      if (currentItem) {
        return current.map((item) => item.productId === product.id ? { ...item, quantity: nextQuantity } : item);
      }
      return [...current, {
        productId: product.id,
        storeId: store.id,
        storeName: store.name,
        shipping_minor: Number(store.shipping_fee_minor || 0),
        name: product.name,
        price_minor: product.price_minor,
        image: product.image_urls?.[0] || "",
        quantity: 1,
        stock_quantity: product.stock_quantity,
      }];
    });
    setNotice(`${product.name} added to your cart.`);
  };

  const updateCartQuantity = (productId, delta) => {
    setCart((current) => current
      .map((item) => item.productId === productId
        ? { ...item, quantity: Math.max(0, Math.min(item.stock_quantity, item.quantity + delta)) }
        : item)
      .filter((item) => item.quantity > 0));
  };

  const toggleWishlist = async (product) => {
    if (!userId) {
      setNotice("Sign in to save products to your wishlist.");
      return;
    }
    const isSaved = wishlist.some((item) => item.id === product.id);
    setError("");
    try {
      if (isSaved) {
        await marketplaceService.removeFromWishlist(userId, product.id);
        setWishlist((current) => current.filter((item) => item.id !== product.id));
      } else {
        await marketplaceService.addToWishlist(userId, product.id);
        setWishlist((current) => [...current, product]);
      }
    } catch (wishlistError) {
      console.error("[Marketplace] Could not update wishlist:", wishlistError);
      setError(wishlistError.message || "Could not update your wishlist.");
    }
  };

  const handleCreateStore = async (event) => {
    event.preventDefault();
    if (!userId) return;
    setSaving(true);
    setError("");
    try {
      const values = {
        ...storeForm,
        slug: storeForm.slug || slugify(storeForm.name),
        shipping_fee_minor: Math.round(Number(storeForm.shipping_fee || 0) * 100),
      };
      const created = myStore
        ? await marketplaceService.updateStore(myStore.id, values)
        : await marketplaceService.createStore(userId, values);
      setMyStore(created);
      setNotice("Your shop details are saved.");
      await refreshStoreList();
    } catch (saveError) {
      console.error("[Marketplace] Could not save shop:", saveError);
      setError(saveError.message || "Could not save your shop.");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateProduct = async (event) => {
    event.preventDefault();
    if (!myStore) return;
    setSaving(true);
    setError("");
    try {
      await marketplaceService.createProduct(myStore.id, {
        ...productForm,
        price_minor: Math.round(Number(productForm.price) * 100),
        stock_quantity: Number(productForm.stock),
      });
      setProductForm({ name: "", description: "", category: "General", image_url: "", price: "", stock: "1" });
      const products = await marketplaceService.getStoreProducts(myStore.id, { includeArchived: true });
      setStoreProducts(products);
      await refreshStoreList();
      setNotice("Your product is now listed.");
    } catch (saveError) {
      console.error("[Marketplace] Could not list product:", saveError);
      setError(saveError.message || "Could not list this product.");
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveProduct = async (product) => {
    setError("");
    try {
      await marketplaceService.setProductStatus(product.id, product.status === "active" ? "archived" : "active");
      const products = await marketplaceService.getStoreProducts(myStore.id, { includeArchived: true });
      setStoreProducts(products);
      await refreshStoreList();
    } catch (saveError) {
      console.error("[Marketplace] Could not update product listing:", saveError);
      setError(saveError.message || "Could not update this listing.");
    }
  };

  const handleCheckout = async (event) => {
    event.preventDefault();
    if (!cart.length) return;
    setSaving(true);
    setError("");
    try {
      if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID();
      const checkout = await marketplaceService.checkout({
        items: cart,
        shippingAddress: address,
        idempotencyKey: idempotencyKey.current,
      });
      window.location.assign(checkout.authorization_url);
    } catch (checkoutError) {
      console.error("[Marketplace] Could not start checkout:", checkoutError);
      setError(checkoutError.message || "Could not start checkout. Your cart is unchanged.");
      idempotencyKey.current = null;
      setSaving(false);
    }
  };

  const handleFulfillment = async (item, status) => {
    setError("");
    try {
      await marketplaceService.setFulfillmentStatus(item.id, status);
      setSellerItems(await marketplaceService.getSellerOrderItems(userId));
    } catch (fulfillmentError) {
      console.error("[Marketplace] Could not update fulfillment:", fulfillmentError);
      setError(fulfillmentError.message || "Could not update fulfillment status.");
    }
  };

  const openSection = (nextSection) => {
    setSection(nextSection);
    setSelectedStore(null);
    setError("");
    setNotice("");
    if (nextSection === "orders") {
      refreshPrivateData().catch((loadError) => {
        console.error("[Marketplace] Could not refresh orders:", loadError);
        setError(loadError.message || "Could not refresh orders.");
      });
    }
  };

  const goBack = () => {
    if (section === "store") {
      setSelectedStore(null);
      setSection("shop");
    } else {
      onClose?.();
    }
  };

  return (
    <main className="mkt-root">
      <style>{MARKETPLACE_CSS}</style>
      <header className="mkt-header">
        <button type="button" className="mkt-back" onClick={goBack} aria-label="Back">
          <ArrowLeft size={18} />
        </button>
        <div className="mkt-brand"><span><ShoppingBag size={17} /></span><div><strong>Xeevia Market</strong><small>Discover independent shops</small></div></div>
        <nav className="mkt-nav" aria-label="Marketplace sections">
          <button className={section === "shop" || section === "store" ? "active" : ""} onClick={() => openSection("shop")}><Store size={15} /> Shop</button>
          <button className={section === "cart" ? "active" : ""} onClick={() => openSection("cart")}><ShoppingCart size={15} /> Cart <i>{cart.length}</i></button>
          <button className={section === "wishlist" ? "active" : ""} onClick={() => openSection("wishlist")}><Heart size={15} /> Wishlist</button>
          <button className={section === "orders" ? "active" : ""} onClick={() => openSection("orders")}><Package size={15} /> Orders</button>
          <button className={section === "seller" ? "active" : ""} onClick={() => openSection("seller")}><Store size={15} /> Sell</button>
        </nav>
      </header>

      <nav className="mkt-mobile-nav" aria-label="Marketplace sections">
        {[
          ["shop", Store, "Shop"],
          ["cart", ShoppingCart, "Cart"],
          ["wishlist", Heart, "Saved"],
          ["orders", Package, "Orders"],
          ["seller", Store, "Sell"],
        ].map(([key, Icon, label]) => {
          const active = key === "shop" ? section === "shop" || section === "store" : section === key;
          return (
            <button
              type="button"
              key={key}
              className={active ? "active" : ""}
              onClick={() => openSection(key)}
              aria-current={active ? "page" : undefined}
              aria-label={key === "cart" && cart.length ? `Cart, ${cartItemCount} items` : label}
            >
              <span className="mkt-mobile-nav-icon">
                <Icon size={18} />
                {key === "cart" && cart.length > 0 && <i>{cartItemCount > 99 ? "99+" : cartItemCount}</i>}
              </span>
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      <div className="mkt-content">
        <div className="mkt-main-content">
          {error && <div className="mkt-alert error" role="alert">{error}<button onClick={() => setError("")}>Dismiss</button></div>}
          {notice && <div className="mkt-alert success" role="status"><CheckCircle size={16} />{notice}<button onClick={() => setNotice("")}>Dismiss</button></div>}

        {(section === "shop" || section === "store") && (
          section === "store" && selectedStore ? (
            <section className="mkt-store-page">
              <button className="mkt-text-back" onClick={() => openSection("shop")}><ArrowLeft size={15} /> All shops</button>
              <div className="mkt-store-hero">
                {selectedStore.banner_url && <img src={selectedStore.banner_url} alt="" />}
                <div className="mkt-store-hero-overlay" />
                <div className="mkt-store-identity">
                  {selectedStore.logo_url ? <img src={selectedStore.logo_url} alt="" /> : <span>{selectedStore.name?.slice(0, 1)}</span>}
                  <div><p>{selectedStore.category || "Xeevia shop"}</p><h1>{selectedStore.name}</h1></div>
                </div>
              </div>
              <p className="mkt-store-description">{selectedStore.description || "Welcome to our shop."}</p>
              <div className="mkt-section-heading"><div><p>THE COLLECTION</p><h2>Shop products</h2></div><span>{storeProducts.length} items</span></div>
              {storeLoading
                ? <div className="mkt-loading"><LoaderCircle className="mkt-spin" /> Loading shop…</div>
                : storeProducts.length
                  ? <div className="mkt-product-grid">{storeProducts.map((product) => (
                    <StoreProductCard
                      key={product.id}
                      product={product}
                      store={selectedStore}
                      isWishlisted={wishlist.some((item) => item.id === product.id)}
                      onAdd={handleAddToCart}
                      onWishlist={toggleWishlist}
                    />
                  ))}</div>
                  : <div className="mkt-empty"><Package size={28} /><h3>This shop is getting ready</h3><p>Check back soon for product listings.</p></div>}
            </section>
          ) : (
            <section className="mkt-shop">
              <div className="mkt-shop-hero">
                <div><span>THE XEEVIA MARKETPLACE</span><h1>Find something<br /><em>worth discovering.</em></h1><p>Shop independent sellers and unique finds from across the Xeevia community.</p></div>
                <div className="mkt-hero-mark"><ShoppingBag size={52} /></div>
              </div>
              <label className="mkt-search"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search shops or products" /><kbd>⌕</kbd></label>
              <div className="mkt-section-heading"><div><p>CURATED FOR YOU</p><h2>Shops to explore</h2></div><span>{availableStores.length} shops</span></div>
              {loading
                ? <div className="mkt-loading"><LoaderCircle className="mkt-spin" /> Loading Xeevia shops…</div>
                : availableStores.length
                  ? <div className="mkt-store-grid">{availableStores.map((store) => <StoreCard key={store.id} store={store} onVisit={loadStore} />)}</div>
                  : <div className="mkt-empty"><Store size={28} /><h3>{search ? "No shops match that search" : "The marketplace is opening"}</h3><p>{search ? "Try another name or category." : "Be among the first sellers to create a shop and list a product."}</p><button onClick={() => openSection("seller")}>Open a shop</button></div>}
            </section>
          )
        )}

        {section === "cart" && (
          <section className="mkt-page">
            <div className="mkt-section-heading"><div><p>READY WHEN YOU ARE</p><h1>Your cart</h1></div><span>{cart.length} products</span></div>
            {!cart.length
              ? <div className="mkt-empty"><ShoppingCart size={30} /><h3>Your cart is waiting</h3><p>Add something you love from a Xeevia shop.</p><button onClick={() => openSection("shop")}>Explore shops</button></div>
              : <div className="mkt-cart-layout">
                <div className="mkt-cart-items">{cart.map((item) => (
                  <article className="mkt-cart-item" key={item.productId}>
                    {item.image ? <img src={item.image} alt="" /> : <span className="mkt-cart-placeholder"><Package size={22} /></span>}
                    <div className="mkt-cart-details"><strong>{item.name}</strong><small>{item.storeName}</small><b>{money(item.price_minor)}</b></div>
                    <div className="mkt-quantity"><button onClick={() => updateCartQuantity(item.productId, -1)} aria-label="Decrease quantity"><Minus size={13} /></button><span>{item.quantity}</span><button onClick={() => updateCartQuantity(item.productId, 1)} aria-label="Increase quantity"><Plus size={13} /></button></div>
                    <button className="mkt-remove" onClick={() => setCart((items) => items.filter((product) => product.productId !== item.productId))} aria-label={`Remove ${item.name}`}><Trash2 size={16} /></button>
                  </article>
                ))}</div>
                <form className="mkt-checkout" onSubmit={handleCheckout}>
                  <div><p>ORDER SUMMARY</p><h2>Delivery details</h2></div>
                  <label>Recipient name<input required value={address.recipient} onChange={(event) => setAddress({ ...address, recipient: event.target.value })} /></label>
                  <label>Phone<input required type="tel" value={address.phone} onChange={(event) => setAddress({ ...address, phone: event.target.value })} /></label>
                  <label>Street address<input required value={address.street} onChange={(event) => setAddress({ ...address, street: event.target.value })} /></label>
                  <div className="mkt-form-row"><label>City<input required value={address.city} onChange={(event) => setAddress({ ...address, city: event.target.value })} /></label><label>State / region<input required value={address.region} onChange={(event) => setAddress({ ...address, region: event.target.value })} /></label></div>
                  <label>Country<input required value={address.country} onChange={(event) => setAddress({ ...address, country: event.target.value })} /></label>
                  <div className="mkt-summary-line"><span>Products</span><strong>{money(cartTotal)}</strong></div>
                  <div className="mkt-summary-line"><span>Estimated delivery</span><strong>{money(cartShipping)}</strong></div>
                  <div className="mkt-summary-line"><span>Estimated total</span><strong>{money(cartTotal + cartShipping)}</strong></div>
                  <p className="mkt-checkout-note"><Truck size={14} /> Final prices, stock, and delivery fees are rechecked securely before Paystack checkout.</p>
                  <button className="mkt-primary" type="submit" disabled={saving}>{saving ? <><LoaderCircle className="mkt-spin" size={16} /> Starting secure checkout…</> : "Continue to secure checkout"}</button>
                  <small>Payments are processed securely by Paystack. Orders are confirmed by a verified payment notification.</small>
                </form>
              </div>}
          </section>
        )}

        {section === "wishlist" && (
          <section className="mkt-page">
            <div className="mkt-section-heading"><div><p>SAVED FOR LATER</p><h1>Your wishlist</h1></div><span>{wishlist.length} saved</span></div>
            {wishlist.length
              ? <div className="mkt-product-grid">{wishlist.map((product) => (
                <StoreProductCard
                  key={product.id}
                  product={product}
                  store={product.store || { id: product.store_id, name: "Xeevia shop" }}
                  isWishlisted
                  onAdd={handleAddToCart}
                  onWishlist={toggleWishlist}
                />
              ))}</div>
              : <div className="mkt-empty"><Heart size={28} /><h3>Your wishlist is empty</h3><p>Save products you want to come back to.</p><button onClick={() => openSection("shop")}>Explore shops</button></div>}
          </section>
        )}

        {section === "orders" && (
          <section className="mkt-page">
            <div className="mkt-section-heading"><div><p>YOUR PURCHASES</p><h1>Orders</h1></div><span>{orders.length} orders <button className="mkt-refresh" onClick={() => openSection("orders")}>Refresh</button></span></div>
            {orders.length ? <div className="mkt-orders">{orders.map((order) => (
              <article className="mkt-order" key={order.id}>
                <div className="mkt-order-head"><div><small>ORDER {order.id.slice(0, 8).toUpperCase()}</small><strong>{new Date(order.created_at).toLocaleDateString()}</strong></div><span className={`mkt-status ${order.status}`}>{order.status.replace("_", " ")}</span></div>
                {(order.marketplace_order_items || []).map((item) => <div className="mkt-order-item" key={item.id}><span>{item.quantity} × {item.product_name}</span><strong>{money(item.line_total_minor)}</strong><small>{item.fulfillment_status.replace("_", " ")}</small></div>)}
                <div className="mkt-order-total"><span>Total paid</span><strong>{money(order.total_minor)}</strong></div>
              </article>
            ))}</div> : <div className="mkt-empty"><Package size={28} /><h3>No orders yet</h3><p>When you purchase a product, it will appear here.</p><button onClick={() => openSection("shop")}>Find a shop</button></div>}
          </section>
        )}

        {section === "seller" && (
          <section className="mkt-page mkt-seller-page">
            <div className="mkt-section-heading"><div><p>SELL ON XEEVIA</p><h1>{myStore ? "Manage your shop" : "Open your shop"}</h1></div><span>Seller centre</span></div>
            <div className="mkt-seller-note"><Store size={18} /><div><strong>Sell with confidence</strong><p>Paystack payments are collected by Xeevia. Seller earnings are recorded here and paid out separately; automated payouts are not enabled.</p></div></div>
            <form className="mkt-form-card" onSubmit={handleCreateStore}>
              <h2>{myStore ? "Shop details" : "Create your shop"}</h2>
              <div className="mkt-form-row"><label>Shop name<input required minLength={2} maxLength={80} value={storeForm.name} onChange={(event) => setStoreForm({ ...storeForm, name: event.target.value, slug: myStore ? storeForm.slug : slugify(event.target.value) })} /></label><label>Shop URL<input required pattern="[a-z0-9]+(-[a-z0-9]+)*" value={storeForm.slug} onChange={(event) => setStoreForm({ ...storeForm, slug: slugify(event.target.value) })} disabled={Boolean(myStore)} /></label></div>
              <label>Description<textarea maxLength={2000} value={storeForm.description} onChange={(event) => setStoreForm({ ...storeForm, description: event.target.value })} /></label>
              <div className="mkt-form-row"><label>Category<input value={storeForm.category} onChange={(event) => setStoreForm({ ...storeForm, category: event.target.value })} /></label><label>Delivery fee (NGN)<input type="number" min="0" step="0.01" value={storeForm.shipping_fee} onChange={(event) => setStoreForm({ ...storeForm, shipping_fee: event.target.value })} /></label></div>
              <div className="mkt-form-row"><label>Logo image URL<input type="url" value={storeForm.logo_url} onChange={(event) => setStoreForm({ ...storeForm, logo_url: event.target.value })} /></label><label>Cover image URL<input type="url" value={storeForm.banner_url} onChange={(event) => setStoreForm({ ...storeForm, banner_url: event.target.value })} /></label></div>
              <button className="mkt-primary" disabled={saving}>{saving ? "Saving…" : myStore ? "Save shop details" : "Create shop"}</button>
            </form>

            {myStore && <>
              <form className="mkt-form-card" onSubmit={handleCreateProduct}>
                <h2>List a product</h2>
                <div className="mkt-form-row"><label>Product name<input required minLength={2} maxLength={120} value={productForm.name} onChange={(event) => setProductForm({ ...productForm, name: event.target.value })} /></label><label>Category<input value={productForm.category} onChange={(event) => setProductForm({ ...productForm, category: event.target.value })} /></label></div>
                <label>Description<textarea maxLength={4000} value={productForm.description} onChange={(event) => setProductForm({ ...productForm, description: event.target.value })} /></label>
                <div className="mkt-form-row"><label>Price (NGN)<input required type="number" min="1" step="0.01" value={productForm.price} onChange={(event) => setProductForm({ ...productForm, price: event.target.value })} /></label><label>Stock quantity<input required type="number" min="0" step="1" value={productForm.stock} onChange={(event) => setProductForm({ ...productForm, stock: event.target.value })} /></label></div>
                <label>Product image URL<input type="url" value={productForm.image_url} onChange={(event) => setProductForm({ ...productForm, image_url: event.target.value })} /></label>
                <button className="mkt-primary" disabled={saving}><Plus size={16} /> List product</button>
              </form>
              <div className="mkt-section-heading"><div><p>YOUR CATALOGUE</p><h2>Products</h2></div><span>{storeProducts.length} listings</span></div>
              {storeProducts.map((product) => (
                <div className="mkt-seller-product" key={product.id}>
                  <div><strong>{product.name}</strong><small>{money(product.price_minor)} · {product.stock_quantity} in stock · {product.status}</small></div>
                  <button onClick={() => handleArchiveProduct(product)}>{product.status === "active" ? "Archive" : "Relist"}</button>
                </div>
              ))}
              <div className="mkt-section-heading"><div><p>SELLER FULFILLMENT</p><h2>Recent orders</h2></div><span>{sellerItems.length} items</span></div>
              {sellerItems.map((item) => (
                <article className="mkt-seller-order" key={item.id}>
                  <div><strong>{item.quantity} × {item.product_name}</strong><small>{item.order?.status} · {new Date(item.order?.created_at).toLocaleDateString()}</small></div>
                  <p>{item.order?.shipping_address?.recipient} · {item.order?.shipping_address?.phone}<br />{item.order?.shipping_address?.street}, {item.order?.shipping_address?.city}, {item.order?.shipping_address?.region}</p>
                  <div className="mkt-seller-order-actions"><span className={`mkt-status ${item.fulfillment_status}`}>{item.fulfillment_status}</span>{item.order?.status === "paid" && item.fulfillment_status !== "completed" && <button onClick={() => handleFulfillment(item, item.fulfillment_status === "unfulfilled" ? "processing" : item.fulfillment_status === "processing" ? "shipped" : "completed")}>{item.fulfillment_status === "unfulfilled" ? "Start processing" : item.fulfillment_status === "processing" ? "Mark shipped" : "Mark complete"}</button>}</div>
                </article>
              ))}
              <div className="mkt-section-heading"><div><p>SELLER PAYOUT TRACKER</p><h2>Earnings</h2></div><span>{sellerLedger.length} records</span></div>
              {sellerLedger.map((entry) => <div className="mkt-seller-product" key={entry.id}><div><strong>{money(entry.amount_minor)}</strong><small>Order {entry.order_id.slice(0, 8)} · {new Date(entry.created_at).toLocaleDateString()}</small></div><span className={`mkt-status ${entry.status}`}>{entry.status}</span></div>)}
            </>}
          </section>
        )}
        </div>

        <aside className="mkt-rail" aria-label="Marketplace overview">
          <section className="mkt-rail-card mkt-rail-cart">
            <div className="mkt-rail-card-heading"><ShoppingCart size={17} /><span>Your basket</span></div>
            <strong>{cartItemCount} {cartItemCount === 1 ? "item" : "items"}</strong>
            <div className="mkt-rail-total"><span>Items</span><b>{money(cartTotal)}</b></div>
            <div className="mkt-rail-total"><span>Delivery estimate</span><b>{money(cartShipping)}</b></div>
            <button type="button" onClick={() => openSection(cart.length ? "cart" : "shop")}>
              {cart.length ? "Review basket" : "Explore shops"}
            </button>
          </section>
          <section className="mkt-rail-card">
            <div className="mkt-rail-card-heading"><Store size={17} /><span>Explore categories</span></div>
            {marketplaceCategories.length
              ? marketplaceCategories.map((category) => (
                <button
                  type="button"
                  className="mkt-rail-link"
                  key={category}
                  onClick={() => {
                    setSearch(category);
                    openSection("shop");
                  }}
                >
                  {category}<span>Browse</span>
                </button>
              ))
              : <p className="mkt-rail-copy">Shop categories will appear as sellers list products.</p>}
          </section>
          <section className="mkt-rail-card mkt-rail-guide">
            <div className="mkt-rail-card-heading"><CheckCircle size={17} /><span>How Market works</span></div>
            <p>Browse independent Xeevia shops and add products to your basket.</p>
            <p>Prices and available stock are checked again at secure Paystack checkout.</p>
            <p>Track payment and seller fulfillment updates in Orders.</p>
          </section>
          <section className="mkt-rail-seller">
            <span>SELL ON XEEVIA</span>
            <h3>{myStore ? "Your shop is ready to grow." : "Bring your shop to the community."}</h3>
            <p>{myStore ? "Manage listings, orders, and recorded earnings." : "Create a shop and list your first product in the seller centre."}</p>
            <button type="button" onClick={() => openSection("seller")}>
              {myStore ? "Manage shop" : "Open a shop"}
            </button>
          </section>
        </aside>
      </div>
    </main>
  );
};

const MARKETPLACE_CSS = `
.mkt-root{min-height:100%;background:#080b08;color:#f4f7f1;padding-bottom:38px;font-family:inherit}
.mkt-header{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:18px;padding:12px clamp(14px,4vw,36px);background:rgba(8,11,8,.95);border-bottom:1px solid rgba(255,255,255,.07);backdrop-filter:blur(16px)}
.mkt-back{width:36px;height:36px;border:1px solid rgba(255,255,255,.12);border-radius:11px;background:rgba(255,255,255,.04);color:#e8f4dc;display:grid;place-items:center;cursor:pointer}
.mkt-brand{display:flex;align-items:center;gap:10px;min-width:170px}.mkt-brand>span{width:36px;height:36px;border-radius:12px;display:grid;place-items:center;color:#142007;background:#a3e635}.mkt-brand strong,.mkt-brand small{display:block}.mkt-brand strong{font-size:14px}.mkt-brand small{margin-top:2px;color:#8f9989;font-size:10px}
.mkt-nav{display:flex;align-items:center;gap:4px;margin-left:auto}.mkt-nav button{display:flex;align-items:center;gap:7px;min-height:38px;padding:0 12px;border:0;border-radius:10px;background:transparent;color:#9ca59a;font:700 12px inherit;cursor:pointer}.mkt-nav button:hover,.mkt-nav button.active{background:rgba(163,230,53,.1);color:#c8f89b}.mkt-nav i{font-style:normal;min-width:17px;padding:1px 5px;border-radius:9px;background:rgba(163,230,53,.18);color:#c8f89b;text-align:center;font-size:10px}
.mkt-content{width:min(1480px,100%);margin:0 auto;padding:24px clamp(14px,4vw,34px);display:grid;grid-template-columns:minmax(0,1fr) 270px;gap:22px;align-items:start;box-sizing:border-box}.mkt-main-content{min-width:0}.mkt-rail{position:sticky;top:88px;display:grid;gap:12px;padding-top:1px}.mkt-rail-card,.mkt-rail-seller{padding:16px;border:1px solid rgba(255,255,255,.08);border-radius:15px;background:linear-gradient(145deg,#111710,#0d110c)}.mkt-rail-card-heading{display:flex;align-items:center;gap:8px;margin-bottom:12px;color:#c9f49e;font-size:12px;font-weight:800}.mkt-rail-card-heading svg{color:#a3e635}.mkt-rail-cart>strong{display:block;margin:0 0 12px;color:#f1f7e9;font-size:24px;letter-spacing:-.04em}.mkt-rail-total{display:flex;justify-content:space-between;gap:8px;margin-top:8px;color:#899384;font-size:11px}.mkt-rail-total b{color:#d8e6cb;font-weight:700}.mkt-rail-cart>button,.mkt-rail-seller>button{width:100%;min-height:38px;margin-top:14px;border:1px solid rgba(163,230,53,.28);border-radius:9px;background:rgba(163,230,53,.1);color:#d9f99d;font-family:inherit;font-size:11px;font-weight:700;cursor:pointer}.mkt-rail-link{display:flex;justify-content:space-between;align-items:center;width:100%;padding:9px 0;border:0;border-top:1px solid rgba(255,255,255,.06);background:transparent;color:#dce6d5;text-align:left;font-family:inherit;font-size:11px;font-weight:600;cursor:pointer}.mkt-rail-link span{color:#a3e635;font-size:10px}.mkt-rail-copy,.mkt-rail-guide p,.mkt-rail-seller p{margin:0;color:#8f9a88;font-size:11px;line-height:1.55}.mkt-rail-guide p+p{margin-top:9px;padding-top:9px;border-top:1px solid rgba(255,255,255,.06)}.mkt-rail-seller{border-color:rgba(163,230,53,.16);background:radial-gradient(ellipse at 85% 0,rgba(132,204,22,.12),transparent 54%),#10150d}.mkt-rail-seller>span{color:#a3e635;font-size:9px;font-weight:900;letter-spacing:.13em}.mkt-rail-seller h3{margin:8px 0;color:#edf5e6;font-size:15px;line-height:1.3}.mkt-rail-seller>button{background:linear-gradient(135deg,#d9f99d,#84cc16);color:#18250d}
.mkt-alert{display:flex;align-items:center;gap:8px;margin:0 0 16px;padding:12px 14px;border:1px solid;border-radius:12px;font-size:13px}.mkt-alert button{margin-left:auto;border:0;background:transparent;color:inherit;text-decoration:underline;cursor:pointer}.mkt-alert.error{color:#fecaca;background:rgba(127,29,29,.22);border-color:rgba(248,113,113,.24)}.mkt-alert.success{color:#d9f99d;background:rgba(63,98,18,.2);border-color:rgba(163,230,53,.23)}
.mkt-shop-hero{position:relative;display:flex;justify-content:space-between;align-items:center;min-height:246px;padding:clamp(24px,5vw,48px);border:1px solid rgba(163,230,53,.16);border-radius:22px;overflow:hidden;background:radial-gradient(ellipse at 82% 52%,rgba(101,163,13,.24),transparent 40%),linear-gradient(120deg,#121a0c,#0d130b 70%)}.mkt-shop-hero>div:first-child{position:relative;z-index:1;max-width:620px}.mkt-shop-hero span,.mkt-section-heading>div>p{margin:0;color:#a3e635;font-size:10px;font-weight:900;letter-spacing:.16em}.mkt-shop-hero h1{margin:12px 0;font-size:clamp(32px,5.5vw,58px);line-height:1.04;letter-spacing:-.05em}.mkt-shop-hero h1 em{color:#a3e635;font-style:normal}.mkt-shop-hero p{max-width:450px;margin:0;color:#a4ada0;font-size:14px;line-height:1.65}.mkt-hero-mark{position:absolute;right:9%;top:50%;transform:translateY(-50%) rotate(-12deg);width:150px;height:150px;border:1px solid rgba(163,230,53,.16);border-radius:38px;display:grid;place-items:center;color:rgba(190,242,100,.32);background:rgba(163,230,53,.035);box-shadow:0 22px 65px rgba(0,0,0,.3)}
.mkt-search{display:flex;align-items:center;gap:10px;height:48px;margin:22px 0 30px;padding:0 14px;border:1px solid rgba(255,255,255,.1);border-radius:13px;background:rgba(255,255,255,.035);color:#879083}.mkt-search input{flex:1;min-width:0;border:0;outline:0;background:transparent;color:#f4f7f1;font:inherit;font-size:13px}.mkt-search kbd{color:#717a6b}
.mkt-section-heading{display:flex;justify-content:space-between;align-items:end;gap:12px;margin:30px 0 16px}.mkt-section-heading h1,.mkt-section-heading h2{margin:5px 0 0;font-size:clamp(22px,3vw,30px);letter-spacing:-.035em}.mkt-section-heading>span{color:#828a7d;font-size:12px}
.mkt-store-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(204px,1fr));gap:15px}.mkt-store-card{padding:0;text-align:left;color:inherit;border:1px solid rgba(255,255,255,.08);border-radius:15px;overflow:hidden;background:#10140f;cursor:pointer;transition:transform .18s,border-color .18s}.mkt-store-card:hover{transform:translateY(-3px);border-color:rgba(163,230,53,.36)}.mkt-store-image{height:154px;position:relative;background:linear-gradient(135deg,#14220d,#203618);overflow:hidden}.mkt-store-image img{width:100%;height:100%;object-fit:cover}.mkt-store-placeholder,.mkt-product-placeholder{width:100%;height:100%;display:grid;place-items:center;color:#a3e635;background:radial-gradient(circle at 30% 20%,rgba(163,230,53,.17),transparent 48%),linear-gradient(140deg,#172315,#10150f)}.mkt-store-image>span{position:absolute;left:10px;bottom:10px;padding:5px 8px;border-radius:20px;background:rgba(0,0,0,.58);color:#e2f5d0;font-size:10px;font-weight:800}
.mkt-store-card-body{padding:12px}.mkt-store-card-heading{display:flex;align-items:center;gap:9px}.mkt-store-card-heading>img,.mkt-store-card-heading>span{width:32px;height:32px;flex-shrink:0;border-radius:10px;object-fit:cover;background:#24341a;color:#c9f49e;display:grid;place-items:center;font-weight:800}.mkt-store-card-heading strong,.mkt-store-card-heading small{display:block;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mkt-store-card-heading strong{font-size:13px}.mkt-store-card-heading small{margin-top:2px;color:#84907d;font-size:10px}.mkt-store-card-body>p{height:18px;margin:11px 0;color:#929b8c;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mkt-store-card-footer{display:flex;justify-content:space-between;align-items:center;border-top:1px solid rgba(255,255,255,.07);padding-top:10px}.mkt-store-card-footer strong{color:#d5f9a4;font-size:12px}.mkt-store-card-footer span{display:flex;align-items:center;gap:5px;color:#a3e635;font-size:11px;font-weight:800}
.mkt-empty{min-height:220px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:30px;border:1px dashed rgba(255,255,255,.12);border-radius:18px;color:#899184}.mkt-empty>svg{color:#a3e635}.mkt-empty h3{margin:14px 0 4px;color:#e3e9dc;font-size:17px}.mkt-empty p{max-width:380px;margin:0 0 15px;font-size:13px;line-height:1.55}.mkt-empty button{border:1px solid rgba(163,230,53,.36);border-radius:10px;padding:9px 14px;color:#c9f49e;background:rgba(163,230,53,.09);font:700 12px inherit;cursor:pointer}
.mkt-store-page{max-width:1000px;margin:0 auto}.mkt-text-back{display:flex;align-items:center;gap:6px;margin:0 0 14px;border:0;background:transparent;color:#a3e635;font:700 12px inherit;cursor:pointer}.mkt-store-hero{height:230px;position:relative;display:flex;align-items:end;padding:22px;border-radius:18px;overflow:hidden;background:linear-gradient(135deg,#1d3014,#10170d)}.mkt-store-hero>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.mkt-store-hero-overlay{position:absolute;inset:0;background:linear-gradient(0deg,rgba(0,0,0,.83),transparent 75%)}.mkt-store-identity{position:relative;z-index:1;display:flex;align-items:center;gap:13px}.mkt-store-identity>img,.mkt-store-identity>span{width:58px;height:58px;border:2px solid rgba(255,255,255,.4);border-radius:16px;object-fit:cover;background:#27391a;color:#dcf7c5;display:grid;place-items:center;font-size:22px;font-weight:900}.mkt-store-identity p{margin:0 0 3px;color:#c0e79e;font-size:10px;text-transform:uppercase;letter-spacing:.13em}.mkt-store-identity h1{margin:0;font-size:26px}.mkt-store-description{max-width:720px;color:#a2ab9a;font-size:13px;line-height:1.65}.mkt-product-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:15px}.mkt-product-card{overflow:hidden;border:1px solid rgba(255,255,255,.08);border-radius:15px;background:#111510}.mkt-product-image{height:178px;position:relative;background:#1a2117}.mkt-product-image>img{width:100%;height:100%;object-fit:cover}.mkt-wishlist{position:absolute;top:10px;right:10px;width:34px;height:34px;border:1px solid rgba(255,255,255,.17);border-radius:50%;display:grid;place-items:center;background:rgba(0,0,0,.56);color:#fff;cursor:pointer}.mkt-wishlist.active{color:#fda4af}.mkt-product-info{padding:13px}.mkt-product-store{color:#a3e635;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.08em}.mkt-product-info h3{margin:5px 0;font-size:14px}.mkt-product-info>p{height:32px;overflow:hidden;margin:0 0 11px;color:#8e9788;font-size:11px;line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.mkt-product-row{display:flex;justify-content:space-between;align-items:center}.mkt-product-row>strong{font-size:13px;color:#e3f7d1}.mkt-product-row>button,.mkt-seller-order-actions>button,.mkt-seller-product>button{display:flex;align-items:center;gap:5px;padding:7px 10px;border:1px solid rgba(163,230,53,.27);border-radius:9px;background:rgba(163,230,53,.08);color:#c9f49e;font:700 11px inherit;cursor:pointer}.mkt-product-row>button:disabled{opacity:.5;cursor:default}
.mkt-page{max-width:1000px;margin:0 auto}.mkt-page>.mkt-section-heading{margin-top:5px}.mkt-cart-layout{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(290px,.85fr);gap:20px;align-items:start}.mkt-cart-items{display:flex;flex-direction:column;gap:10px}.mkt-cart-item{display:flex;align-items:center;gap:12px;padding:12px;border:1px solid rgba(255,255,255,.08);border-radius:13px;background:#10140f}.mkt-cart-item>img,.mkt-cart-placeholder{width:66px;height:66px;flex-shrink:0;border-radius:10px;object-fit:cover;background:#1c2618;color:#a3e635;display:grid;place-items:center}.mkt-cart-details{flex:1;min-width:90px}.mkt-cart-details strong,.mkt-cart-details small,.mkt-cart-details b{display:block}.mkt-cart-details strong{font-size:13px}.mkt-cart-details small{margin:3px 0;color:#899184;font-size:10px}.mkt-cart-details b{color:#d5f9a4;font-size:12px}.mkt-quantity{display:flex;align-items:center;gap:7px;padding:5px;border:1px solid rgba(255,255,255,.09);border-radius:9px}.mkt-quantity button,.mkt-remove{border:0;background:transparent;color:#aeb8a7;cursor:pointer}.mkt-remove{padding:7px}.mkt-checkout,.mkt-form-card{display:flex;flex-direction:column;gap:13px;padding:18px;border:1px solid rgba(255,255,255,.09);border-radius:15px;background:#10140f}.mkt-checkout>div:first-child p{margin:0;color:#a3e635;font-size:10px;font-weight:900;letter-spacing:.15em}.mkt-checkout h2,.mkt-form-card h2{margin:4px 0 0;font-size:18px}.mkt-checkout label,.mkt-form-card label{display:flex;flex:1;flex-direction:column;gap:6px;color:#aeb7a7;font-size:11px;font-weight:700}.mkt-checkout input,.mkt-form-card input,.mkt-form-card textarea{width:100%;box-sizing:border-box;min-height:39px;padding:9px 10px;border:1px solid rgba(255,255,255,.1);border-radius:9px;outline:0;background:#090d08;color:#f3f5f0;font:inherit;font-size:12px}.mkt-form-card textarea{min-height:76px;resize:vertical}.mkt-checkout input:focus,.mkt-form-card input:focus,.mkt-form-card textarea:focus{border-color:rgba(163,230,53,.5)}.mkt-form-row{display:flex;gap:10px}.mkt-summary-line{display:flex;justify-content:space-between;gap:12px;color:#a8b1a2;font-size:12px}.mkt-summary-line strong{color:#e4eedb}.mkt-checkout-note{display:flex;gap:7px;margin:0;color:#9ca695;font-size:11px;line-height:1.5}.mkt-primary{display:flex;align-items:center;justify-content:center;gap:7px;min-height:43px;padding:0 14px;border:1px solid rgba(236,252,203,.45);border-radius:10px;background:linear-gradient(135deg,#d9f99d,#84cc16);color:#18250d;font:800 12px inherit;cursor:pointer}.mkt-primary:disabled{opacity:.6;cursor:wait}.mkt-checkout>small{color:#737e6c;font-size:10px;line-height:1.5}
.mkt-orders{display:flex;flex-direction:column;gap:12px}.mkt-order{padding:15px;border:1px solid rgba(255,255,255,.08);border-radius:14px;background:#10140f}.mkt-order-head,.mkt-order-total{display:flex;justify-content:space-between;align-items:center;gap:12px}.mkt-order-head>div>*{display:block}.mkt-order-head small,.mkt-order-item small{color:#879082;font-size:10px}.mkt-order-head strong{margin-top:3px;font-size:12px}.mkt-status{display:inline-flex;padding:5px 8px;border-radius:20px;background:rgba(255,255,255,.07);color:#d4decf;font-size:10px;font-weight:800;text-transform:capitalize}.mkt-status.paid,.mkt-status.payable,.mkt-status.completed{color:#c9f49e;background:rgba(132,204,22,.12)}.mkt-status.payment_review,.mkt-status.held{color:#fde68a;background:rgba(217,119,6,.12)}.mkt-order-item{display:grid;grid-template-columns:1fr auto auto;gap:12px;align-items:center;padding:11px 0;border-bottom:1px solid rgba(255,255,255,.06);font-size:12px}.mkt-order-item small{text-transform:capitalize}.mkt-order-total{padding-top:12px;color:#a6afa0;font-size:12px}.mkt-order-total strong{color:#dcf7c5}
.mkt-seller-page{max-width:900px}.mkt-seller-note{display:flex;gap:12px;padding:14px;border:1px solid rgba(34,211,238,.18);border-radius:13px;background:rgba(34,211,238,.045);color:#67e8f9}.mkt-seller-note p{margin:4px 0 0;color:#a6b4b1;font-size:12px;line-height:1.55}.mkt-form-card{margin:16px 0}.mkt-form-card .mkt-primary{align-self:flex-start;min-width:150px}.mkt-seller-product,.mkt-seller-order{display:flex;justify-content:space-between;align-items:center;gap:14px;margin:8px 0;padding:13px;border:1px solid rgba(255,255,255,.08);border-radius:12px;background:#10140f}.mkt-seller-product>div strong,.mkt-seller-product>div small,.mkt-seller-order>div strong,.mkt-seller-order>div small{display:block}.mkt-seller-product>div strong,.mkt-seller-order>div strong{font-size:12px}.mkt-seller-product>div small,.mkt-seller-order>div small{margin-top:4px;color:#85907e;font-size:10px}.mkt-seller-order{align-items:flex-start;flex-wrap:wrap}.mkt-seller-order>p{margin:0;color:#a5aea0;font-size:11px;line-height:1.55}.mkt-seller-order-actions{display:flex;align-items:center;gap:8px;margin-left:auto}.mkt-loading{display:flex;justify-content:center;align-items:center;gap:10px;min-height:170px;color:#a6b09e;font-size:13px}.mkt-spin{animation:mktSpin .9s linear infinite}@keyframes mktSpin{to{transform:rotate(360deg)}}
@media(max-width:1100px){.mkt-content{grid-template-columns:minmax(0,1fr)}.mkt-rail{display:none}}
@media(max-width:720px){.mkt-root{padding-bottom:calc(82px + env(safe-area-inset-bottom,0px))}.mkt-header{flex-wrap:nowrap;gap:8px;padding:9px 12px}.mkt-back{width:32px;height:32px}.mkt-brand{min-width:0;flex:1}.mkt-nav{display:none}.mkt-mobile-nav{position:fixed;right:0;bottom:0;left:0;z-index:120001;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:3px;padding:7px 8px calc(7px + env(safe-area-inset-bottom,0px));border-top:1px solid rgba(216,255,220,.1);background:rgba(7,13,10,.97);box-shadow:0 -10px 30px rgba(0,0,0,.32);backdrop-filter:blur(18px)}.mkt-mobile-nav button{position:relative;display:flex;min-width:0;min-height:48px;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:5px 1px;border:1px solid transparent;border-radius:10px;background:transparent;color:#9aa99f;font:600 9px/1.1 inherit;cursor:pointer}.mkt-mobile-nav button.active{border-color:rgba(180,237,114,.2);background:linear-gradient(120deg,rgba(177,239,113,.16),rgba(75,172,140,.1));color:#cdf49e}.mkt-mobile-nav-icon{position:relative;display:grid;place-items:center}.mkt-mobile-nav-icon i{position:absolute;top:-7px;right:-11px;min-width:14px;padding:1px 3px;border-radius:8px;background:#a3e635;color:#142007;font-size:8px;font-style:normal;font-weight:900;text-align:center}.mkt-content{padding:16px 12px}.mkt-shop-hero{min-height:220px;padding:23px}.mkt-hero-mark{right:-20px;width:105px;height:105px;opacity:.65}.mkt-hero-mark svg{width:38px}.mkt-shop-hero p{max-width:290px;font-size:12px}.mkt-store-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.mkt-store-image{height:125px}.mkt-store-card-body{padding:9px}.mkt-store-card-heading>img,.mkt-store-card-heading>span{width:27px;height:27px}.mkt-store-card-heading strong{max-width:110px;font-size:11px}.mkt-store-card-heading small{font-size:9px}.mkt-store-card-body>p{font-size:10px}.mkt-store-card-footer strong,.mkt-store-card-footer span{font-size:10px}.mkt-product-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.mkt-product-image{height:140px}.mkt-product-info{padding:10px}.mkt-product-info h3{font-size:12px}.mkt-product-row>button{padding:6px 7px;font-size:10px}.mkt-product-row>strong{font-size:11px}.mkt-cart-layout{grid-template-columns:1fr}.mkt-cart-item{gap:7px;padding:9px}.mkt-cart-item>img,.mkt-cart-placeholder{width:52px;height:52px}.mkt-cart-details strong{font-size:11px}.mkt-quantity{gap:4px;padding:4px}.mkt-remove{padding:4px}.mkt-form-row{flex-direction:column}.mkt-section-heading h1,.mkt-section-heading h2{font-size:22px}.mkt-store-hero{height:185px}.mkt-store-identity h1{font-size:21px}.mkt-order-item{grid-template-columns:1fr auto}.mkt-order-item small{grid-column:1/-1}.mkt-seller-order-actions{margin-left:0}.mkt-seller-product,.mkt-seller-order{align-items:flex-start}}
.mkt-mobile-nav{display:none}
@media(max-width:768px){.mkt-root{padding-bottom:calc(82px + env(safe-area-inset-bottom,0px))}.mkt-header{flex-wrap:nowrap;gap:8px;padding:9px 12px}.mkt-nav{display:none}.mkt-mobile-nav{position:fixed;right:0;bottom:0;left:0;z-index:120001;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:3px;padding:7px 8px calc(7px + env(safe-area-inset-bottom,0px));border-top:1px solid rgba(216,255,220,.1);background:rgba(7,13,10,.97);box-shadow:0 -10px 30px rgba(0,0,0,.32);backdrop-filter:blur(18px)}.mkt-mobile-nav button{font-family:inherit;font-size:9px;font-weight:600;line-height:1.1}}
.mkt-nav button{font-family:inherit;font-size:12px;font-weight:700}
.mkt-refresh{margin-left:8px;padding:5px 8px;border:1px solid rgba(255,255,255,.13);border-radius:8px;background:rgba(255,255,255,.04);color:#c3d1bb;font:inherit;font-size:10px;cursor:pointer}
.mkt-empty button,.mkt-text-back{font-family:inherit;font-size:12px;font-weight:700}
.mkt-product-row>button,.mkt-seller-order-actions>button,.mkt-seller-product>button{font-family:inherit;font-size:11px;font-weight:700}
.mkt-primary{font-family:inherit;font-size:12px;font-weight:800}
@media(prefers-reduced-motion:reduce){.mkt-spin{animation:none}.mkt-store-card{transition:none}}
`;

export default MarketplaceView;
