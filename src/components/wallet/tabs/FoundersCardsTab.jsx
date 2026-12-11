import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  ChevronRight,
  Coins,
  Crown,
  CreditCard,
  Gem,
  LoaderCircle,
  Zap,
  ShieldCheck,
  WalletCards,
  X,
} from "lucide-react";
import { foundersCardService } from "../../../services/foundersCardService";
import {
  createPaystackTransaction,
  requestCardanoPayment,
  requestSolanaPayment,
  requestWalletPayment,
  verifyWeb3Payment,
} from "../../../services/auth/paymentService";

const TIER_ORDER = ["Silver", "Gold", "Diamond", "VIP"];
const SUPPLY_PAGE_SIZE = 24;
const DIAMOND_COLORS = {
  Sapphire: "#315c80",
  Emerald: "#28684f",
  Ruby: "#873e55",
  Amethyst: "#5b4b83",
};

const TIER_SKINS = {
  Silver: {
    accent: "#52616a",
    glow: "rgba(208,220,226,.24)",
    highlight: "rgba(255,255,255,.72)",
    text: "#202a30",
    backdrop: "#b9c2c6",
  },
  Gold: {
    accent: "#6d5424",
    glow: "rgba(229,190,103,.24)",
    highlight: "rgba(255,246,218,.78)",
    text: "#352710",
    backdrop: "#c5a45f",
  },
  Diamond: {
    accent: "#91cfdf",
    glow: "rgba(108,186,211,.3)",
    highlight: "rgba(226,249,255,.84)",
    text: "#f7fbff",
    backdrop: DIAMOND_COLORS.Sapphire,
  },
  VIP: {
    accent: "#d8bd79",
    glow: "rgba(88,174,197,.24)",
    highlight: "rgba(137,207,222,.78)",
    text: "#f7f3e8",
    backdrop: "#080d12",
  },
};

const EVM_NETWORKS = {
  polygon: {
    label: "Polygon",
    chainId: 137,
    tokens: {
      USDC: { address: "0x2791Bca1f2de4661ed88a30c99a7a9449aa84174", decimals: 6 },
      USDT: { address: "0xc2132d05d31c914a87c6611c10748aeb04b58e8f", decimals: 6 },
    },
  },
  base: {
    label: "Base",
    chainId: 8453,
    tokens: {
      USDC: { address: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", decimals: 6 },
      USDT: { address: "0xfde4c96c8593536e31f229ea8f37b2ada2699bb2", decimals: 6 },
    },
  },
  arbitrum: {
    label: "Arbitrum",
    chainId: 42161,
    tokens: {
      USDC: { address: "0xaf88d065e77c8cc2239327c5edb3a432268e5831", decimals: 6 },
      USDT: { address: "0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9", decimals: 6 },
    },
  },
  optimism: {
    label: "Optimism",
    chainId: 10,
    tokens: {
      USDC: { address: "0x0b2c639c533813f4aa9d7837caf62653d097ff85", decimals: 6 },
      USDT: { address: "0x94b008aa00579c1307b0ef2c499ad98a8ce58e58", decimals: 6 },
    },
  },
  ethereum: {
    label: "Ethereum",
    chainId: 1,
    tokens: {
      USDC: { address: "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48", decimals: 6 },
      USDT: { address: "0xdac17f958d2ee523a2206206994597c13d831ec7", decimals: 6 },
    },
  },
  bnb: {
    label: "BNB Smart Chain",
    chainId: 56,
    tokens: {
      USDC: { address: "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d", decimals: 18 },
      USDT: { address: "0x55d398326f99059ff775485246999027b3197955", decimals: 18 },
    },
  },
  avalanche: {
    label: "Avalanche",
    chainId: 43114,
    tokens: {
      USDC: { address: "0xb97ef9ef8734c71904d8002f8b6bc66dd9c48a6e", decimals: 6 },
      USDT: { address: "0x9702230a8ea53601f5cd2dc00fdbc13d4df4a8c7", decimals: 6 },
    },
  },
  zksync: {
    label: "zkSync Era",
    chainId: 324,
    tokens: {
      USDC: { address: "0x3355df6d4c9c3035724fd0e3914de96a5a83aaf4", decimals: 6 },
      USDT: { address: "0x493257fd37edb34451f62edf8d2a0c418852ba4c", decimals: 6 },
    },
  },
  fantom: {
    label: "Fantom",
    chainId: 250,
    tokens: {
      USDC: { address: "0x04068da6c83afcfa0e13ba15a6696662335d5b75", decimals: 6 },
      USDT: { address: "0x049d68029688eabf473097a2fc38ef61633a3c7a", decimals: 6 },
    },
  },
};

const CRYPTO_NETWORKS = {
  EVM: Object.entries(EVM_NETWORKS).map(([id, network]) => ({ id, name: network.label })),
  SOLANA: [{ id: "solana", name: "Solana" }],
  CARDANO: [{ id: "cardano", name: "Cardano" }],
};

const CRYPTO_ASSETS = {
  EVM: ["USDC", "USDT"],
  SOLANA: ["USDC", "USDT"],
  CARDANO: ["ADA"],
};

function formatPrice(tier) {
  if (!tier?.price_currency) return "Price not confirmed";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: tier.price_currency,
    minimumFractionDigits: 2,
  }).format(Number(tier.list_price));
}

function getTierSkin(tier) {
  return TIER_SKINS[tier] || TIER_SKINS.Silver;
}

function XeeviaCrest({ className }) {
  return <img className={className} src="/xeevia-crest.png" alt="" aria-hidden="true" />;
}

function FoundersCardPreview({ tier, serial, serialDisplay, status, diamondColor, onClick, selected = false }) {
  const skin = getTierSkin(tier);
  const diamondDelay = Number.isInteger(Number(serial)) ? -(((Number(serial) - 1) % 4) * 4.5) : "0s";
  const content = (
    <>
      <span className="fc-preview-brand">XEEVIA · FOUNDERS</span>
      {tier === "Diamond" && (
        <span className="fc-preview-edition">RARE STONE · FOUR COLORS</span>
      )}
      {tier === "VIP" && (
        <span className="fc-preview-watermark vip" aria-hidden="true"><Crown /></span>
      )}
      {tier === "Diamond" && (
        <span className="fc-preview-watermark diamond" aria-hidden="true"><Gem /></span>
      )}
      <span className="fc-preview-crest"><XeeviaCrest /></span>
      <span className="fc-preview-tier">{tier}</span>
      <span className="fc-preview-serial">{serialDisplay}</span>
      {status === "owned" && <span className="fc-preview-status">ISSUED</span>}
      {status === "reserved" && <span className="fc-preview-status">RESERVED</span>}
      {status === "pending" && <span className="fc-preview-status">PENDING</span>}
    </>
  );
  const className = `fc-preview ${status || "available"}${selected ? " selected" : ""}`;
  const accessibleName = `${tier} card ${serialDisplay}, ${status || "available"}`;
  const style = {
    "--fc-accent": skin.accent,
    "--fc-glow": skin.glow,
    "--fc-highlight": skin.highlight,
    "--fc-text": skin.text,
    "--fc-backdrop": skin.backdrop,
    ...(tier === "Diamond" && {
      "--fc-diamond-delay": typeof diamondDelay === "number" ? `${diamondDelay}s` : diamondDelay,
      ...(DIAMOND_COLORS[diamondColor] && { "--fc-diamond-color": DIAMOND_COLORS[diamondColor] }),
    }),
  };

  if (!onClick) {
    return (
      <div className={className} data-tier={tier.toLowerCase()} role="img" aria-label={accessibleName} style={style}>
        {content}
      </div>
    );
  }

  return (
    <button
      type="button"
      className={className}
      data-tier={tier.toLowerCase()}
      onClick={onClick}
      title={`${tier} ${serialDisplay} · ${status || "available"}`}
      aria-label={accessibleName}
      style={style}
    >
      {content}
    </button>
  );
}

