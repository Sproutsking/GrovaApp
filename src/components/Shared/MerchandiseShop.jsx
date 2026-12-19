import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, Check, ChevronDown, Minus, Plus, Search,
  ShoppingBag, Sparkles, Truck, X,
} from "lucide-react";
import "./MerchandiseShop.css";

const PRODUCTS = [
  {
    id: "core-tee",
    name: "Core Signal Tee",
    category: "Apparel",
    kind: "tee",
    price: 38,
    color: "#e7e4dc",
    colorName: "Chalk",
    colors: [{ name: "Chalk", value: "#e7e4dc" }, { name: "Onyx", value: "#34383c" }, { name: "Signal", value: "#a7e34b" }],
    options: ["XS", "S", "M", "L", "XL"],
    optionLabel: "Size",
    badge: "Bestseller",
    description: "An easy-weight organic cotton tee with a considered fit and a small embroidered Xeevia mark.",
    details: ["100% organic cotton", "Relaxed, everyday fit", "Embroidered chest mark"],
  },
  {
    id: "studio-hoodie",
    name: "Studio Hoodie",
    category: "Apparel",
    kind: "hoodie",
    price: 82,
    color: "#b8c2ad",
    colorName: "Sage",
    colors: [{ name: "Sage", value: "#b8c2ad" }, { name: "Ink", value: "#34383c" }, { name: "Oat", value: "#ded5c5" }],
    options: ["XS", "S", "M", "L", "XL"],
    optionLabel: "Size",
    badge: "New drop",
    description: "A substantial fleece layer for long sessions, early starts and everything in between.",
    details: ["Heavyweight brushed fleece", "Double-layer hood", "Ribbed cuffs and hem"],
  },
  {
    id: "signal-cap",
    name: "Signal Cap",
    category: "Apparel",
    kind: "cap",
    price: 32,
    color: "#dfc8a9",
    colorName: "Dune",
    colors: [{ name: "Dune", value: "#dfc8a9" }, { name: "Onyx", value: "#34383c" }, { name: "Lime", value: "#a7e34b" }],
    options: ["One size"],
    optionLabel: "Fit",
    badge: "",
    description: "A low-profile six-panel cap with a soft curved brim and an adjustable back strap.",
    details: ["Washed cotton twill", "Adjustable metal clasp", "Subtle front embroidery"],
  },
  {
    id: "motion-runner",
    name: "Motion Runner",
    category: "Footwear",
    kind: "shoe",
    price: 118,
    color: "#d8d2c8",
    colorName: "Stone / Lime",
    colors: [{ name: "Stone / Lime", value: "#d8d2c8" }, { name: "Midnight", value: "#34383c" }],
    options: ["7", "8", "9", "10", "11", "12"],
    optionLabel: "US size",
    badge: "Limited",
    description: "A lightweight everyday runner with a cushioned sole and a flash of Xeevia signal green.",
    details: ["Breathable knit upper", "Responsive cushioned midsole", "Made for all-day wear"],
  },
  {
    id: "x1-notebook",
    name: "Xeevia Studio Laptop",
    category: "Tech",
    kind: "laptop",
    price: 899,
    color: "#c5d5c9",
    colorName: "Mist",
    colors: [{ name: "Mist", value: "#c5d5c9" }, { name: "Midnight", value: "#34383c" }],
    options: ["13 inch", "15 inch"],
    optionLabel: "Display",
    badge: "New",
    description: "A concept for a focused, portable workspace—built around the tools and communities that move ideas forward.",
    details: ["Lightweight aluminum concept", "All-day battery concept", "Designed for creative workflows"],
  },
  {
    id: "field-notes",
    name: "Field Notes No. 01",
    category: "Print",
    kind: "book",
    price: 28,
    color: "#e2d3b8",
    colorName: "Natural",
    colors: [{ name: "Natural", value: "#e2d3b8" }, { name: "Forest", value: "#a7b5a1" }],
    options: ["Hardcover"],
    optionLabel: "Edition",
    badge: "",
    description: "A tactile journal for ideas in motion, with prompts to help turn the interesting into the possible.",
    details: ["Cloth-bound hardcover", "160 guided pages", "Includes a lay-flat ribbon marker"],
  },
  {
    id: "orbit-pen",
    name: "Orbit Pen",
    category: "Accessories",
    kind: "pen",
    price: 18,
    color: "#c6d8ad",
    colorName: "Sage",
    colors: [{ name: "Sage", value: "#c6d8ad" }, { name: "Graphite", value: "#777d80" }, { name: "Sand", value: "#d8c6a9" }],
    options: ["Fine", "Medium"],
    optionLabel: "Nib",
    badge: "",
    description: "A balanced, refillable aluminum pen that makes the everyday act of writing feel considered.",
    details: ["Anodized aluminum body", "Smooth black gel refill", "Replaceable cartridge"],
  },
  {
    id: "studio-tote",
    name: "Everyday Carry Tote",
    category: "Accessories",
    kind: "tote",
    price: 36,
    color: "#d8c6a9",
    colorName: "Sand",
    colors: [{ name: "Sand", value: "#d8c6a9" }, { name: "Olive", value: "#aab69d" }],
    options: ["One size"],
    optionLabel: "Fit",
    badge: "",
    description: "A sturdy, roomy carryall for the things you make, read, and bring along for the day.",
    details: ["Durable recycled canvas", "Interior slip pocket", "Reinforced shoulder straps"],
  },
];

