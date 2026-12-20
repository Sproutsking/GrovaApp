// src/components/wallet/tabs/OverviewTab.jsx
import React, { useState, useEffect } from "react";
import {
  Send,
  ArrowDownToLine,
  MoreHorizontal,
  ChevronDown,
  Settings,
  Wifi,
  Flame,
  Clock,
  ArrowUpToLine,
  WalletCards,
  BarChart3,
  History,
  Activity,
} from "lucide-react";
import BalanceCard from "../components/BalanceCard";
import ProfilePreview from "../../Shared/ProfilePreview";
import { supabase } from "../../../services/config/supabase";
import { getWalletAnalytics } from "../../../services/wallet/walletAnalytics";

// ── TxAvatar ─────────────────────────────────────────────────────
const profileCache = {};

function TxAvatar({ cp, currentUser, dirClass, isPending, isReceived }) {
  const [profile, setProfile] = useState(() => {
    const cached = cp?.username ? profileCache[cp.username] : null;
    return cached || cp || null;
  });

  useEffect(() => {
    if (!cp?.username) return;
    if (cp.avatar_id || cp.avatar_metadata || cp.avatar) return;
    if (profileCache[cp.username]) {
      setProfile(profileCache[cp.username]);
      return;
    }
    supabase
      .from("profiles")
      .select("id,username,full_name,avatar_id,avatar_metadata,verified")
      .eq("username", cp.username)
      .single()
      .then(({ data }) => {
        if (data) {
          const full = {
            ...data,
            userId: data.id,
            author: data.full_name || data.username,
            avatar:
              data.avatar_metadata?.publicUrl ||
              data.avatar_metadata?.url ||
              data.avatar_metadata?.signedUrl ||
              (data.avatar_id
                ? `${process.env.REACT_APP_SUPABASE_URL || ""}/storage/v1/object/public/avatars/${data.avatar_id}`
                : null) ||
              null,
          };
          profileCache[cp.username] = full;
          setProfile(full);
        }
      });
  }, [cp?.avatar, cp?.avatar_id, cp?.avatar_metadata, cp?.username]);

  return (
    <div style={{ position: "relative", flexShrink: 0, width: 40, height: 40 }}>
      <ProfilePreview
        profile={profile}
        currentUser={currentUser}
        size="small"
        showUsername={false}
      />
      <div className={`ov-tx-dir-badge ${dirClass}`}>
        {isPending ? (
          <Clock size={7} color="#000" />
        ) : isReceived ? (
          <svg width="8" height="8" viewBox="0 0 10 10" fill="none">
            <path
              d="M8 2 L2 8 M2 8 H6 M2 8 V4"
              stroke="#000"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ) : (
          <svg width="8" height="8" viewBox="0 0 10 10" fill="none">
            <path
              d="M2 8 L8 2 M8 2 H4 M8 2 V6"
              stroke="#000"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </div>
    </div>
  );
}

// ── TxDirectionChip ──────────────────────────────────────────────
function TxDirectionChip({ isIn, isPending }) {
  if (isPending)
    return (
      <div
        style={{
          width: 36,
          height: 36,
          borderRadius: 10,
          flexShrink: 0,
          background: "rgba(245,158,11,0.1)",
          border: "1px solid rgba(245,158,11,0.2)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Clock size={15} color="#f59e0b" />
      </div>
    );
  return (
    <div
      style={{
        width: 36,
        height: 36,
        borderRadius: 10,
        flexShrink: 0,
        background: isIn ? "rgba(163,230,53,0.08)" : "rgba(248,113,113,0.08)",
        border: `1px solid ${isIn ? "rgba(163,230,53,0.2)" : "rgba(248,113,113,0.2)"}`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        style={{
          transform: isIn ? "rotate(135deg)" : "rotate(-45deg)",
          color: isIn ? "#a3e635" : "#f87171",
        }}
      >
        <path
          d="M3 13 L13 3 M13 3 H7 M13 3 V9"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// CSS — CONTENT-WIDTH ACTION BUTTONS
// One wrapping row keeps every action compact and readable.
// ─────────────────────────────────────────────────────────────────
const CSS = `
  .ov-section-head{display:flex;align-items:center;gap:10px;margin:22px 0 12px;justify-content:center;}
  .ov-section-title{font-size:11px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;color:rgba(255,255,255,0.48);white-space:nowrap;flex-shrink:0;}
  .ov-section-line{flex:1;height:1px;max-width:100px;background:linear-gradient(90deg,transparent,rgba(255,255,255,0.2),transparent);} .ov-section-title:empty{display:none;}
  .ov-overview{width:100%;min-height:100%;padding:12px 20px 32px;box-sizing:border-box;}
  @media(max-width:767px){.ov-overview{padding:10px 14px 28px;}}

  .ov-actions {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    margin: 10px 0 0;
  }
  .ov-more-actions {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    margin-top: 8px;
    padding: 10px;
    border: 1px solid rgba(255,255,255,.09);
    border-radius: 13px;
    background-color: #050605;
    background-image: radial-gradient(rgba(255,255,255,.055) .7px, transparent .7px);
    background-size: 14px 14px;
    animation: ovMoreIn .18s ease-out both;
  }
  @keyframes ovMoreIn { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: translateY(0); } }
  .ov-act-btn.more .ov-more-chevron { transition: transform .18s ease; }
  .ov-act-btn.more[aria-expanded="true"] .ov-more-chevron { transform: rotate(180deg); }
  @media(max-width:767px) {
    .ov-actions { gap: 6px; }
    .ov-more-actions { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; padding: 8px; }
    .ov-actions .ov-act-btn,
    .ov-more-actions .ov-act-btn { width: 100%; min-width: 0; gap: 5px; padding: 5px 4px; }
    .ov-act-icon { width: 25px; height: 25px; border-radius: 7px; }
    .ov-act-icon svg { width: 15px; height: 15px; }
    .ov-act-label { font-size: 10px; }
    .ov-more-actions .ov-act-btn { justify-content: flex-start; padding: 7px 8px; }
  }

  .ov-section-switcher {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 5px;
    margin: 22px 0 14px;
    padding: 4px;
    border: 1px solid rgba(255,255,255,.1);
    border-radius: 12px;
    background: #050605;
    background-image: radial-gradient(rgba(255,255,255,.05) .65px, transparent .65px);
    background-size: 13px 13px;
  }
  .ov-section-tab {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 0;
    min-height: 38px;
    padding: 7px 9px;
    border: 1px solid transparent;
    border-radius: 9px;
    color: rgba(255,255,255,.58);
    background: transparent;
    font-family: inherit;
    font-size: 11px;
    font-weight: 750;
    line-height: 1.2;
    cursor: pointer;
  }
  .ov-section-tab.active {
    color: #e4f6c6;
    border-color: rgba(163,230,53,.34);
    background: #18210e;
  }
  .ov-subsection-head { display:flex; align-items:center; justify-content:space-between; gap:10px; margin:4px 0 12px; }
  .ov-subsection-title { margin:0; color:rgba(255,255,255,.9); font-size:14px; font-weight:800; }
  .ov-text-button { display:inline-flex; align-items:center; gap:5px; border:0; padding:5px 0; color:#bef264; background:transparent; font:700 11px 'Manrope',sans-serif; cursor:pointer; }
  .ov-history-filters,.ov-analytics-controls { display:flex; align-items:center; gap:6px; overflow-x:auto; scrollbar-width:none; }
  .ov-history-filters { margin:0 0 12px; }
  .ov-filter-chip { flex:0 0 auto; border:1px solid rgba(255,255,255,.11); border-radius:999px; padding:6px 12px; color:rgba(255,255,255,.62); background:#080a08; font:700 11px 'Manrope',sans-serif; cursor:pointer; }
  .ov-filter-chip.active { color:#e4f6c6; border-color:rgba(163,230,53,.48); background:#17210d; }
  .ov-analytics { display:flex; flex-direction:column; gap:12px; }
  .ov-analytics-controls { justify-content:space-between; flex-wrap:wrap; margin-bottom:2px; }
  .ov-analytics-stats { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; }
  .ov-analytics-stat { min-width:0; padding:11px 10px; border:1px solid rgba(255,255,255,.1); border-radius:12px; background-color:#050605; background-image:radial-gradient(rgba(255,255,255,.05) .65px,transparent .65px); background-size:13px 13px; }
  .ov-analytics-stat span { display:block; color:rgba(255,255,255,.5); font-size:10px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; }
  .ov-analytics-stat strong { display:block; overflow:hidden; margin-top:7px; color:#e8f4e3; font:800 17px/1.15 'DM Mono',monospace; text-overflow:ellipsis; white-space:nowrap; }
  .ov-analytics-stat.income strong { color:#a3e635; }
  .ov-analytics-stat.expenses strong { color:#fca5a5; }
  .ov-chart-card { padding:14px 12px 10px; border:1px solid rgba(255,255,255,.1); border-radius:14px; background-color:#050605; background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px); background-size:100% 36px; }
  .ov-chart-heading { display:flex; justify-content:space-between; gap:8px; margin-bottom:14px; color:rgba(255,255,255,.76); font-size:11px; font-weight:750; }
  .ov-chart-legend { display:flex; gap:12px; color:rgba(255,255,255,.55); font-size:10px; font-weight:650; }
  .ov-chart-legend i { display:inline-block; width:7px; height:7px; margin-right:4px; border-radius:2px; background:#a3e635; }
  .ov-chart-legend span:last-child i { background:#f87171; }
  .ov-chart { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); align-items:end; gap:5px; height:142px; }
  .ov-chart-column { display:flex; min-width:0; height:100%; flex-direction:column; align-items:center; justify-content:flex-end; gap:6px; }
  .ov-chart-bars { display:flex; width:100%; height:116px; align-items:flex-end; justify-content:center; gap:3px; border-bottom:1px solid rgba(255,255,255,.1); }
  .ov-chart-bar { width:min(11px,38%); border-radius:4px 4px 1px 1px; background:linear-gradient(180deg,#bef264,#65a30d); }
  .ov-chart-bar.expense { background:linear-gradient(180deg,#fca5a5,#b91c1c); }
  .ov-chart-column small { overflow:hidden; max-width:100%; color:rgba(255,255,255,.42); font:9px 'DM Mono',monospace; text-overflow:ellipsis; white-space:nowrap; }
  .ov-analytics-note { margin:0; color:rgba(255,255,255,.4); font-size:10px; line-height:1.5; }
  @media(max-width:420px) {
    .ov-analytics-stats { gap:5px; }
    .ov-analytics-stat { padding:9px 7px; }
    .ov-analytics-stat strong { font-size:14px; }
    .ov-chart { gap:2px; }
  }

  /* ── Button base ─────────────────────────────────────────────── */
  .ov-act-btn {
    display: inline-flex;
    flex: 0 0 auto;
    flex-direction: row;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 44px;
    max-width: 100%;
    padding: 6px 14px;
    border-radius: 12px;
    border: 1px solid rgba(255,255,255,0.28);
    background: rgba(255,255,255,0.07);
    cursor: pointer;
    transition: all .18s;
    color: rgba(255,255,255,0.94);
    font-size: 13px;
    font-weight: 700;
    font-family: inherit;
    letter-spacing: 0.01em;
    white-space: nowrap;
    box-sizing: border-box;
  }
  .ov-act-btn:hover {
    background: rgba(255,255,255,0.12);
    border-color: rgba(255,255,255,0.46);
    color: #fff;
    transform: translateY(-1px);
  }
  .ov-act-btn:focus-visible {
    outline: 2px solid #bef264;
    outline-offset: 2px;
  }

  /* Primary: Send */
  .ov-act-btn.primary {
    background: rgba(163,230,53,0.11);
    border-color: rgba(163,230,53,0.5);
    color: #d9ff9d;
  }
  .ov-act-btn.primary:hover {
    background: rgba(163,230,53,0.18);
    border-color: rgba(163,230,53,0.72);
  }

  /* Withdraw: red-orange */
  .ov-act-btn.withdraw {
    background: rgba(248,113,113,0.09);
    border-color: rgba(248,113,113,0.46);
    color: #ffaaaa;
  }
  .ov-act-btn.withdraw:hover {
    background: rgba(248,113,113,0.16);
    border-color: rgba(248,113,113,0.68);
  }

  /* PayWave: cyan */
  .ov-act-btn.paywave {
    background: rgba(34,211,238,0.08);
    border-color: rgba(34,211,238,0.46);
    color: #a5f3fc;
  }
  .ov-act-btn.paywave:hover {
    background: rgba(34,211,238,0.15);
    border-color: rgba(34,211,238,0.68);
  }

  /* Icon circle */
  .ov-act-icon {
    width: 28px;
    height: 28px;
    border-radius: 9px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: rgba(255,255,255,0.11);
    border: 1px solid rgba(255,255,255,0.14);
    flex-shrink: 0;
  }
  .ov-act-btn.primary .ov-act-icon  { background: rgba(163,230,53,0.16); border-color: rgba(163,230,53,0.22); }
  .ov-act-btn.withdraw .ov-act-icon { background: rgba(248,113,113,0.14); border-color: rgba(248,113,113,0.2); }
  .ov-act-btn.paywave .ov-act-icon  { background: rgba(34,211,238,0.12); border-color: rgba(34,211,238,0.2); }

  /* Button label */
  .ov-act-label {
    font-size: 13px;
    font-weight: 750;
    text-align: left;
    line-height: 1.25;
    white-space: nowrap;
    flex-shrink: 0;
  }

  .ov-paywave-card{display:flex;align-items:center;gap:14px;padding:16px;border-radius:16px;background:linear-gradient(135deg,rgba(34,211,238,0.07) 0%,rgba(59,130,246,0.05) 100%);border:1px solid rgba(34,211,238,0.15);cursor:pointer;transition:all .2s;margin-bottom:0;}
  .ov-paywave-card:hover{background:linear-gradient(135deg,rgba(34,211,238,0.11) 0%,rgba(59,130,246,0.08) 100%);border-color:rgba(34,211,238,0.28);transform:translateY(-1px);}
  .ov-pw-logo{width:46px;height:46px;border-radius:13px;background:linear-gradient(135deg,#0ea5e9,#3b82f6);display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 4px 16px rgba(14,165,233,0.3);}
  .ov-pw-name{font-size:calc((16px) + 1px);font-weight:800;color:rgba(255,255,255,0.9);}
  .ov-pw-desc{font-size:calc((12px) + 1px);color:rgba(255,255,255,0.32);margin-top:2px;}
  .ov-pw-arrow{margin-left:auto;opacity:0.3;transition:all .2s;}
  .ov-paywave-card:hover .ov-pw-arrow{opacity:0.7;transform:translateX(3px);}
  .ov-tx-list{display:flex;flex-direction:column;gap:6px;}
  .ov-tx-row{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:13px;background:rgba(255,255,255,0.022);border:1px solid rgba(255,255,255,0.05);transition:background .15s;animation:txIn .3s ease both;}
  .ov-tx-row:hover{background:rgba(255,255,255,0.04);}
  .ov-tx-row.pending{opacity:0.65;border-style:dashed;}
  @keyframes txIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
  .ov-tx-avatar-wrap{position:relative;flex-shrink:0;width:40px;height:40px;}
  .ov-tx-dir-badge{position:absolute;bottom:-3px;right:-3px;width:16px;height:16px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:2px solid #07080a;z-index:2;}
  .ov-tx-dir-badge.in{background:rgba(163,230,53,0.9);}
  .ov-tx-dir-badge.out{background:rgba(248,113,113,0.9);}
  .ov-tx-dir-badge.pending-badge{background:rgba(245,158,11,0.9);}
  .ov-tx-label{font-size:calc((13.5px) + 1px);font-weight:700;color:rgba(255,255,255,0.82);display:flex;align-items:center;gap:6px;}
  .ov-tx-sub{font-size:calc((11px) + 1px);color:rgba(255,255,255,0.25);margin-top:2px;}
  .ov-tx-counterparty{font-size:calc((10.5px) + 1px);color:rgba(255,255,255,0.3);margin-top:1px;font-family:"DM Mono",monospace;}
  .ov-pending-tag{display:inline-block;padding:2px 7px;border-radius:100px;background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.2);font-size:calc((9px) + 1px);font-weight:700;color:#f59e0b;letter-spacing:0.06em;}
  .ov-tx-right{margin-left:auto;text-align:right;display:flex;flex-direction:column;align-items:flex-end;gap:4px;}
  .ov-tx-amount{font-size:calc((14px) + 1px);font-weight:800;font-family:"DM Mono",monospace;white-space:nowrap;letter-spacing:-0.02em;}
  .ov-tx-amount.in{color:#a3e635;}
  .ov-tx-amount.out{color:#f87171;}
  .ov-tx-dir-pill{display:inline-flex;align-items:center;gap:3px;padding:2px 7px;border-radius:100px;font-size:calc((9px) + 1px);font-weight:800;letter-spacing:0.06em;}
  .ov-tx-dir-pill.in{background:rgba(163,230,53,0.1);color:#a3e635;border:1px solid rgba(163,230,53,0.2);}
  .ov-tx-dir-pill.out{background:rgba(248,113,113,0.08);color:#f87171;border:1px solid rgba(248,113,113,0.15);}
  .ov-burn-strip{display:flex;align-items:flex-start;gap:8px;padding:11px 14px;border-radius:10px;margin-top:18px;margin-bottom:24px;background:rgba(248,113,113,0.04);border:1px solid rgba(248,113,113,0.1);font-size:calc((12px) + 1px);color:rgba(255,255,255,0.3);line-height:1.6;}
  .ov-empty{display:flex;flex-direction:column;align-items:center;padding:40px 20px;color:rgba(255,255,255,0.2);}
  .ov-empty-icon{opacity:0.15;margin-bottom:12px;}
  .ov-empty-title{font-size:calc((14px) + 1px);font-weight:700;margin-bottom:4px;}
  .ov-empty-sub{font-size:calc((12px) + 1px);}
  .ov-skel{background:rgba(255,255,255,0.04);border-radius:12px;animation:ovSkel 1.5s ease-in-out infinite;}
  @keyframes ovSkel{0%,100%{opacity:1}50%{opacity:0.4}}
`;

// ── ActionButton helper ───────────────────────────────────────────
function ActionBtn({ icon: Icon, label, tab, variant = "default", onClick }) {
  return (
    <button
      type="button"
      className={`ov-act-btn ${variant}`}
      data-action={tab}
      onClick={() => onClick(tab)}
      aria-label={label}
    >
      <div className="ov-act-icon">
        <Icon size={18} />
      </div>
      <span className="ov-act-label">{label}</span>
    </button>
  );
}

// ═══════════════════════════════════════════════════════════════
export default function OverviewTab({
  balance,
  setActiveTab,
  loading,
  transactions = [],
  username,
  showPayWave,
  currentUser,
}) {
  const [hideBalance, setHide] = useState(false);
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);
  const [walletSection, setWalletSection] = useState("activity");
  const [historyFilter, setHistoryFilter] = useState("all");
  const [analyticsRange, setAnalyticsRange] = useState(30);
  const [analyticsCurrency, setAnalyticsCurrency] = useState("EP");
  const primaryActions = [
    { icon: Send, label: "Send", tab: "send", variant: "primary" },
    { icon: ArrowDownToLine, label: "Receive", tab: "receive", variant: "default" },
    { icon: WalletCards, label: "Assets", tab: "assets", variant: "default" },
  ];
  const secondaryActions = [
    { icon: ArrowUpToLine, label: "Withdraw", tab: "withdraw", variant: "withdraw" },
    ...(showPayWave ? [{ icon: Wifi, label: "PayWave", tab: "paywave", variant: "paywave" }] : []),
    { icon: Settings, label: "Settings", tab: "settings", variant: "default" },
  ];
  const filteredHistory = transactions.filter((transaction) => {
    if (historyFilter === "income") return transaction.change_type === "credit";
    if (historyFilter === "expenses") return transaction.change_type === "debit";
    return true;
  });
  const visibleTransactions = walletSection === "history"
    ? filteredHistory
    : transactions.slice(0, 5);
  const analytics = getWalletAnalytics(transactions, {
    rangeDays: analyticsRange,
    currency: analyticsCurrency,
  });
  const maxChartValue = Math.max(
    1,
    ...analytics.buckets.flatMap((bucket) => [bucket.income, bucket.expenses]),
  );
  const formatAnalyticsAmount = (value) => (
    Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })
  );

  return (
    <div className="view-enter ov-overview">
      <style>{CSS}</style>

      <BalanceCard
        balance={balance}
        loading={loading}
        hideBalance={hideBalance}
        onToggleHide={() => setHide((h) => !h)}
        onDeposit={() => setActiveTab("deposit")}
        username={username}
      />

      {/* ── Wallet actions ── */}
      <div className="ov-actions">
        {primaryActions.map(({ icon, label, tab, variant }) => (
          <ActionBtn
            key={tab}
            icon={icon}
            label={label}
            tab={tab}
            variant={variant}
            onClick={setActiveTab}
          />
        ))}
        <button
          type="button"
          className="ov-act-btn more"
          aria-expanded={moreActionsOpen}
          aria-controls="wallet-more-actions"
          onClick={() => setMoreActionsOpen((open) => !open)}
        >
          <span className="ov-act-icon"><MoreHorizontal size={18} /></span>
          <span className="ov-act-label">{moreActionsOpen ? "Less" : "More"}</span>
          <ChevronDown className="ov-more-chevron" size={13} aria-hidden="true" />
        </button>
      </div>
      {moreActionsOpen && (
        <div className="ov-more-actions" id="wallet-more-actions">
          {secondaryActions.map(({ icon, label, tab, variant }) => (
            <ActionBtn
              key={tab}
              icon={icon}
              label={label}
              tab={tab}
              variant={variant}
              onClick={setActiveTab}
            />
          ))}
        </div>
      )}

      <div className="ov-section-switcher" role="tablist" aria-label="Wallet overview">
        {[
          { id: "activity", label: "Activity", Icon: Activity },
          { id: "analytics", label: "Analytics", Icon: BarChart3 },
          { id: "history", label: "History", Icon: History },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={walletSection === id}
            className={`ov-section-tab${walletSection === id ? " active" : ""}`}
            onClick={() => setWalletSection(id)}
          >
            <Icon size={14} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {walletSection === "analytics" ? (
        <section className="ov-analytics" role="tabpanel" aria-label="Wallet analytics">
          <div className="ov-analytics-controls">
            <div className="ov-history-filters" aria-label="Analytics currency">
              {["EP", "XEV"].map((currency) => (
                <button
                  type="button"
                  key={currency}
                  className={`ov-filter-chip${analyticsCurrency === currency ? " active" : ""}`}
                  aria-pressed={analyticsCurrency === currency}
                  onClick={() => setAnalyticsCurrency(currency)}
                >
                  {currency}
                </button>
              ))}
            </div>
            <div className="ov-history-filters" aria-label="Analytics period">
              {[7, 30, 90].map((days) => (
                <button
                  type="button"
                  key={days}
                  className={`ov-filter-chip${analyticsRange === days ? " active" : ""}`}
                  aria-pressed={analyticsRange === days}
                  onClick={() => setAnalyticsRange(days)}
                >
                  {days}D
                </button>
              ))}
            </div>
          </div>
          <div className="ov-analytics-stats">
            <div className="ov-analytics-stat income">
              <span>Income</span>
              <strong>+{formatAnalyticsAmount(analytics.income)} {analyticsCurrency}</strong>
            </div>
            <div className="ov-analytics-stat expenses">
              <span>Expenses</span>
              <strong>−{formatAnalyticsAmount(analytics.expenses)} {analyticsCurrency}</strong>
            </div>
            <div className="ov-analytics-stat">
              <span>Net</span>
              <strong>{analytics.net > 0 ? "+" : ""}{formatAnalyticsAmount(analytics.net)} {analyticsCurrency}</strong>
            </div>
          </div>
          <div className="ov-chart-card">
            <div className="ov-chart-heading">
              <span>Cash flow · {analyticsRange} days</span>
              <div className="ov-chart-legend">
                <span><i />In</span><span><i />Out</span>
              </div>
            </div>
            <div
              className="ov-chart"
              role="img"
              aria-label={`${analyticsCurrency} income and expenses over the last ${analyticsRange} days`}
            >
              {analytics.buckets.map((bucket, index) => (
                <div className="ov-chart-column" key={`${bucket.label}-${index}`}>
                  <div className="ov-chart-bars">
                    <span
                      className="ov-chart-bar"
                      title={`Income: ${formatAnalyticsAmount(bucket.income)} ${analyticsCurrency}`}
                      style={{ height: `${(bucket.income / maxChartValue) * 100}%` }}
                    />
                    <span
                      className="ov-chart-bar expense"
                      title={`Expenses: ${formatAnalyticsAmount(bucket.expenses)} ${analyticsCurrency}`}
                      style={{ height: `${(bucket.expenses / maxChartValue) * 100}%` }}
                    />
                  </div>
                  <small>{bucket.label}</small>
                </div>
              ))}
            </div>
          </div>
          <p className="ov-analytics-note">
            {analytics.count === 0
              ? `No ${analyticsCurrency} activity was recorded in this period.`
              : `Based on ${analytics.count} recorded ${analyticsCurrency} transactions.`}
          </p>
        </section>
      ) : (
        <>
          <div className="ov-subsection-head">
            <h2 className="ov-subsection-title">
              {walletSection === "history" ? "Transaction history" : "Recent activity"}
            </h2>
            {walletSection === "activity" && (
              <button type="button" className="ov-text-button" onClick={() => setWalletSection("history")}>
                Full history <ChevronDown size={13} style={{ transform: "rotate(-90deg)" }} />
              </button>
            )}
          </div>
          {walletSection === "history" && (
            <div className="ov-history-filters" role="group" aria-label="Filter transaction history">
              {[
                { id: "all", label: "All" },
                { id: "income", label: "Income" },
                { id: "expenses", label: "Expenses" },
              ].map(({ id, label }) => (
                <button
                  type="button"
                  key={id}
                  className={`ov-filter-chip${historyFilter === id ? " active" : ""}`}
                  aria-pressed={historyFilter === id}
                  onClick={() => setHistoryFilter(id)}
                >
                  {label}
                </button>
              ))}
              <span className="ov-analytics-note" style={{ marginLeft: "auto", whiteSpace: "nowrap" }}>
                Latest {transactions.length}
              </span>
            </div>
          )}

      {loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {[1, 2, 3].map((i) => (
            <div key={i} className="ov-skel" style={{ height: 60 }} />
          ))}
        </div>
      ) : visibleTransactions.length === 0 ? (
        <div className="ov-empty">
          <Activity size={32} className="ov-empty-icon" />
          <div className="ov-empty-title">
            {walletSection === "history" && historyFilter !== "all"
              ? `No ${historyFilter} yet`
              : "No activity yet"}
          </div>
          <div className="ov-empty-sub">Your wallet transactions will appear here</div>
        </div>
      ) : (
        <div className="ov-tx-list">
          {visibleTransactions.map((tx, idx) => {
            const isPending = tx._optimistic === true;
            const isSent = tx.change_type === "debit";
            const isReceived = tx.change_type === "credit";
            const currency =
              tx.displayCurrency || tx.metadata?.currency || "EP";
            const label = tx.displayLabel || (isSent ? "Sent" : "Received");
            const cp = tx.counterparty;
            const dateStr = tx.created_at
              ? new Date(tx.created_at).toLocaleString("en-NG", {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "Just now";
            const dirClass = isPending
              ? "pending-badge"
              : isReceived
                ? "in"
                : "out";
            const amtClass = isReceived ? "in" : "out";

            return (
              <div
                key={tx.id || `opt-${idx}`}
                className={`ov-tx-row${isPending ? " pending" : ""}`}
                style={{ animationDelay: `${idx * 30}ms` }}
              >
                {cp ? (
                  <TxAvatar
                    cp={cp}
                    currentUser={currentUser}
                    dirClass={dirClass}
                    isPending={isPending}
                    isReceived={isReceived}
                  />
                ) : (
                  <div className="ov-tx-avatar-wrap">
                    <TxDirectionChip isIn={isReceived} isPending={isPending} />
                  </div>
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="ov-tx-label">
                    {label}
                    {isPending && (
                      <span className="ov-pending-tag">SENDING</span>
                    )}
                  </div>
                  {cp && (
                    <div className="ov-tx-counterparty">
                      {isSent ? "to" : "from"} @{cp.username}
                    </div>
                  )}
                  {tx.note && (
                    <div className="ov-tx-sub" style={{ fontStyle: "italic" }}>
                      "{tx.note}"
                    </div>
                  )}
                  <div className="ov-tx-sub">
                    {isPending ? "Processing…" : dateStr}
                  </div>
                </div>
                <div className="ov-tx-right">
                  <div className={`ov-tx-amount ${amtClass}`}>
                    {isReceived ? "+" : "−"}
                    {(tx.amount || 0).toLocaleString()}{" "}
                    <span style={{ fontSize: 11, opacity: 0.7 }}>
                      {currency}
                    </span>
                  </div>
                  <div className={`ov-tx-dir-pill ${amtClass}`}>
                    {isReceived ? (
                      <svg width="7" height="7" viewBox="0 0 10 10" fill="none">
                        <path
                          d="M8 2L2 8M2 8H6M2 8V4"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    ) : (
                      <svg width="7" height="7" viewBox="0 0 10 10" fill="none">
                        <path
                          d="M2 8L8 2M8 2H4M8 2V6"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                    {isReceived ? "IN" : "OUT"}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
        </>
      )}

      {walletSection === "activity" && <div className="ov-burn-strip">
        <Flame
          size={14}
          color="rgba(248,113,113,0.6)"
          style={{ flexShrink: 0, marginTop: 2 }}
        />
        <span>
          EP sends under 100 EP cost only{" "}
          <strong style={{ color: "rgba(248,113,113,0.85)" }}>0.5 EP</strong>{" "}
          burn fee. Withdrawals:{" "}
          <strong style={{ color: "rgba(255,255,255,0.4)" }}>
            4% / 3% / 2%
          </strong>{" "}
          tiered fee.
        </span>
      </div>}
    </div>
  );
}