function AssetRow({ tier, cards, onClick }) {
  const skin = getTierSkin(tier);
  return (
    <button type="button" className="fc-asset-row" onClick={onClick} style={{ "--fc-accent": skin.accent }}>
      <span className="fc-asset-icon fc-founder-crest"><XeeviaCrest /></span>
      <span className="fc-asset-copy">
        <strong>Xeevia Founders · {tier}</strong>
        <small>{cards.length} individually numbered {cards.length === 1 ? "card" : "cards"}</small>
      </span>
      <span className="fc-asset-balance">{cards.length}</span>
      <ChevronRight size={17} className="fc-muted-icon" />
    </button>
  );
}

function WalletBalanceAsset({ icon: Icon, label, amount, unit, accent }) {
  return (
    <div className="fc-asset-row fc-balance-row" style={{ "--fc-accent": accent }}>
      <span className="fc-asset-icon"><Icon size={19} /></span>
      <span className="fc-asset-copy"><strong>{label}</strong></span>
      <span className="fc-asset-balance">{Number(amount || 0).toLocaleString(undefined, { maximumFractionDigits: 4 })} {unit}</span>
    </div>
  );
}

export default function FoundersCardsTab({ setActiveTab, initialScreen = "collection", balance }) {
  const [catalog, setCatalog] = useState({ tiers: [], cards: [] });
  const [ownedCards, setOwnedCards] = useState([]);
  const [screen, setScreen] = useState(initialScreen);
  const [selectedTier, setSelectedTier] = useState(null);
  const [selectedCard, setSelectedCard] = useState(null);
  const [purchasePanelOpen, setPurchasePanelOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [supplyPage, setSupplyPage] = useState(0);
  const [provider, setProvider] = useState("paystack");
  const [chainType, setChainType] = useState("EVM");
  const [chain, setChain] = useState("polygon");
  const [asset, setAsset] = useState("USDC");
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [liveUpdateError, setLiveUpdateError] = useState("");
  const [notice, setNotice] = useState("");
  const [orderId, setOrderId] = useState("");
  const [pendingCrypto, setPendingCrypto] = useState(null);
  const reloadSequence = useRef(0);
  const buyButtonRef = useRef(null);
  const buyDialogRef = useRef(null);

  useEffect(() => {
    if (!purchasePanelOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    const trigger = buyButtonRef.current;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setPurchasePanelOpen(false);
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = [...(buyDialogRef.current?.querySelectorAll(
        'button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])',
      ) || [])];
      if (!focusable.length) {
        event.preventDefault();
        buyDialogRef.current?.focus();
      } else if (event.shiftKey && document.activeElement === focusable[0]) {
        event.preventDefault();
        focusable[focusable.length - 1].focus();
      } else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) {
        event.preventDefault();
        focusable[0].focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    buyDialogRef.current?.querySelector(".fc-buy-close")?.focus();
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      trigger?.focus();
    };
  }, [purchasePanelOpen]);

  useEffect(() => {
    setPurchasePanelOpen(false);
  }, [screen, selectedTier]);

  const reload = useCallback(async (showLoading = false) => {
    const sequence = ++reloadSequence.current;
    if (showLoading) {
      setLoading(true);
      setError("");
    }
    try {
      const [nextCatalog, nextOwned] = await Promise.all([
        foundersCardService.getCatalog(),
        foundersCardService.getMyCards(),
      ]);
      if (sequence !== reloadSequence.current) return;
      setCatalog(nextCatalog || { tiers: [], cards: [] });
      setOwnedCards(Array.isArray(nextOwned) ? nextOwned : []);
    } catch (loadError) {
      if (sequence === reloadSequence.current) {
        setError(loadError.message || "Could not load founders cards.");
      }
    } finally {
      if (sequence === reloadSequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload(true);
  }, [reload]);

  useEffect(() => {
    const unsubscribe = foundersCardService.subscribeToCatalogUpdates(
      () => reload(),
      (status) => {
        if (status === "SUBSCRIBED") {
          setLiveUpdateError("");
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setLiveUpdateError("Live collection updates are unavailable. Refresh to check the latest prices and sales.");
        }
      },
    );
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") reload();
    };
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      unsubscribe();
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [reload]);

  useEffect(() => {
    setSelectedTier(null);
    setScreen(initialScreen);
  }, [initialScreen]);

  useEffect(() => {
    const callbackOrderId = new URLSearchParams(window.location.search).get("founders_order_id");
    if (callbackOrderId) setOrderId(callbackOrderId);
  }, []);

  useEffect(() => {
    if (!orderId) return undefined;
    let active = true;
    let timer;
    let attempts = 0;
    const check = async () => {
      try {
        const order = await foundersCardService.getOrder(orderId);
        if (!active) return;
        if (order.status === "paid") {
          setNotice("Payment confirmed. Your founders card is now in your wallet.");
          setOrderId("");
          setPendingCrypto(null);
          await reload();
          return;
        }
        if (order.status === "expired" || order.status === "cancelled") {
          setNotice("This card reservation expired and no card was issued. If you already paid, contact support with your order or transaction reference.");
          setOrderId("");
          return;
        }
      } catch (loadError) {
        if (active) setError(loadError.message || "Could not check the purchase status.");
      }
      attempts += 1;
      if (active && attempts < 30) timer = window.setTimeout(check, 4000);
    };
    check();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [orderId, reload]);

  const tier = useMemo(
    () => (catalog.tiers || []).find((item) => item.tier === selectedTier) || null,
    [catalog.tiers, selectedTier],
  );
  const tierCards = useMemo(
    () => (catalog.cards || [])
      .filter((card) => card.tier === selectedTier)
      .sort((left, right) => Number(left.serial) - Number(right.serial)),
    [catalog.cards, selectedTier],
  );
  const ownedInTier = useMemo(
    () => ownedCards.filter((card) => card.tier === selectedTier),
    [ownedCards, selectedTier],
  );
  const firstAvailable = tierCards.find((card) => card.status === "available");
  const totalSupply = (catalog.tiers || []).reduce((total, item) => total + Number(item.supply || 0), 0);
  const registryReady = totalSupply > 0 && (catalog.cards || []).length === totalSupply;
  const tierSupply = Number(tier?.supply || 0);
  const supplyCards = useMemo(
    () => registryReady
      ? tierCards
      : Array.from({ length: tierSupply }, (_, index) => ({
        tier: selectedTier,
        serial: index + 1,
        supply: tierSupply,
        serial_display: `#${String(index + 1).padStart(6, "0")}/${String(tierSupply).padStart(4, "0")}`,
        status: "pending",
      })),
    [registryReady, selectedTier, tierCards, tierSupply],
  );
  const supplyPageCount = Math.max(1, Math.ceil(supplyCards.length / SUPPLY_PAGE_SIZE));
  const visibleSupplyCards = supplyCards.slice(
    supplyPage * SUPPLY_PAGE_SIZE,
    (supplyPage + 1) * SUPPLY_PAGE_SIZE,
  );
  const purchaseLimit = Math.min(Number(tier?.max_per_user || 0), Number(tier?.available || 0));
  const canPurchase = Boolean(
    registryReady &&
    tier?.sale_enabled &&
    tier?.price_currency === "USD" &&
    firstAvailable &&
    Number.isInteger(quantity) &&
    quantity > 0 &&
    quantity <= purchaseLimit,
  );

  const openMarketplaceTier = (tierName) => {
    setSelectedTier(tierName);
    setSupplyPage(0);
    setQuantity(1);
    setProvider("paystack");
    setPendingCrypto(null);
    setScreen("market-tier");
  };

  const changeCryptoFamily = (nextType) => {
    setChainType(nextType);
    setChain(CRYPTO_NETWORKS[nextType][0].id);
    setAsset(CRYPTO_ASSETS[nextType][0]);
  };

  const startPurchase = async () => {
    if (!canPurchase) return;
    setProcessing(true);
    setError("");
    setNotice("");
    try {
      const order = await foundersCardService.reservePurchase(selectedTier, quantity, provider);
      setOrderId(order.order_id);
      if (provider === "paystack") {
        const result = await createPaystackTransaction({ foundersOrderId: order.order_id });
        if (result.already_completed) {
          setNotice("This purchase has already been completed.");
          await reload();
          return;
        }
        if (!result.authorization_url) throw new Error("Paystack did not return a checkout link.");
        window.location.assign(result.authorization_url);
        return;
      }

      const onStep = (step) => setNotice(step.message);
      let result;
      if (chainType === "EVM") {
        const selectedNetwork = EVM_NETWORKS[chain];
        const selectedToken = selectedNetwork?.tokens[asset];
        if (!selectedNetwork || !selectedToken) {
          throw new Error("Choose a supported EVM network and stablecoin.");
        }
        result = await requestWalletPayment({
          foundersOrderId: order.order_id,
          amountUSD: Number(order.total_price),
          chainId: selectedNetwork.chainId,
          chainName: chain,
          tokenAddress: selectedToken.address,
          tokenDecimals: selectedToken.decimals,
          onStep,
        });
      } else if (chainType === "SOLANA") {
        result = await requestSolanaPayment({
          foundersOrderId: order.order_id,
          amountUSD: Number(order.total_price),
          tokenSymbol: asset,
          onStep,
        });
      } else {
        result = await requestCardanoPayment({
          foundersOrderId: order.order_id,
          amountUSD: Number(order.total_price),
          onStep,
        });
      }

      if (result.pending) {
        setPendingCrypto({
          chainType: result.chainType || chainType,
          chainName: result.chainName || chain,
          orderId: order.order_id,
          txHash: result.txHash,
          senderWallet: result.senderWallet,
          cryptoQuoteId: result.cryptoQuoteId,
        });
        setNotice(result.message || "Transaction submitted. Waiting for network confirmation.");
      } else if (result.refundRequired) {
        setNotice(result.message || "Payment was verified after the reservation expired. Contact support with the transaction hash for a manual refund.");
        setOrderId("");
        setPendingCrypto(null);
      } else if (result.success) {
        setNotice("Crypto payment confirmed. Your founders card is now in your wallet.");
        setOrderId("");
        setPendingCrypto(null);
        await reload();
      }
    } catch (purchaseError) {
      setError(purchaseError.message || "Could not start this purchase.");
    } finally {
      setProcessing(false);
    }
  };

  const retryCryptoVerification = async () => {
    if (!pendingCrypto) return;
    setProcessing(true);
    setError("");
    try {
      const result = await verifyWeb3Payment({
        chainType: pendingCrypto.chainType,
        chain: pendingCrypto.chainName,
        txHash: pendingCrypto.txHash,
        claimedSenderWallet: pendingCrypto.senderWallet,
        foundersOrderId: pendingCrypto.orderId,
        cryptoQuoteId: pendingCrypto.cryptoQuoteId,
      });
      if (result.status === "success" || result.status === "already_processed") {
        setNotice("Crypto payment confirmed. Your founders card is now in your wallet.");
        setPendingCrypto(null);
        setOrderId("");
        await reload();
      } else if (result.status === "refund_required") {
        setNotice(result.message || "Payment was verified after the reservation expired. Contact support with the transaction hash for a manual refund.");
        setPendingCrypto(null);
        setOrderId("");
      } else {
        setNotice(result.message || "The transaction is still awaiting confirmation.");
      }
    } catch (verifyError) {
      setError(verifyError.message || "Could not verify the crypto transaction.");
    } finally {
      setProcessing(false);
    }
  };

  const transferSelectedCard = async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setProcessing(true);
    setError("");
    setNotice("");
    try {
      await foundersCardService.transferCard(selectedCard.id, formData.get("recipient"));
      setNotice("Card transferred to the Xeevia account.");
      setSelectedCard(null);
      setScreen("asset");
      await reload();
    } catch (transferError) {
      setError(transferError.message || "Could not transfer this card.");
    } finally {
      setProcessing(false);
    }
  };

  const goBack = () => {
    setError("");
    setNotice("");
    if (screen === "detail") {
      setSelectedCard(null);
      setScreen("asset");
    } else if (screen === "market-tier" || screen === "asset") {
      setSelectedTier(null);
      setScreen(screen === "asset" ? "collection" : "marketplace");
    } else if (screen === "marketplace") {
      setScreen("collection");
    } else {
      setActiveTab("overview");
    }
  };

  const headerTitle = screen === "detail"
    ? "Card details"
    : screen === "market-tier"
      ? `${selectedTier} Collection`
      : screen === "asset"
        ? `Your ${selectedTier || ""} Cards`
        : screen === "marketplace"
          ? "Collections"
          : "Assets";

  return (
    <main className={`fc-page fc-page-mobile-fullscreen${screen === "market-tier" ? " fc-market-tier-page" : ""}`}>
      <style>{`
        .fc-page{box-sizing:border-box;display:flex;min-height:100%;height:100%;flex-direction:column;overflow-y:auto;padding:clamp(10px,1.5vw,16px);padding-bottom:calc(clamp(10px,1.5vw,16px) + env(safe-area-inset-bottom, 0px));background:radial-gradient(ellipse at 92% 0%,rgba(198,255,0,.09),transparent 36%),#07080a;color:#f5f7f1;container-type:inline-size}
        .fc-market-tier-page{min-height:0;overflow:hidden}
        .fc-market-tier-panel{display:flex;flex:1;min-height:0;flex-direction:column}
        .fc-market-tier-page .fc-supply-gallery{display:flex;flex:1;min-height:0;flex-direction:column}
        .fc-market-tier-page .fc-supply-grid{flex:1;min-height:0;max-height:none}
        .fc-market-tier-page .fc-buy-open{flex:0 0 auto;min-height:42px}
        .fc-top{display:flex;align-items:center;gap:8px;margin-bottom:12px;min-width:0}
        .fc-back{display:inline-flex;align-items:center;gap:7px;min-height:38px;padding:0 12px;border:1px solid rgba(255,255,255,.2);border-radius:10px;background:rgba(255,255,255,.055);color:#f0f3ed;font:inherit;font-weight:750;cursor:pointer;transition:background .18s,border-color .18s,color .18s}
        .fc-back:hover:not(:disabled){border-color:rgba(255,255,255,.38);background:rgba(255,255,255,.1);color:#fff}.fc-back:focus-visible,.fc-action:focus-visible,.fc-tier-card:focus-visible,.fc-payment-option:focus-visible{outline:2px solid #d5ff60;outline-offset:2px}
        .fc-head-copy{flex:1;min-width:0}.fc-head-copy h1{margin:0;font-size:clamp(21px,3vw,30px);letter-spacing:-.04em}
        .fc-action{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:40px;padding:0 13px;border:1px solid rgba(198,255,0,.48);border-radius:10px;background:linear-gradient(135deg,rgba(198,255,0,.16),rgba(198,255,0,.07));color:#e1ff80;font:inherit;font-weight:800;cursor:pointer;white-space:nowrap;transition:background .18s,border-color .18s,transform .18s}
        .fc-action:hover:not(:disabled){border-color:rgba(213,255,96,.72);background:rgba(198,255,0,.18);transform:translateY(-1px)}
        .fc-action:disabled{opacity:1;border-color:rgba(213,255,96,.34);background:rgba(198,255,0,.09);color:#d5ff60;cursor:not-allowed}
        .fc-panel{min-width:0;padding:clamp(11px,1.3vw,15px);border:1px solid rgba(255,255,255,.15);border-radius:16px;background:linear-gradient(145deg,rgba(255,255,255,.045),rgba(255,255,255,.018));box-shadow:0 18px 70px rgba(0,0,0,.22),inset 0 1px 0 rgba(255,255,255,.035)}
        .fc-panel+.fc-panel{margin-top:10px}.fc-panel-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}.fc-panel-head h2{margin:0;font-size:16px;color:#f7f9f4}.fc-muted{color:rgba(255,255,255,.7);font-size:12px}
        .fc-tier-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:10px}.fc-tier-card{position:relative;isolation:isolate;overflow:hidden;min-width:0;padding:13px;border:1px solid color-mix(in srgb,var(--fc-highlight) 70%,var(--fc-accent));border-radius:15px;background:var(--fc-backdrop);color:var(--fc-text);text-align:left;cursor:pointer;box-shadow:inset 0 1px 0 rgba(255,255,255,.52),inset 0 -2px 0 rgba(0,0,0,.2),0 5px 14px rgba(0,0,0,.22);transition:transform .18s,border-color .18s,box-shadow .18s}
        .fc-tier-card:before{content:"";position:absolute;z-index:0;inset:5px;pointer-events:none;border:1px solid color-mix(in srgb,var(--fc-highlight) 42%,transparent);border-radius:10px;box-shadow:inset 0 1px 0 rgba(255,255,255,.22)}
        .fc-tier-card>*{position:relative;z-index:1}.fc-tier-card:hover{transform:translateY(-2px);border-color:var(--fc-highlight);box-shadow:inset 0 1px 0 rgba(255,255,255,.62),inset 0 -2px 0 rgba(0,0,0,.2),0 9px 20px var(--fc-glow)}.fc-tier-card h3{margin:0 0 5px;font-size:16px}.fc-tier-card .fc-muted{color:color-mix(in srgb,var(--fc-text) 72%,transparent)}.fc-tier-price{font-size:19px;font-weight:850;color:var(--fc-text)}.fc-tier-count{display:flex;justify-content:space-between;gap:8px;margin-top:12px;color:color-mix(in srgb,var(--fc-text) 82%,transparent);font-size:11px}
        .fc-tier-card[data-tier="diamond"],.fc-preview[data-tier="diamond"]:not(.owned){animation:fc-diamond-spectrum 18s ease-in-out infinite;animation-delay:var(--fc-diamond-delay,0s)}
        .fc-tier-card[data-tier="vip"],.fc-preview[data-tier="vip"]{border-color:rgba(216,189,121,.86);box-shadow:inset 0 1px 0 rgba(255,255,255,.12),inset 0 -2px 0 rgba(0,0,0,.78),0 7px 20px rgba(0,0,0,.48)}
        .fc-tier-card[data-tier="vip"]:before,.fc-preview[data-tier="vip"]:before{border-color:rgba(104,177,194,.58);box-shadow:inset 0 1px 0 rgba(255,255,255,.12)}
        .fc-tier-card[data-tier="vip"] h3,.fc-tier-card[data-tier="vip"] .fc-tier-price,.fc-tier-card[data-tier="vip"] .fc-tier-count,.fc-preview[data-tier="vip"] .fc-preview-tier{color:#ead59b}
        .fc-tier-card[data-tier="vip"] .fc-muted{color:rgba(239,246,247,.7)}
        .fc-tier-card[data-tier="vip"] .fc-tier-crest,.fc-preview[data-tier="vip"] .fc-preview-crest{border-color:rgba(125,194,209,.82);background:#030609}
        .fc-tier-crest{position:relative;display:grid;width:36px;height:36px;place-items:center;overflow:hidden;border:1px solid color-mix(in srgb,var(--fc-highlight) 64%,var(--fc-accent));border-radius:50%;background:#030609;box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 0 0 2px rgba(0,0,0,.16)}.fc-tier-crest img{position:absolute;left:50%;top:50%;display:block;width:54px;height:54px;max-width:none;object-fit:cover;object-position:center;transform:translate(-50%,-50%)}
        .fc-progress{position:relative;isolation:isolate;box-sizing:border-box;height:7px;margin-top:8px;overflow:hidden;border:1px solid rgba(255,255,255,.13);border-radius:20px;background:#141714;box-shadow:inset 0 1px 2px rgba(0,0,0,.7)}
        .fc-progress span{position:relative;z-index:1;display:block;height:100%;border-radius:20px;background:var(--fc-accent);box-shadow:0 0 9px color-mix(in srgb,var(--fc-accent) 72%,transparent);transform-origin:left;animation:fc-progress-fill .9s cubic-bezier(.2,.8,.2,1) both;transition:width 1s cubic-bezier(.2,.8,.2,1)}
        .fc-progress:after{content:"";position:absolute;z-index:2;top:0;bottom:0;left:0;width:25%;border-radius:20px;background:var(--fc-highlight);box-shadow:0 0 8px var(--fc-highlight);opacity:.82;pointer-events:none;animation:fc-progress-scan 3.2s ease-in-out infinite}
        .fc-tier-card[data-tier="vip"] .fc-progress{border-color:rgba(216,189,121,.3);background:#101112}
        .fc-tier-card[data-tier="diamond"] .fc-progress{border-color:rgba(226,249,255,.34)}
        @keyframes fc-progress-fill{from{transform:scaleX(0)}to{transform:scaleX(1)}}
        @keyframes fc-progress-scan{0%{transform:translateX(-110%);opacity:0}18%{opacity:.82}82%{opacity:.82}100%{transform:translateX(450%);opacity:0}}
        .fc-asset-row{display:flex;align-items:center;gap:11px;width:100%;min-width:0;padding:11px 12px;border:1px solid rgba(255,255,255,.085);border-radius:12px;background:rgba(255,255,255,.025);color:inherit;text-align:left;cursor:pointer}
        .fc-asset-row+.fc-asset-row{margin-top:7px}.fc-asset-row:hover{border-color:color-mix(in srgb,var(--fc-accent) 38%,transparent);background:rgba(255,255,255,.045)}
        .fc-asset-icon{position:relative;display:grid;place-items:center;width:40px;height:40px;overflow:hidden;border-radius:12px;background:color-mix(in srgb,var(--fc-accent) 15%,transparent);color:var(--fc-accent)}.fc-asset-icon.fc-founder-crest{border:1px solid color-mix(in srgb,var(--fc-accent) 54%,transparent);border-radius:50%;background:#030609;box-shadow:inset 0 1px 0 rgba(255,255,255,.16)}.fc-asset-icon img{position:absolute;left:50%;top:50%;display:block;width:58px;height:58px;max-width:none;object-fit:cover;object-position:center;transform:translate(-50%,-50%)}
        .fc-asset-copy{display:grid;gap:3px;flex:1;min-width:0}.fc-asset-copy strong{font-size:13px;overflow-wrap:anywhere}.fc-asset-copy small{color:rgba(255,255,255,.52);font-size:11px}.fc-asset-balance{color:var(--fc-accent);font-size:15px;font-weight:850;font-variant-numeric:tabular-nums;text-align:right;overflow-wrap:anywhere}
        .fc-muted-icon{color:rgba(255,255,255,.38);flex-shrink:0}.fc-assets-list{display:grid;gap:7px}.fc-balance-row{cursor:default}.fc-wallet-assets{display:grid;gap:7px}.fc-empty-assets{margin:0;padding:12px;border:1px dashed rgba(255,255,255,.12);border-radius:11px;color:rgba(255,255,255,.58);font-size:12px;overflow-wrap:anywhere}
        .fc-market-hero{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:14px;margin-bottom:12px;border:1px solid rgba(198,255,0,.15);border-radius:14px;background:linear-gradient(125deg,rgba(198,255,0,.08),rgba(255,255,255,.015) 62%)}
        .fc-market-hero h2{margin:0;font-size:17px}.fc-market-stat{text-align:right;white-space:nowrap}.fc-market-stat strong{display:block;color:#d5ff60;font-size:22px}.fc-market-stat span{color:rgba(255,255,255,.5);font-size:10px;letter-spacing:.08em}
        .fc-supply-gallery{min-width:0}.fc-supply-toolbar,.fc-supply-pagination{display:flex;align-items:center;justify-content:space-between;gap:8px;color:rgba(255,255,255,.62);font-size:11px}
        .fc-supply-toolbar{margin:0 2px 8px;font-variant-numeric:tabular-nums}.fc-supply-pagination{margin-top:9px}
        .fc-supply-pagination .fc-back{min-height:32px;padding:0 9px;font-size:11px}.fc-supply-pagination .fc-back:disabled{opacity:.35;cursor:not-allowed}
        .fc-supply-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));align-content:start;gap:9px;max-height:48vh;overflow:auto;padding:2px}
        .fc-preview{box-sizing:border-box;position:relative;isolation:isolate;display:flex;width:100%;min-width:0;min-height:118px;flex-direction:column;justify-content:space-between;aspect-ratio:1.58;padding:12px;overflow:hidden;border:1px solid color-mix(in srgb,var(--fc-highlight) 72%,var(--fc-accent));border-radius:13px;background:var(--fc-backdrop);color:var(--fc-text);text-align:left;font:inherit;box-shadow:inset 0 1px 0 rgba(255,255,255,.58),inset 0 -2px 0 rgba(0,0,0,.2),0 5px 12px rgba(0,0,0,.2);transition:transform .2s ease,border-color .2s ease,box-shadow .2s ease}
        .fc-preview:before{content:"";position:absolute;z-index:2;inset:5px;pointer-events:none;border:1px solid color-mix(in srgb,var(--fc-highlight) 48%,transparent);border-radius:9px;box-shadow:inset 0 1px 0 rgba(255,255,255,.34)}
        .fc-preview>span{z-index:1}
        .fc-preview.available{cursor:pointer}.fc-preview.available:hover,.fc-preview.selected{transform:translateY(-2px);border-color:var(--fc-highlight);box-shadow:inset 0 1px 0 rgba(255,255,255,.68),inset 0 -1px 0 rgba(0,0,0,.22),0 0 0 1px color-mix(in srgb,var(--fc-accent) 32%,transparent),0 9px 18px var(--fc-glow)}
        .fc-preview.reserved,.fc-preview.owned{filter:saturate(.78);opacity:.76}.fc-preview.pending{opacity:.9}.fc-preview-brand{position:relative;font-size:8px;font-weight:900;letter-spacing:.16em;color:var(--fc-text)}
        .fc-preview[data-tier="diamond"].owned{background:var(--fc-diamond-color,var(--fc-backdrop));color:#f7fbff;filter:none;opacity:1}
        .fc-preview[data-tier="vip"]{border-color:#b99c52;box-shadow:0 0 0 1px rgba(10,12,13,.9),0 0 0 2px rgba(185,156,82,.35),inset 0 1px 0 rgba(255,255,255,.1),inset 0 -2px 0 rgba(0,0,0,.78),0 7px 20px rgba(0,0,0,.48)}
        .fc-preview[data-tier="vip"].available{border-color:var(--fc-highlight);box-shadow:inset 0 1px 0 rgba(255,255,255,.68),inset 0 -1px 0 rgba(0,0,0,.22),0 0 0 1px color-mix(in srgb,var(--fc-accent) 32%,transparent),0 9px 18px var(--fc-glow)}
        .fc-preview[data-tier="vip"]:before{inset:6px;border-color:rgba(104,177,194,.58);border-radius:7px;box-shadow:inset 0 1px 0 rgba(255,255,255,.1)}
        .fc-preview[data-tier="vip"] .fc-preview-brand,.fc-preview[data-tier="vip"] .fc-preview-tier{color:#ead59b;text-shadow:none}
        .fc-preview[data-tier="vip"] .fc-preview-tier{font-size:17px;letter-spacing:.16em}
        .fc-preview[data-tier="vip"] .fc-preview-serial{border-color:rgba(216,189,121,.58);background:rgba(216,189,121,.1);color:#f0d992;text-shadow:none}
        .fc-preview[data-tier="diamond"] .fc-preview-brand,.fc-preview[data-tier="diamond"] .fc-preview-tier{color:#f7fbff;text-shadow:0 1px 8px rgba(0,0,0,.35)}
        .fc-preview-edition{position:relative;z-index:1;margin-top:-5px;font-size:7px;font-weight:850;letter-spacing:.12em;color:rgba(255,255,255,.78)}
        .fc-preview[data-tier="vip"] .fc-preview-edition{color:#82c3d0}
        .fc-preview[data-tier="diamond"] .fc-preview-edition{color:rgba(255,255,255,.84)}
        .fc-preview-watermark{position:absolute!important;right:47px;bottom:9px;z-index:0!important;display:grid;place-items:center;width:42px;height:42px;opacity:.3;pointer-events:none}
        .fc-preview-watermark svg{width:100%;height:100%;stroke-width:1.2}
        .fc-preview-watermark.vip{color:#d8bd79;opacity:.34}
        .fc-preview-watermark.diamond{color:#e8faff;opacity:.45}
        @keyframes fc-diamond-spectrum{0%,100%{background-color:#315c80;border-color:#95d8e6}25%{background-color:#28684f;border-color:#a6e2bb}50%{background-color:#873e55;border-color:#f0a8ba}75%{background-color:#5b4b83;border-color:#c5b6fa}}
        .fc-preview-crest{position:absolute;right:13px;top:31%;display:grid;width:42px;height:42px;place-items:center;overflow:hidden;border:1px solid color-mix(in srgb,var(--fc-highlight) 64%,var(--fc-accent));border-radius:50%;background:#030609;box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 0 0 2px rgba(0,0,0,.16),0 2px 5px rgba(0,0,0,.12)}
        .fc-preview-crest img{position:absolute;left:50%;top:50%;display:block;width:62px;height:62px;max-width:none;object-fit:cover;object-position:center;transform:translate(-50%,-50%)}
        .fc-preview-tier{position:relative;margin-top:auto;font-size:15px;font-weight:950;letter-spacing:.09em;text-transform:uppercase;color:var(--fc-text);text-shadow:0 1px 0 rgba(255,255,255,.22)}
        .fc-preview-brand{font-size:9px;letter-spacing:.13em;text-shadow:0 1px 0 rgba(255,255,255,.24)}
        .fc-preview-serial{position:relative;align-self:flex-start;margin-top:5px;padding:4px 7px;border:1px solid color-mix(in srgb,var(--fc-text) 30%,transparent);border-radius:4px;background:color-mix(in srgb,var(--fc-text) 11%,transparent);font:750 10px ui-monospace,monospace;letter-spacing:.05em;color:var(--fc-text);font-variant-numeric:tabular-nums;text-shadow:0 1px 0 rgba(255,255,255,.16)}
        .fc-preview-status{position:absolute;right:11px;bottom:11px;padding:4px 7px;border:1px solid color-mix(in srgb,var(--fc-text) 32%,transparent);border-radius:4px;background:color-mix(in srgb,var(--fc-text) 12%,transparent);font-size:8px;font-weight:900;letter-spacing:.11em;color:var(--fc-text)}
        @media(prefers-reduced-motion:reduce){.fc-preview,.fc-tier-card{transition:none;animation:none!important}.fc-progress:after,.fc-progress span{animation:none!important;transition:none!important;transform:none}}
        .fc-buy-controls{align-self:start;display:grid;gap:8px;min-width:0;padding:12px;border:1px solid #323a30;border-radius:13px;background:#111410}
        .fc-buy-open,.fc-buy-controls>.fc-action{width:fit-content;min-width:min(100%,190px);max-width:100%;justify-self:center;border-radius:999px;min-height:46px;padding:0 22px;background:linear-gradient(135deg,#a3e635 0%,#7ec510 100%);color:#0c1800;box-shadow:0 4px 20px rgba(163,230,53,.2)}
        .fc-buy-open{margin:12px auto 0}
        .fc-buy-open:hover:not(:disabled),.fc-buy-controls>.fc-action:hover:not(:disabled){border-color:rgba(213,255,96,.86);background:linear-gradient(135deg,#b7f54b 0%,#8dd31a 100%);box-shadow:0 8px 28px rgba(163,230,53,.35)}
        .fc-buy-controls>.fc-back{width:fit-content;max-width:100%;justify-self:center}
        .fc-buy-backdrop{position:fixed;inset:0;z-index:110000;display:grid;place-items:center;overflow-y:auto;padding:16px;background:rgba(3,5,4,.9)}
        .fc-buy-dialog{width:min(100%,480px);max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);overflow-y:auto;border:1px solid #4b5a3a;border-radius:16px;background:#0b0d0b;box-shadow:0 24px 80px rgba(0,0,0,.72)}
        .fc-buy-dialog:focus{outline:none}
        .fc-buy-title{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:14px}.fc-buy-title>div{display:flex;align-items:center;justify-content:space-between;gap:8px;flex:1;min-width:0}.fc-buy-title span{padding:4px 8px;border:1px solid rgba(244,199,103,.28);border-radius:7px;background:rgba(244,199,103,.07);color:#f7d985;font-size:12px;font-weight:750;font-variant-numeric:tabular-nums;white-space:nowrap}
        .fc-buy-close{display:grid;place-items:center;flex:0 0 34px;width:34px;height:34px;border:1px solid rgba(255,255,255,.14);border-radius:9px;background:rgba(255,255,255,.05);color:#e5e7eb;cursor:pointer}
        .fc-buy-close:hover{border-color:rgba(255,255,255,.3);background:rgba(255,255,255,.1)}
        .fc-buy-close:focus-visible{outline:2px solid #d5ff60;outline-offset:2px}
        .fc-buy-controls label{display:grid;gap:5px;color:rgba(255,255,255,.8);font-size:12px;font-weight:750}
        .fc-buy-controls input,.fc-buy-controls select,.fc-transfer-form input{width:100%;min-height:40px;padding:0 11px;border:1px solid rgba(255,255,255,.2);border-radius:9px;background:#0b0c0e;color:#f5f7f1;font:inherit}
        .fc-crypto-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;min-width:0}
        .fc-crypto-grid label:last-child{grid-column:1/-1}
        .fc-buy-controls input:focus,.fc-buy-controls select:focus,.fc-transfer-form input:focus{outline:2px solid rgba(213,255,96,.7);outline-offset:1px;border-color:#d5ff60}
        .fc-payment-methods{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
        .fc-payment-option{position:relative;display:grid;align-content:space-between;gap:8px;min-width:0;min-height:92px;padding:10px;border:1px solid #3b4239;border-radius:12px;background:#151813;color:#e5e9e1;text-align:left;cursor:pointer;font:inherit;transition:border-color .18s,background .18s}
        .fc-payment-option:hover{border-color:#69755e;background:#1b2019}
        .fc-payment-option.active{border:2px solid #c6ff00;padding:9px;background:#202915;color:#f0ffd0}
        .fc-payment-option.crypto.active{border:2px solid #2dd4bf;padding:9px;background:#142522;color:#ccfbf1}
        .fc-payment-top,.fc-payment-main,.fc-payment-foot{display:flex;align-items:center;justify-content:space-between;gap:8px}
        .fc-payment-eyebrow{color:#b4beb0;font:700 8px/1.3 ui-monospace,monospace;letter-spacing:.1em}
        .fc-payment-status{padding:4px 7px;border:1px solid #53613b;border-radius:7px;background:#222c17;color:#d5ff60;font:700 8px/1 ui-monospace,monospace;white-space:nowrap}
        .fc-payment-option.crypto .fc-payment-status{border-color:#285c52;background:#17312c;color:#5eead4}
        .fc-payment-main{justify-content:flex-start}.fc-payment-main>svg{flex:none;color:#bef264}.fc-payment-option.crypto .fc-payment-main>svg{color:#5eead4}
        .fc-payment-copy{display:grid;gap:2px;min-width:0}.fc-payment-copy strong{font-size:13px;color:#f7f9f4}.fc-payment-copy small{color:rgba(255,255,255,.68);font-size:10px;overflow-wrap:anywhere}
        .fc-payment-foot{justify-content:flex-start;min-height:12px;padding-top:5px;border-top:1px solid rgba(255,255,255,.1);color:rgba(255,255,255,.55);font-size:9px;font-weight:750}
        .fc-payment-option.active .fc-payment-foot{color:#d5ff60}.fc-payment-option.crypto.active .fc-payment-foot{color:#5eead4}
        .fc-buy-total{display:flex;justify-content:space-between;align-items:center;gap:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,.14);font-size:12px;color:rgba(255,255,255,.8)}
        .fc-buy-total strong{font-size:18px;color:#d5ff60}.fc-note{margin:0;color:rgba(255,255,255,.66);font-size:10px;line-height:1.35;overflow-wrap:anywhere}
        .fc-status{margin:0 0 12px;padding:11px 13px;border:1px solid rgba(198,255,0,.2);border-radius:10px;background:rgba(198,255,0,.055);color:#d5ff60;font-size:12px}
        .fc-error{margin:0 0 12px;padding:11px 13px;border:1px solid rgba(248,113,113,.24);border-radius:10px;background:rgba(248,113,113,.06);color:#fca5a5;font-size:12px}
        .fc-owned-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,210px),1fr));gap:10px}
        .fc-owned-card{position:relative;overflow:hidden;cursor:pointer}
        .fc-card-detail{max-width:740px;margin:0 auto}.fc-detail-preview{max-width:520px;margin:0 auto 18px}
        .fc-detail-meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr));gap:8px}
        .fc-detail-item{min-width:0;padding:10px;border:1px solid rgba(255,255,255,.08);border-radius:11px;background:rgba(255,255,255,.02)}
        .fc-detail-item small{display:block;color:rgba(255,255,255,.4);font-size:10px;text-transform:uppercase;letter-spacing:.1em}.fc-detail-item strong{display:block;margin-top:6px;font-size:13px;overflow-wrap:anywhere}
        .fc-transfer-form{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;margin-top:12px}.fc-inline-error{padding:10px;color:#fca5a5;font-size:12px}.fc-asset-loading{height:56px;border-radius:12px;background:rgba(255,255,255,.035);animation:fc-pulse 1.4s infinite}
        .fc-spin{animation:fc-spin .9s linear infinite}@keyframes fc-spin{to{transform:rotate(360deg)}}
        @keyframes fc-pulse{50%{opacity:.45}}@container (max-width:680px){.fc-top{flex-wrap:wrap}.fc-head-copy{flex:1 1 160px}.fc-top>.fc-action{margin-left:auto}.fc-supply-grid{grid-template-columns:repeat(2,minmax(0,1fr));max-height:36vh}.fc-market-tier-page .fc-supply-grid{max-height:none}.fc-market-hero{align-items:flex-start}.fc-transfer-form{grid-template-columns:minmax(0,1fr)}}
        @media(max-width:520px){.fc-buy-backdrop{align-items:end;padding:10px}.fc-buy-dialog{max-height:calc(100vh - 20px);max-height:calc(100dvh - 20px);border-radius:16px}.fc-buy-controls{padding:11px}}
        @media(max-width:520px){.fc-market-hero{flex-direction:column}.fc-market-stat{text-align:left}}
        @media(max-width:768px){.fc-page-mobile-fullscreen{position:fixed;top:var(--wv-top-offset,0px);right:0;bottom:var(--wv-bottom-offset,56px);left:0;z-index:10000;width:auto;height:auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:calc(env(safe-area-inset-top,0px) + 10px) 10px calc(env(safe-area-inset-bottom,0px) + 10px)}.fc-market-tier-page.fc-page-mobile-fullscreen{overflow:hidden}.fc-page-mobile-fullscreen.fc-market-tier-page .fc-supply-grid{grid-template-columns:repeat(2,minmax(0,1fr));max-height:none}}
        @media(min-width:769px){.fc-market-tier-page .fc-preview{min-height:clamp(120px,16vh,210px)}}
        @media(max-width:380px){.fc-page{padding-left:9px;padding-right:9px}.fc-panel{padding:10px}.fc-payment-methods{gap:6px}.fc-payment-option{padding:8px;min-height:88px}.fc-payment-eyebrow{font-size:7px}}
      `}</style>

      <header className="fc-top">
        <button type="button" className="fc-back" onClick={goBack} aria-label="Go back">
          <ArrowLeft size={16} />{screen === "collection" ? "Wallet" : "Back"}
        </button>
        <div className="fc-head-copy">
          <h1>{headerTitle}</h1>
        </div>
        {(screen === "collection" || screen === "asset") && (
          <button type="button" className="fc-action" onClick={() => setScreen("marketplace")}>
            <WalletCards size={16} />Collections
          </button>
        )}
      </header>

      {error && !purchasePanelOpen && <div className="fc-error" role="alert">{error}</div>}
      {liveUpdateError && <div className="fc-error" role="status">{liveUpdateError}</div>}
      {notice && !purchasePanelOpen && <div className="fc-status" role="status">{notice}</div>}

      {loading ? (
        <section className="fc-panel" aria-label="Loading collection"><LoaderCircle className="fc-spin" size={20} /></section>
      ) : error && !(catalog.tiers || []).length ? (
        <section className="fc-panel">
          <div className="fc-panel-head"><h2>Collections unavailable</h2></div>
          <button type="button" className="fc-action" onClick={reload}>Try again</button>
        </section>
      ) : screen === "collection" ? (
        <>
          <section className="fc-panel">
            <div className="fc-panel-head"><h2>Balances</h2></div>
            <div className="fc-wallet-assets">
              <WalletBalanceAsset icon={Coins} label="Xeevia Token" amount={balance?.tokens} unit="XEV" accent="#a3e635" />
              <WalletBalanceAsset icon={Zap} label="Engagement Points" amount={balance?.points} unit="EP" accent="#22d3ee" />
            </div>
          </section>
          <section className="fc-panel">
            <div className="fc-panel-head"><h2>Founders Cards</h2><span className="fc-muted">{ownedCards.length.toLocaleString()} owned</span></div>
            {ownedCards.length > 0 ? (
              <div className="fc-assets-list">
                {TIER_ORDER.map((name) => {
                  const cards = ownedCards.filter((card) => card.tier === name);
                  return cards.length ? <AssetRow key={name} tier={name} cards={cards} onClick={() => { setSelectedTier(name); setScreen("asset"); }} /> : null;
                })}
              </div>
            ) : <button type="button" className="fc-action" onClick={() => setScreen("marketplace")}>Browse collections</button>}
          </section>
        </>
      ) : screen === "marketplace" ? (
        <>
          <div className="fc-market-hero">
            <div><h2>Xeevia Founders</h2></div>
            <div className="fc-market-stat"><strong>{totalSupply.toLocaleString()}</strong><span>FIXED SUPPLY</span></div>
          </div>
          <section className="fc-panel">
            <div className="fc-panel-head"><h2>Choose a series</h2>{!registryReady && <span className="fc-muted">Inventory setup pending</span>}</div>
            <TierGrid tiers={catalog.tiers || []} registryReady={registryReady} onSelect={openMarketplaceTier} />
          </section>
        </>
      ) : screen === "market-tier" ? (
        <>
          <section className="fc-panel fc-market-tier-panel">
            <div className="fc-panel-head">
              <div><h2>{selectedTier} · {Number(tier?.supply || 0).toLocaleString()}</h2><span className="fc-muted">Next: {!registryReady ? "Pending" : firstAvailable?.serial_display || "Sold out"}</span></div>
              <span className="fc-muted">{registryReady ? `${Number(tier?.available || 0).toLocaleString()} available` : "Preview only"}</span>
            </div>
            <div className="fc-supply-gallery">
              <div className="fc-supply-toolbar">
                <span>{registryReady ? "Serials" : "Serial preview"}</span>
                <span>{supplyCards.length ? `${supplyPage * SUPPLY_PAGE_SIZE + 1}–${Math.min((supplyPage + 1) * SUPPLY_PAGE_SIZE, supplyCards.length)} / ${supplyCards.length.toLocaleString()}` : "No cards"}</span>
              </div>
              <div className="fc-supply-grid" aria-label={`${selectedTier} card supply`}>
              {visibleSupplyCards.map((card) => (
                <FoundersCardPreview
                  key={`${card.tier}-${card.serial}`}
                  tier={card.tier}
                  serial={card.serial}
                  serialDisplay={card.serial_display}
                  status={card.status}
                  diamondColor={card.diamond_color}
                />
              ))}
              </div>
              {supplyPageCount > 1 && (
                <div className="fc-supply-pagination" aria-label="Supply pages">
                  <button type="button" className="fc-back" aria-label="Previous supply page" disabled={supplyPage === 0} onClick={() => setSupplyPage((page) => page - 1)}>
                    <ArrowLeft size={14} />Previous
                  </button>
                  <span>Page {supplyPage + 1} of {supplyPageCount}</span>
                  <button type="button" className="fc-back" aria-label="Next supply page" disabled={supplyPage + 1 >= supplyPageCount} onClick={() => setSupplyPage((page) => page + 1)}>
                    Next<ArrowRight size={14} />
                  </button>
                </div>
              )}
            </div>
            <button
              ref={buyButtonRef}
              type="button"
              className="fc-action fc-buy-open"
              aria-haspopup="dialog"
              aria-expanded={purchasePanelOpen}
              aria-label={`Open purchase options for ${selectedTier} card`}
              onClick={() => { setError(""); setPurchasePanelOpen(true); }}
            >
              <WalletCards size={16} />Buy this card
            </button>
          </section>
          {purchasePanelOpen && createPortal(
            <div
              className="fc-buy-backdrop"
              onClick={(event) => {
                if (event.target === event.currentTarget) setPurchasePanelOpen(false);
              }}
            >
              <section
                ref={buyDialogRef}
                className="fc-buy-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="fc-buy-dialog-title"
                tabIndex={-1}
              >
                <div className="fc-buy-controls">
                  <div className="fc-buy-title">
                    <div><strong id="fc-buy-dialog-title">{selectedTier} Founders Card</strong><span>{formatPrice(tier)}</span></div>
                    <button type="button" className="fc-buy-close" aria-label="Close purchase options" onClick={() => setPurchasePanelOpen(false)}>
                      <X size={17} />
                    </button>
                  </div>
                  {error && <div className="fc-error" role="alert">{error}</div>}
                  {notice && <div className="fc-status" role="status">{notice}</div>}
                  <label>Quantity
                    <input type="number" min="1" max={Math.max(1, Math.min(Number(tier?.max_per_user || 1), Number(tier?.available || 0)))} value={quantity} onChange={(event) => setQuantity(Math.max(1, Number(event.target.value) || 1))} />
                  </label>
                  <div className="fc-payment-methods" role="radiogroup" aria-label="Payment method">
                    <button type="button" role="radio" aria-label="Fiat, local currency, Paystack in NGN" aria-checked={provider === "paystack"} className={`fc-payment-option${provider === "paystack" ? " active" : ""}`} onClick={() => setProvider("paystack")}>
                      <span className="fc-payment-top"><span className="fc-payment-eyebrow">LOCAL CURRENCY</span><span className="fc-payment-status">NGN</span></span>
                      <span className="fc-payment-main"><CreditCard size={18} /><span className="fc-payment-copy"><strong>Fiat</strong><small>Paystack · NGN</small></span></span>
                      <span className="fc-payment-foot">{provider === "paystack" ? "Selected" : "Choose fiat"}</span>
                    </button>
                    <button type="button" role="radio" aria-label="Crypto, on-chain, EVM, Solana, and Cardano" aria-checked={provider === "web3"} className={`fc-payment-option crypto${provider === "web3" ? " active" : ""}`} onClick={() => setProvider("web3")}>
                      <span className="fc-payment-top"><span className="fc-payment-eyebrow">CRYPTO · WEB3</span><span className="fc-payment-status">ON-CHAIN</span></span>
                      <span className="fc-payment-main"><Coins size={18} /><span className="fc-payment-copy"><strong>Crypto</strong><small>USDC · USDT · ADA</small></span></span>
                      <span className="fc-payment-foot">{provider === "web3" ? "Selected" : "Choose crypto"}</span>
                    </button>
                  </div>
                  {provider === "web3" && (
                    <>
                      <div className="fc-crypto-grid">
                        <label>Network family
                          <select value={chainType} onChange={(event) => changeCryptoFamily(event.target.value)}>
                            <option value="EVM">EVM networks</option>
                            <option value="SOLANA">Solana</option>
                            <option value="CARDANO">Cardano</option>
                          </select>
                        </label>
                        <label>Network
                          <select value={chain} onChange={(event) => setChain(event.target.value)}>
                            {CRYPTO_NETWORKS[chainType].map((network) => (
                              <option key={network.id} value={network.id}>{network.name}</option>
                            ))}
                          </select>
                        </label>
                        <label>Asset
                          <select value={asset} onChange={(event) => setAsset(event.target.value)}>
                            {CRYPTO_ASSETS[chainType].map((assetOption) => (
                              <option key={assetOption} value={assetOption}>{assetOption}</option>
                            ))}
                          </select>
                        </label>
                      </div>
                      <p className="fc-note">
                        {chainType === "CARDANO"
                          ? "ADA is priced from a server quote locked for ten minutes."
                          : "Pay from a verified wallet linked to your Xeevia account."}
                      </p>
                    </>
                  )}
                  <div className="fc-buy-total"><span>Total · USD</span><strong>{tier?.price_currency === "USD" ? `$${(Number(tier?.list_price || 0) * quantity).toFixed(2)}` : "—"}</strong></div>
                  <button
                    type="button"
                    className="fc-action"
                    disabled={processing || !canPurchase}
                    onClick={startPurchase}
                  >
                    {processing ? <LoaderCircle size={15} className="fc-spin" /> : <WalletCards size={16} />}
                    {processing ? "Processing…" : !registryReady ? "Inventory pending" : !tier?.price_currency ? "Price not set" : !tier?.sale_enabled ? "Sales paused" : !firstAvailable ? "Sold out" : "Reserve & pay"}
                  </button>
                  {pendingCrypto && (
                    <button type="button" className="fc-back" disabled={processing} onClick={retryCryptoVerification}>
                      <ShieldCheck size={15} />Verify transaction
                    </button>
                  )}
                  <span className="fc-note">Max {tier?.max_per_user || 1} per account · issued after payment clears.</span>
                </div>
              </section>
            </div>,
            document.body,
          )}
        </>
      ) : screen === "asset" ? (
        <section className="fc-panel">
          <div className="fc-panel-head"><h2>{selectedTier} assets</h2><span className="fc-muted">{ownedInTier.length} owned</span></div>
          {ownedInTier.length ? (
            <div className="fc-owned-grid">
              {ownedInTier.map((card) => (
                <div key={card.id} className="fc-owned-card" onClick={() => { setSelectedCard(card); setScreen("detail"); }} role="button" tabIndex={0} onKeyDown={(event) => event.key === "Enter" && (setSelectedCard(card), setScreen("detail"))}>
                  <FoundersCardPreview tier={card.tier} serial={card.serial} serialDisplay={card.serial_display} status="owned" diamondColor={card.diamond_color} />
                </div>
              ))}
            </div>
          ) : <p className="fc-empty-assets">You do not own a {selectedTier} card yet.</p>}
        </section>
      ) : screen === "detail" && selectedCard ? (
        <section className="fc-panel fc-card-detail">
          <div className="fc-detail-preview"><FoundersCardPreview tier={selectedCard.tier} serial={selectedCard.serial} serialDisplay={selectedCard.serial_display} status="owned" diamondColor={selectedCard.diamond_color} /></div>
          <div className="fc-detail-meta">
            <div className="fc-detail-item"><small>Series</small><strong>{selectedCard.tier}</strong></div>
            <div className="fc-detail-item"><small>Serial</small><strong>{selectedCard.serial_display}</strong></div>
            <div className="fc-detail-item"><small>Card code</small><strong>{selectedCard.card_code}</strong></div>
            <div className="fc-detail-item"><small>Issued</small><strong>{selectedCard.issued_at ? new Date(selectedCard.issued_at).toLocaleDateString() : "—"}</strong></div>
          </div>
          <div className="fc-status" style={{ marginTop: 14, marginBottom: 0 }}><BadgeCheck size={14} style={{ verticalAlign: "middle", marginRight: 6 }} />Xeevia wallet ownership · no blockchain token has been minted.</div>
          {selectedCard.transfers_enabled && (
            <form className="fc-transfer-form" onSubmit={transferSelectedCard}>
              <input name="recipient" aria-label="Recipient Xeevia username" placeholder="Recipient Xeevia username" required />
              <button type="submit" className="fc-action" disabled={processing}>{processing ? "Transferring…" : "Transfer card"}</button>
            </form>
          )}
          {!selectedCard.transfers_enabled && <p className="fc-note" style={{ marginTop: 14 }}>Transfers are currently disabled for this tier.</p>}
          <p className="fc-note" style={{ marginTop: 14 }}>Card artwork is currently represented by the collection preview.</p>
        </section>
      ) : null}
    </main>
  );
}

function TierGrid({ tiers, registryReady, onSelect }) {
  return (
    <div className="fc-tier-grid">
      {TIER_ORDER.map((name) => {
        const tier = tiers.find((item) => item.tier === name);
        if (!tier) return null;
        const skin = getTierSkin(name);
        const soldPercent = registryReady && tier.supply
          ? Math.round((Number(tier.owned || 0) / Number(tier.supply)) * 100)
          : null;
        return (
          <button key={name} type="button" className="fc-tier-card" data-tier={name.toLowerCase()} onClick={() => onSelect(name)} style={{ "--fc-accent": skin.accent, "--fc-glow": skin.glow, "--fc-highlight": skin.highlight, "--fc-text": skin.text, "--fc-backdrop": skin.backdrop }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div><h3>{name}</h3><span className="fc-muted">{Number(tier.supply).toLocaleString()} total</span></div>
              <span className="fc-tier-crest"><XeeviaCrest className="fc-crest-image" /></span>
            </div>
            <div className="fc-tier-price">{formatPrice(tier)}</div>
            <div className="fc-tier-count">
              <span>{registryReady ? `${Number(tier.available || 0).toLocaleString()} available` : "Registry pending"}</span>
              <span>{registryReady ? `${soldPercent}% issued` : `${Number(tier.supply).toLocaleString()} total`}</span>
            </div>
            {registryReady && (
              <div
                className="fc-progress"
                role="progressbar"
                aria-label={`${name} cards issued`}
                aria-valuemin={0}
                aria-valuemax={Number(tier.supply)}
                aria-valuenow={Number(tier.owned || 0)}
                aria-valuetext={`${Number(tier.owned || 0).toLocaleString()} of ${Number(tier.supply).toLocaleString()} cards issued`}
              >
                <span style={{ width: `${soldPercent}%` }} />
              </div>
            )}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 13, color: skin.accent, fontSize: 11, fontWeight: 800 }}>
              View full supply <ArrowRight size={14} />
            </div>
          </button>
        );
      })}
    </div>
  );
}