const CATEGORIES = ["All", "Apparel", "Footwear", "Tech", "Print", "Accessories"];

const formatPrice = (price) => new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
}).format(price);

function ProductArtwork({ product, color, large = false }) {
  const artworkId = useId().replace(/:/g, "");
  const fill = color || product.color;
  const stroke = product.kind === "laptop" || product.kind === "pen" ? "#858b88" : "#726f68";

  return (
    <div className={`xv-product-art${large ? " xv-product-art-large" : ""}`} style={{ "--product-tone": fill }}>
      <span className="xv-art-orbit xv-art-orbit-one" />
      <span className="xv-art-orbit xv-art-orbit-two" />
      <svg viewBox="0 0 240 190" role="img" aria-label={`${product.name} product illustration`}>
        <defs>
          <linearGradient id={`${artworkId}-art`} x1="0" x2="1" y1="0" y2="1">
            <stop offset="0%" stopColor={fill} />
            <stop offset="100%" stopColor="#9b9b8f" />
          </linearGradient>
          <filter id={`${artworkId}-shadow`} x="-30%" y="-30%" width="160%" height="180%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>
        <ellipse cx="120" cy="158" rx="66" ry="9" fill="#111" opacity=".17" filter={`url(#${artworkId}-shadow)`} />
        {product.kind === "tee" && (
          <path d="M81 42 100 32q20 13 40 0l19 10 28 27-19 18-13-12v69H85V75L72 87 53 69z" fill={`url(#${artworkId}-art)`} stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
        )}
        {product.kind === "hoodie" && (
          <path d="M89 42q5-21 31-21t31 21l17 8 24 28-18 17-13-12v53H79V83L66 95 48 78l24-28zm16-1q5 16 15 16t15-16q-7-12-15-12t-15 12" fill={`url(#${artworkId}-art)`} stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
        )}
        {product.kind === "cap" && (
          <>
            <path d="M53 109q5-44 51-56 44-12 72 26l12 29q-58 20-135 9z" fill={`url(#${artworkId}-art)`} stroke={stroke} strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M54 110q58 10 137-2 12 0 13 9-45 30-133 13-21-5-17-20z" fill={fill} stroke={stroke} strokeWidth="2" />
            <path d="M109 56q-12 20-8 43" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="2" />
          </>
        )}
        {product.kind === "shoe" && (
          <>
            <path d="M53 111q18 5 31-8l20-31q9-13 22-4l22 24q15 16 34 19 16 2 17 20-32 19-111 11-27-3-39-13-10-9 4-18z" fill={`url(#${artworkId}-art)`} stroke={stroke} strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M48 132q53 15 151-2 5 8-2 17-53 20-128 8-20-4-25-13z" fill="#e7e4dc" stroke={stroke} strokeWidth="2" />
            <path d="m105 84 19 7m-26 4 20 7m-29 1 21 8" stroke="#fff" strokeOpacity=".75" strokeWidth="3" strokeLinecap="round" />
          </>
        )}
        {product.kind === "laptop" && (
          <>
            <rect x="61" y="41" width="118" height="81" rx="8" fill="#343a3b" stroke="#747c78" strokeWidth="2.5" />
            <rect x="68" y="48" width="104" height="67" rx="4" fill={`url(#${artworkId}-art)`} />
            <path d="M44 127h152l-12 17H57z" fill="#d2d7d1" stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
            <path d="M104 132h32" stroke="#777" strokeWidth="2" strokeLinecap="round" />
            <path d="M89 83q18-20 36 0t36 0" fill="none" stroke="#fff" strokeOpacity=".65" strokeWidth="3" strokeLinecap="round" />
          </>
        )}
        {product.kind === "book" && (
          <>
            <path d="M65 45q30-10 56 8v100q-27-18-56-7z" fill={`url(#${artworkId}-art)`} stroke={stroke} strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M121 53q27-18 56-8v101q-29-11-56 7z" fill={fill} stroke={stroke} strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M121 54v99" stroke="#fff" strokeOpacity=".7" strokeWidth="2" />
            <path d="M80 71q15-4 26 3m-26 9q15-4 26 3m31-15q15-7 27-3m-27 12q14-7 27-3" stroke="#fff" strokeOpacity=".55" strokeWidth="2" strokeLinecap="round" />
          </>
        )}
        {product.kind === "pen" && (
          <>
            <g transform="rotate(-38 120 96)">
              <rect x="104" y="39" width="32" height="112" rx="15" fill={`url(#${artworkId}-art)`} stroke={stroke} strokeWidth="2.5" />
              <path d="M104 65h32m-32 8h32" stroke="#fff" strokeOpacity=".6" strokeWidth="2" />
              <path d="m104 143 16 22 16-22" fill="#8a8b86" stroke={stroke} strokeWidth="2" strokeLinejoin="round" />
              <path d="M121 165v7" stroke="#4a4b49" strokeWidth="2" strokeLinecap="round" />
            </g>
            <path d="m133 49 15-15q8-8 8 2l-15 16" fill="none" stroke="#818580" strokeWidth="3" strokeLinecap="round" />
          </>
        )}
        {product.kind === "tote" && (
          <>
            <path d="M75 66h90l10 81q-50 13-110 0z" fill={`url(#${artworkId}-art)`} stroke={stroke} strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M93 70V55q0-24 27-24t27 24v15" fill="none" stroke={stroke} strokeWidth="8" strokeLinecap="round" />
            <path d="M93 70V55q0-20 27-20t27 20v15" fill="none" stroke={fill} strokeWidth="4" strokeLinecap="round" />
          </>
        )}
        <circle cx="181" cy="54" r="13" fill="#f3f6e8" opacity=".8" />
        <path d="M176 54h10m-5-5v10" stroke="#79963c" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
      <span className="xv-art-caption">XEEVIA · GOODS FOR WHAT'S NEXT</span>
    </div>
  );
}

function CustomDropdown({ value, options, onChange, ariaLabel, className = "" }) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const optionRefs = useRef([]);
  const menuId = useId();
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));
  const selectedOption = options[selectedIndex];

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  useEffect(() => {
    if (open) optionRefs.current[activeIndex]?.focus();
  }, [open, activeIndex]);

  const openMenu = (index = selectedIndex) => {
    setActiveIndex(index);
    setOpen(true);
  };

  const selectOption = (option) => {
    onChange(option.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleMenuKeyDown = (event) => {
    let nextIndex = activeIndex;
    if (event.key === "ArrowDown") nextIndex = (activeIndex + 1) % options.length;
    else if (event.key === "ArrowUp") nextIndex = (activeIndex - 1 + options.length) % options.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = options.length - 1;
    else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    } else {
      return;
    }

    event.preventDefault();
    setActiveIndex(nextIndex);
    optionRefs.current[nextIndex]?.focus();
  };

  return (
    <div className={`xv-dropdown ${className}`} ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="xv-dropdown-trigger"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            openMenu(event.key === "ArrowUp" ? options.length - 1 : selectedIndex);
          }
        }}
      >
        <span>{selectedOption?.label}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div
          id={menuId}
          className="xv-dropdown-menu"
          role="listbox"
          aria-label={ariaLabel}
          onKeyDown={handleMenuKeyDown}
        >
          {options.map((option, index) => (
            <button
              key={option.value}
              ref={(element) => { optionRefs.current[index] = element; }}
              type="button"
              className={`xv-dropdown-option${value === option.value ? " selected" : ""}`}
              role="option"
              aria-selected={value === option.value}
              tabIndex={activeIndex === index ? 0 : -1}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => selectOption(option)}
            >
              <span className="xv-dropdown-option-copy">
                <span>{option.label}</span>
                {option.detail && <small>{option.detail}</small>}
              </span>
              {value === option.value && <Check size={14} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function ProductModal({ product, mode, onClose, onAdd }) {
  const [selectedColor, setSelectedColor] = useState(product.colors[0]);
  const [selectedOption, setSelectedOption] = useState(product.options[0]);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const handleAdd = () => {
    onAdd({ product, color: selectedColor, option: selectedOption, quantity });
    setAdded(true);
  };

  return (
    <div className="xv-dialog-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="xv-product-dialog" role="dialog" aria-modal="true" aria-labelledby="xv-dialog-title">
        <button className="xv-dialog-close" type="button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button>
        <div className="xv-dialog-art"><ProductArtwork product={product} color={selectedColor.value} large /></div>
        <div className="xv-dialog-copy">
          <div className="xv-eyebrow">{mode === "buy" ? `${product.category} · ${product.name}` : product.category}</div>
          <h2 id="xv-dialog-title">{mode === "buy" ? "Make it yours." : product.name}</h2>
          <div className="xv-dialog-price">{formatPrice(product.price)} <span>USD · preview</span></div>
          <p className="xv-dialog-description">{product.description}</p>
          <span className="xv-field-label">Color · {selectedColor.name}</span>
          <div className="xv-color-options" role="group" aria-label="Choose a color">
            {product.colors.map((color) => (
              <button
                key={color.name}
                type="button"
                className={`xv-color-swatch${selectedColor.name === color.name ? " selected" : ""}`}
                style={{ "--swatch": color.value }}
                aria-label={color.name}
                aria-pressed={selectedColor.name === color.name}
                onClick={() => setSelectedColor(color)}
              />
            ))}
          </div>
          <span className="xv-field-label">{product.optionLabel}</span>
          <CustomDropdown
            className="xv-product-dropdown"
            ariaLabel={product.optionLabel}
            value={selectedOption}
            options={product.options.map((option) => ({ value: option, label: option }))}
            onChange={setSelectedOption}
          />
          {mode === "details" && (
            <ul className="xv-product-details">
              {product.details.map((detail) => <li key={detail}><Check size={14} />{detail}</li>)}
            </ul>
          )}
          {mode === "buy" && (
            <div className="xv-quantity-row">
              <span className="xv-field-label">Quantity</span>
              <div className="xv-quantity-control">
                <button type="button" aria-label="Decrease quantity" disabled={quantity <= 1} onClick={() => setQuantity((value) => Math.max(1, value - 1))}><Minus size={14} /></button>
                <span aria-live="polite">{quantity}</span>
                <button type="button" aria-label="Increase quantity" onClick={() => setQuantity((value) => value + 1)}><Plus size={14} /></button>
              </div>
            </div>
          )}
          {added ? (
            <div className="xv-added-state" role="status"><Check size={16} /> Added to your bag. Checkout is coming soon.</div>
          ) : (
            <button type="button" className="xv-primary-button" onClick={handleAdd}>
              <ShoppingBag size={16} /> Add to bag · {formatPrice(product.price * quantity)}
            </button>
          )}
          <p className="xv-preview-note">Store preview · prices are indicative · checkout and shipping are not yet available.</p>
        </div>
      </section>
    </div>
  );
}

function CartModal({ items, onClose, onChangeQuantity, onRemove }) {
  const itemCount = items.reduce((total, item) => total + item.quantity, 0);
  const subtotal = items.reduce((total, item) => total + item.product.price * item.quantity, 0);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className="xv-dialog-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="xv-cart-dialog" role="dialog" aria-modal="true" aria-labelledby="xv-cart-title">
        <div className="xv-cart-heading">
          <div><div className="xv-eyebrow">YOUR EDIT</div><h2 id="xv-cart-title">Shopping bag <span>{itemCount}</span></h2></div>
          <button className="xv-dialog-close" type="button" aria-label="Close bag" onClick={onClose}><X size={18} /></button>
        </div>
        {items.length ? (
          <>
            <div className="xv-cart-items">
              {items.map((item) => (
                <article className="xv-cart-item" key={`${item.product.id}-${item.color.name}-${item.option}`}>
                  <div className="xv-cart-art"><ProductArtwork product={item.product} color={item.color.value} /></div>
                  <div className="xv-cart-item-copy">
                    <strong>{item.product.name}</strong>
                    <span>{item.color.name} · {item.option}</span>
                    <div className="xv-cart-item-bottom">
                      <div className="xv-quantity-control">
                        <button type="button" aria-label={`Decrease ${item.product.name} quantity`} disabled={item.quantity <= 1} onClick={() => onChangeQuantity(item, item.quantity - 1)}><Minus size={13} /></button>
                        <span>{item.quantity}</span>
                        <button type="button" aria-label={`Increase ${item.product.name} quantity`} onClick={() => onChangeQuantity(item, item.quantity + 1)}><Plus size={13} /></button>
                      </div>
                      <strong>{formatPrice(item.product.price * item.quantity)}</strong>
                    </div>
                    <button className="xv-remove-item" type="button" onClick={() => onRemove(item)}>Remove</button>
                  </div>
                </article>
              ))}
            </div>
            <div className="xv-cart-summary"><span>Subtotal · USD</span><strong>{formatPrice(subtotal)}</strong></div>
            <button className="xv-primary-button" type="button" disabled title="Checkout is not connected yet">Checkout coming soon <ArrowRight size={16} /></button>
            <p className="xv-preview-note">This is a store preview. Your bag is saved only for this visit; checkout and shipping are not yet available.</p>
          </>
        ) : (
          <div className="xv-empty-bag"><ShoppingBag size={27} /><h3>Your bag is taking a breather.</h3><p>Find something that feels like you.</p><button className="xv-secondary-button" type="button" onClick={onClose}>Explore the collection</button></div>
        )}
      </section>
    </div>
  );
}

export default function MerchandiseShop({ onBack, onClose }) {
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("featured");
  const [activeProduct, setActiveProduct] = useState(null);
  const [dialogMode, setDialogMode] = useState(null);
  const [showBag, setShowBag] = useState(false);
  const [cart, setCart] = useState([]);

  const visibleProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const products = PRODUCTS.filter((product) => (
      (category === "All" || product.category === category)
      && (!normalizedQuery || `${product.name} ${product.category} ${product.description}`.toLowerCase().includes(normalizedQuery))
    ));
    if (sort === "low") return products.sort((a, b) => a.price - b.price);
    if (sort === "high") return products.sort((a, b) => b.price - a.price);
    return products;
  }, [category, query, sort]);

  const openProduct = (product, mode) => {
    setActiveProduct(product);
    setDialogMode(mode);
  };

  const addToBag = ({ product, color, option, quantity }) => {
    setCart((items) => {
      const existing = items.find((item) => item.product.id === product.id && item.color.name === color.name && item.option === option);
      if (existing) {
        return items.map((item) => item === existing ? { ...item, quantity: item.quantity + quantity } : item);
      }
      return [...items, { product, color, option, quantity }];
    });
  };

  const changeCartQuantity = (target, quantity) => {
    setCart((items) => items.map((item) => (
      item.product.id === target.product.id && item.color.name === target.color.name && item.option === target.option
        ? { ...item, quantity }
        : item
    )));
  };

  const removeFromCart = (target) => {
    setCart((items) => items.filter((item) => !(
      item.product.id === target.product.id && item.color.name === target.color.name && item.option === target.option
    )));
  };

  const cartCount = cart.reduce((total, item) => total + item.quantity, 0);

  return (
    <div className="xv-shop-overlay">
      <div className="xv-shop-shell">
        <header className="xv-shop-header">
          <button type="button" className="xv-back-button" onClick={onBack}><ArrowLeft size={16} /> <span>Services</span></button>
          <div className="xv-shop-wordmark" aria-label="Xeevia Goods">
            <span className="xv-wordmark-symbol">x</span><span>XEEVIA <i>GOODS</i></span>
          </div>
          <div className="xv-header-actions">
            <button type="button" className="xv-bag-button" onClick={() => setShowBag(true)} aria-label={`Open shopping bag, ${cartCount} items`}>
              <ShoppingBag size={17} /><span>Bag</span><b>{cartCount}</b>
            </button>
            <button type="button" className="xv-shop-close" aria-label="Close merchandise" onClick={onClose}><X size={18} /></button>
          </div>
        </header>

        <main className="xv-shop-content" id="xeevia-goods">
          <section className="xv-shop-hero">
            <div className="xv-hero-copy">
              <div className="xv-hero-kicker">
                <Sparkles size={13} /> THE XEEVIA GOODS EDITION 01
                <span className="xv-preview-label">PREVIEW COLLECTION</span>
              </div>
              <h1>Made for <span>what’s next.</span></h1>
              <p>Everyday essentials for people building a more connected world. Considered forms, unmistakably Xeevia.</p>
              <div className="xv-hero-promise"><span><Check size={13} /> Designed with intention</span><span><Check size={13} /> Made to move with you</span></div>
            </div>
            <div className="xv-hero-art" aria-hidden="true">
              <div className="xv-hero-orb" />
              <span className="xv-hero-sticker">THE<br />NEXT<br />IS NOW</span>
              <div className="xv-hero-garment"><ProductArtwork product={PRODUCTS[0]} large /></div>
              <span className="xv-hero-edition">01 / 08<br />XEEVIA STUDIO</span>
            </div>
            <div className="xv-hero-index">01 — 08</div>
          </section>

          <section className="xv-shop-section" aria-label="Shop Xeevia merchandise">
            <div className="xv-shop-section-head">
              <div><div className="xv-eyebrow">THE FIRST DROP</div><h2>Objects with a point of view.</h2><p>A small collection for your everyday orbit.</p></div>
              <div className="xv-shop-assurance"><Truck size={15} /><span>SHOWCASE MODE<br /><b>Checkout not live</b></span></div>
            </div>
            <div className="xv-showcase-note" role="note">
              <span>01 / PREVIEW</span>
              <p>This is a concept collection. Product details and prices are illustrative; checkout and fulfillment are not available yet.</p>
            </div>
            <div className="xv-shop-toolbar">
              <div className="xv-category-list" role="group" aria-label="Filter by category">
                {CATEGORIES.map((item) => (
                  <button type="button" key={item} className={`xv-category-chip${category === item ? " active" : ""}`} aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>
                ))}
              </div>
              <div className="xv-mobile-filters" aria-label="Shop filters">
                <div className="xv-mobile-filter-field">
                  <span>Shop by</span>
                  <CustomDropdown
                    className="xv-category-dropdown"
                    ariaLabel="Filter by category"
                    value={category}
                    options={CATEGORIES.map((item) => ({
                      value: item,
                      label: item === "All" ? "All pieces" : item,
                      detail: item === "All"
                        ? `${PRODUCTS.length} products`
                        : `${PRODUCTS.filter((product) => product.category === item).length} ${PRODUCTS.filter((product) => product.category === item).length === 1 ? "product" : "products"}`,
                    }))}
                    onChange={setCategory}
                  />
                </div>
                <div className="xv-mobile-filter-field">
                  <span>Sort by</span>
                  <CustomDropdown
                    className="xv-mobile-sort-dropdown"
                    ariaLabel="Sort products"
                    value={sort}
                    options={[
                      { value: "featured", label: "Featured" },
                      { value: "low", label: "Price: low to high" },
                      { value: "high", label: "Price: high to low" },
                    ]}
                    onChange={setSort}
                  />
                </div>
              </div>
              <label className="xv-shop-search"><Search size={15} /><input type="search" aria-label="Search merchandise" placeholder="Find your thing" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
              <CustomDropdown
                  className="xv-sort-select xv-sort-desktop"
                  ariaLabel="Sort products"
                  value={sort}
                  options={[
                    { value: "featured", label: "Featured" },
                    { value: "low", label: "Price: low to high" },
                    { value: "high", label: "Price: high to low" },
                  ]}
                  onChange={setSort}
                />
            </div>
            <div className="xv-product-count">{visibleProducts.length} PIECES <span>·</span> DESIGNED TO GO WITH YOU</div>
            {visibleProducts.length ? (
              <div className="xv-product-grid">
                {visibleProducts.map((product, index) => (
                  <article className="xv-product-card" key={product.id} style={{ "--card-index": index }}>
                    <button type="button" className="xv-product-image-button" onClick={() => openProduct(product, "details")} aria-label={`View details for ${product.name}`}>
                      <ProductArtwork product={product} />
                      {product.badge && <span className="xv-product-badge">{product.badge}</span>}
                      <span className="xv-product-view">Explore <ArrowRight size={14} /></span>
                    </button>
                    <div className="xv-product-meta"><span>{product.category.toUpperCase()}</span><span>{product.colors.length} COLORS</span></div>
                    <div className="xv-product-title-row"><h3>{product.name}</h3><strong>{formatPrice(product.price)}</strong></div>
                    <p className="xv-product-blurb">{product.description}</p>
                    <div className="xv-product-actions">
                      <button type="button" className="xv-buy-button" onClick={() => openProduct(product, "buy")}>Choose options <ArrowRight size={14} /></button>
                      <button type="button" className="xv-details-button" onClick={() => openProduct(product, "details")}>Details</button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="xv-no-products"><Search size={22} /><strong>Nothing in this orbit just yet.</strong><span>Try another search or category.</span></div>
            )}
          </section>

          <footer className="xv-shop-footer"><span>GOOD THINGS, MADE WITH INTENTION.</span><span>Store preview · Checkout is being prepared.</span></footer>
        </main>
      </div>

      {activeProduct && dialogMode && (
        <ProductModal
          key={`${activeProduct.id}-${dialogMode}`}
          product={activeProduct}
          mode={dialogMode}
          onClose={() => { setActiveProduct(null); setDialogMode(null); }}
          onAdd={addToBag}
        />
      )}
      {showBag && (
        <CartModal
          items={cart}
          onClose={() => setShowBag(false)}
          onChangeQuantity={changeCartQuantity}
          onRemove={removeFromCart}
        />
      )}
    </div>
  );
}
