// ============================================================================
// src/components/Shared/AvatarDropdown.jsx — v2 WATER-FLOW
// ============================================================================
//
// CHANGES vs v1:
//   [A] Imports loadAccounts from AddAccountOverlay (single source of truth
//       for localStorage key — no more duplicated constants).
//   [B] onClose handler for AddAccountOverlay now reloads accounts from
//       localStorage so the switcher immediately reflects the new account.
//   [C] handleSwitchAccount properly saves a switch hint BEFORE signing out,
//       so the login screen can pre-select the right provider.
//   [D] Syncing current user into saved accounts now preserves all existing
//       fields (avatarId, isPro, verified) rather than overwriting them.
// ============================================================================

import React, { useState, useEffect, useRef, useCallback } from "react";
import ReactDOM from "react-dom";
import {
  User, LogOut, ChevronDown, Crown, Shield,
  Plus, Check, RefreshCw, Trash2, Sun, Moon,
  Gamepad2, Zap, Coins, Radio, X,
} from "lucide-react";
import { supabase } from "../../services/config/supabase";
import mediaUrlService from "../../services/shared/mediaUrlService";
import BoostAvatarRing from "./BoostAvatarRing";
import AddAccountOverlay, {
  loadAccounts,
  saveAccountsToStorage,
} from "../Auth/AddAccountOverlay";
import useTrinitylens, { VALID_TRINITY_LENSES } from "../../hooks/useTrinitylens";

const MAX_ACCOUNTS = 3;

// ── Confirm Logout Dialog (portalled) ────────────────────────────────────────
const LogoutConfirm = ({ onConfirm, onCancel }) =>
  ReactDOM.createPortal(
    <>
      <div onClick={onCancel} style={{
        position:"fixed", inset:0,
        background:"var(--modal-overlay, rgba(0,0,0,0.82))", backdropFilter:"blur(8px)",
        zIndex:999998, animation:"adFadeIn 0.15s ease",
      }}/>
      <div style={{
        position:"fixed", top:"50%", left:"50%",
        transform:"translate(-50%,-50%)",
        zIndex:999999, background:"var(--panel)",
        border:"1px solid var(--surface-border)", borderRadius:"22px",
        padding:"28px 24px", width:"min(300px, calc(100vw - 32px))",
        boxShadow:"0 32px 80px rgba(0,0,0,0.25), 0 0 0 1px rgba(0,0,0,0.08)",
        animation:"adSlideUp 0.25s cubic-bezier(0.34,1.56,0.64,1)",
        fontFamily:"-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif",
      }}>
        <div style={{ width:52,height:52, background:"radial-gradient(circle at 30% 30%,rgba(239,68,68,0.2),rgba(239,68,68,0.04))", border:"1px solid rgba(239,68,68,0.3)", borderRadius:"16px", display:"flex", alignItems:"center", justifyContent:"center", margin:"0 auto 16px", boxShadow:"0 4px 20px rgba(239,68,68,0.15)" }}>
          <LogOut size={22} color="#ef4444"/>
        </div>
        <p style={{ color:"var(--text)", fontSize:"calc((17px) + 1px)", fontWeight:800, textAlign:"center", margin:"0 0 6px" }}>Sign out?</p>
        <p style={{ color:"var(--text-secondary)", fontSize:"calc((13px) + 1px)", textAlign:"center", margin:"0 0 22px", lineHeight:1.5 }}>You'll be returned to the sign-in screen.</p>
        <div style={{ display:"flex", gap:10 }}>
          <button
            onClick={onCancel}
            style={{ flex:1, padding:"12px", background:"var(--surface)", border:"1px solid var(--surface-border)", borderRadius:"13px", color:"var(--text-secondary)", fontSize:"calc((14px) + 1px)", fontWeight:700, cursor:"pointer", transition:"all 0.18s", fontFamily:"inherit" }}
            onMouseEnter={e=>{e.currentTarget.style.background="var(--surface-strong)";e.currentTarget.style.color="var(--text)";}}
            onMouseLeave={e=>{e.currentTarget.style.background="var(--surface)";e.currentTarget.style.color="var(--text-secondary)";}}>
            Stay
          </button>
          <button
            onClick={onConfirm}
            style={{ flex:1, padding:"12px", background:"rgba(239,68,68,0.12)", border:"1px solid rgba(239,68,68,0.45)", borderRadius:"13px", color:"#ef4444", fontSize:"calc((14px) + 1px)", fontWeight:800, cursor:"pointer", transition:"all 0.18s", fontFamily:"inherit" }}
            onMouseEnter={e=>{e.currentTarget.style.background="rgba(239,68,68,0.22)";}}
            onMouseLeave={e=>{e.currentTarget.style.background="rgba(239,68,68,0.12)";}}>
            Sign Out
          </button>
        </div>
      </div>
    </>,
    document.body
  );

// ── Account row inside switcher ───────────────────────────────────────────────
const AccountRow = ({ account, isCurrent, onSwitch, onRemove, idx }) => {
  const resolvedAvatar = mediaUrlService.resolveAvatarUrl(account.avatar || account.avatarId, 80);
  return (
  <div className="ad-acc-row" style={{ animationDelay: `${idx * 0.05}s` }}>
    <div
      className="ad-acc-avatar"
      style={{ background: "linear-gradient(135deg,#84cc16,#4d7c0f)" }}
    >
      {resolvedAvatar
        ? <img src={resolvedAvatar} alt="" crossOrigin="anonymous"/>
        : <span>{account.fullName?.charAt(0)?.toUpperCase() || "U"}</span>
      }
      {isCurrent && <div className="ad-acc-active-dot"/>}
    </div>
    <div className="ad-acc-info">
      <p className="ad-acc-name">{account.fullName || "User"}</p>
      <p className="ad-acc-user">@{account.username || "user"}</p>
    </div>
    <div className="ad-acc-actions">
      {isCurrent
        ? <div className="ad-acc-current-badge"><Check size={10} strokeWidth={3}/> Active</div>
        : <button className="ad-acc-switch-btn" onClick={() => onSwitch(account)}><RefreshCw size={11}/> Switch</button>
      }
      {!isCurrent && (
        <button className="ad-acc-remove-btn" onClick={() => onRemove(account.id)} title="Remove">
          <Trash2 size={11}/>
        </button>
      )}
    </div>
  </div>
  );
};

// ── Portalled Dropdown Panel ──────────────────────────────────────────────────
const TrinitylensButton = ({ mode, label, icon, onAccount }) => {
  const { activeTrinityLens, setActiveTrinityLens } = useTrinitylens();
  const isActive = activeTrinityLens === mode;
  const isLockedMode = !VALID_TRINITY_LENSES.includes(mode);
  const statusLabel = isLockedMode ? "Soon" : isActive ? "Active" : "Switch";

  return (
    <button
      onClick={() => {
        if (isLockedMode) return;
        setActiveTrinityLens(mode);
      }}
      disabled={isLockedMode}
      aria-pressed={isActive}
      title={isLockedMode ? `${label} mode is coming soon` : isActive ? `${label} is the active mode` : `Switch to ${label} mode`}
      style={{
        width: "100%",
        minWidth: 0,
        minHeight: "44px",
        display: "flex",
        alignItems: "center",
        gap: "9px",
        padding: "8px 10px",
        background: isActive ? "#11190b" : isLockedMode ? "#08090b" : "#101113",
        border: `1px solid ${isActive ? "#84cc16" : isLockedMode ? "#202226" : "#303238"}`,
        borderRadius: "10px",
        cursor: isLockedMode ? "not-allowed" : "pointer",
        transition: "background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease",
        color: isLockedMode ? "#666a70" : isActive ? "#d9f99d" : "#e4e6e9",
        fontSize: "calc((11px) + 1px)",
        fontWeight: isActive ? 700 : 600,
        fontFamily: "inherit",
        lineHeight: 1,
        textAlign: "left",
      }}
      onMouseEnter={(e) => {
        if (!isActive && !isLockedMode) {
          e.currentTarget.style.background = "#17191c";
          e.currentTarget.style.borderColor = "#555b62";
        }
      }}
      onMouseLeave={(e) => {
        if (!isActive && !isLockedMode) {
          e.currentTarget.style.background = "#101113";
          e.currentTarget.style.borderColor = "#303238";
        }
      }}
    >
      <span
        style={{
          width: "25px",
          height: "25px",
          display: "grid",
          placeItems: "center",
          flexShrink: 0,
          borderRadius: "7px",
          background: isActive ? "#263916" : isLockedMode ? "#111214" : "#1d1f22",
          color: isLockedMode ? "#666a70" : isActive ? "#a3e635" : "#c2c6cb",
        }}
      >
        {icon}
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>{label}</span>
      <span
        style={{
          flexShrink: 0,
          padding: "3px 5px",
          borderRadius: "5px",
          background: isActive ? "#263916" : "transparent",
          color: isActive ? "#b8ef66" : isLockedMode ? "#666a70" : "#858a91",
          fontSize: "9px",
          fontWeight: 800,
          letterSpacing: "0.04em",
          textTransform: "uppercase",
        }}
      >
        {statusLabel}
      </span>
    </button>
  );
};

// ── Portalled Dropdown Panel ──────────────────────────────────────────────────
const SwitchAccountModal = ({ accounts, currentUserId, onClose, onSwitchAccount }) => (
  ReactDOM.createPortal(
    <div style={{ position: "fixed", inset: 0, zIndex: 1000001, background: "rgba(0,0,0,0.72)", backdropFilter: "blur(8px)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }} onClick={onClose}>
      <div style={{ width: "min(520px, 100%)", background: "rgba(12,14,18,0.97)", border: "1px solid rgba(132,204,22,0.22)", borderRadius: 22, boxShadow: "0 30px 80px rgba(0,0,0,0.55)", padding: 20, animation: "adSlideUp 0.2s ease" }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 11, letterSpacing: "0.18em", textTransform: "uppercase", color: "#84cc16", fontWeight: 800 }}>Account switch</div>
            <h3 style={{ margin: "8px 0 0", color: "#fff", fontSize: 23, fontWeight: 900 }}>Choose a profile</h3>
          </div>
          <button onClick={onClose} style={{ width: 32, height: 32, borderRadius: 10, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)", color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }} aria-label="Close account switcher">
            <X size={16} />
          </button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
          {accounts.map((account) => {
            const isCurrent = account.id === currentUserId;
            return (
              <button
                key={account.id}
                type="button"
                onClick={() => { if (!isCurrent) onSwitchAccount(account); onClose(); }}
                style={{
                  display: "flex", flexDirection: "column", alignItems: "center", gap: 12,
                  padding: 14, borderRadius: 16, border: isCurrent ? "1px solid rgba(132,204,22,0.5)" : "1px solid rgba(255,255,255,0.08)",
                  background: isCurrent ? "rgba(132,204,22,0.08)" : "rgba(255,255,255,0.02)", cursor: isCurrent ? "default" : "pointer",
                  color: "#fff", textAlign: "center", position: "relative", transition: "transform 0.18s ease, border-color 0.18s ease",
                }}
              >
                <div style={{ width: 60, height: 60, borderRadius: 18, overflow: "hidden", background: "linear-gradient(135deg, #84cc16 0%, #496a1b 100%)", border: "1px solid rgba(132,204,22,0.4)", display: "flex", alignItems: "center", justifyContent: "center", position: "relative" }}>
                  {account.avatar ? <img src={account.avatar} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <span style={{ fontSize: 23, fontWeight: 900, color: "#000" }}>{(account.fullName || "U").charAt(0).toUpperCase()}</span>}
                </div>
                <div style={{ width: "100%" }}>
                  <div style={{ fontWeight: 800, fontSize: 15, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{account.fullName || "User"}</div>
                  <div style={{ marginTop: 4, color: "#8b93a5", fontSize: 12, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>@{account.username || "user"}</div>
                </div>
                {isCurrent ? (
                  <div style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "4px 8px", borderRadius: 999, background: "rgba(132,204,22,0.12)", border: "1px solid rgba(132,204,22,0.32)", color: "#84cc16", fontWeight: 800, fontSize: 11, letterSpacing: "0.05em", textTransform: "uppercase" }}>
                    <Check size={10} /> Active
                  </div>
                ) : (
                  <div style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "4px 8px", borderRadius: 999, background: "rgba(96,165,250,0.1)", border: "1px solid rgba(96,165,250,0.25)", color: "#60a5fa", fontWeight: 800, fontSize: 11, letterSpacing: "0.05em", textTransform: "uppercase" }}>
                    <RefreshCw size={10} /> Switch
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body
  )
);

const DropdownPortal = ({
  anchorRef, profile, avatarUrl, imageLoaded, imageError,
  isValidAvatar, fallbackLetter, onAccount, onBoost, onLogout,
  onImageLoad, onImageError, themeMode, setThemeMode,
  savedAccounts, currentUserId, onSwitchAccount, onRemoveAccount, onAddAccount,
  canAddMore,
  onOpenSwitchModal,
}) => {
  const [pos,           setPos]           = useState({ top:0, left:0 });
  const [accordionOpen, setAccordionOpen] = useState(false);

  const recalc = useCallback(() => {
    if (!anchorRef.current) return;
    const r      = anchorRef.current.getBoundingClientRect();
    const panelW = 240;
    const left   = Math.min(r.left, window.innerWidth - panelW - 8);
    setPos({ top: r.bottom + 8, left: Math.max(8, left) });
  }, [anchorRef]);

  useEffect(() => {
    recalc();
    window.addEventListener("scroll", recalc, true);
    window.addEventListener("resize", recalc);
    return () => {
      window.removeEventListener("scroll", recalc, true);
      window.removeEventListener("resize", recalc);
    };
  }, [recalc]);

  const otherAccounts = savedAccounts.filter(a => a.id !== currentUserId);

  return ReactDOM.createPortal(
    <div className="ad-panel" style={{ top: pos.top, left: pos.left }}>

      {/* ── Profile card / accordion trigger ── */}
      <button
        className={`ad-profile-card ad-profile-accordion${accordionOpen ? " open" : ""}`}
        onClick={() => setAccordionOpen(v => !v)}
        aria-expanded={accordionOpen}
      >
        <div className="ad-mini-avatar">
          <span className="ad-mini-fallback">{fallbackLetter}</span>
          {avatarUrl && typeof avatarUrl === "string" && (
            <img
              key={avatarUrl}
              src={avatarUrl}
              alt=""
              crossOrigin="anonymous"
              onLoad={(event) => { event.currentTarget.style.opacity = "1"; onImageLoad?.(); }}
              onError={(event) => { event.currentTarget.style.display = "none"; onImageError?.(); }}
              style={{ opacity: 0 }}
            />
          )}
        </div>
        <div className="ad-mini-info">
          <p className="ad-mini-name">{profile?.fullName || "User"}</p>
          <p className="ad-mini-user">@{profile?.username || "user"}</p>
          {(profile?.isPro || profile?.verified) && (
            <div className="ad-mini-badges">
              {profile.isPro    && <span className="ad-mini-badge pro"><Crown size={7}/> PRO</span>}
              {profile.verified && <span className="ad-mini-badge verified"><Shield size={7}/> Verified</span>}
            </div>
          )}
        </div>
        <div className={`ad-acc-chevron${accordionOpen ? " open" : ""}`}>
          <ChevronDown size={13} color="#737373"/>
        </div>
      </button>

      {/* ── Account switcher (accordion body) ── */}
      <div className={`ad-switcher${accordionOpen ? " open" : ""}`}>
        <div className="ad-switcher-inner">
          <p className="ad-switcher-title">
            <RefreshCw size={10}/>
            Switch Account
            <span className="ad-switcher-count">{savedAccounts.length}</span>
          </p>

          {savedAccounts.filter(a => a.id === currentUserId).map((acc, i) => (
            <AccountRow
              key={acc.id} account={acc} isCurrent={true}
              onSwitch={() => {}} onRemove={() => {}} idx={i}
            />
          ))}

          {otherAccounts.length > 0 && (
            <>
              <div className="ad-switcher-sep"/>
              {otherAccounts.map((acc, i) => (
                <AccountRow
                  key={acc.id} account={acc} isCurrent={false}
                  onSwitch={onSwitchAccount}
                  onRemove={onRemoveAccount}
                  idx={i + 1}
                />
              ))}
            </>
          )}

          <button
            className="ad-add-account"
            onClick={onAddAccount}
            disabled={!canAddMore}
          >
            <div className="ad-add-icon">
              <Plus size={13} color={canAddMore ? "#84cc16" : "#555"}/>
            </div>
            <span>
              {canAddMore
                ? `Add another account (${savedAccounts.length}/${MAX_ACCOUNTS})`
                : `Max ${MAX_ACCOUNTS} accounts reached`}
            </span>
          </button>
        </div>
      </div>

      <div className="ad-div-shimmer"/>

      {/* ── Trinity Mode Selector ── */}
      <div style={{ padding: "12px 10px 14px", borderBottom: "1px solid #222428", background: "#08090b" }}>
        <p style={{ fontSize: "10px", fontWeight: 800, color: "#b7bcc3", padding: "0 2px 3px", textTransform: "uppercase", letterSpacing: "0.12em", margin: 0 }}>
          Experience Mode
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "7px" }}>
          <TrinitylensButton mode="everyday" label="Main" icon={<Zap size={11}/>} onAccount={onAccount}/>
          <TrinitylensButton mode="web3" label="Web3" icon={<Coins size={11}/>} onAccount={onAccount}/>
          <TrinitylensButton mode="gaming" label="Gaming" icon={<Gamepad2 size={11}/>} onAccount={onAccount}/>
          <TrinitylensButton mode="streaming" label="Stream" icon={<Radio size={11}/>} onAccount={onAccount}/>
        </div>
      </div>

      {setThemeMode && (
        <div style={{ padding: "10px 8px", borderBottom: "1px solid var(--surface-border)" }}>
          <div role="group" aria-label="Color theme" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7 }}>
            {[
              { mode: "light", label: "Light", Icon: Sun, color: "#fbbf24" },
              { mode: "dark", label: "Dark", Icon: Moon, color: "#a3e635" },
            ].map(({ mode, label, Icon, color }) => {
              const active = themeMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setThemeMode(mode)}
                  style={{
                    minWidth: 0, display: "flex", alignItems: "center", gap: 7,
                    padding: "9px 10px", borderRadius: 10,
                    border: `1px solid ${active ? "rgba(132,204,22,0.55)" : "#303238"}`,
                    background: active ? "rgba(132,204,22,0.12)" : "#101113",
                    color: active ? "#d9f99d" : "#b7bcc3", cursor: "pointer",
                    fontSize: 11, fontWeight: 750, fontFamily: "inherit",
                  }}
                >
                  <Icon size={14} color={color} />
                  <span style={{ flex: 1, textAlign: "left" }}>{label}</span>
                  <span style={{ fontSize: 9, fontWeight: 850, color: active ? "#a3e635" : "#737880" }}>{active ? "ON" : "OFF"}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="ad-menu">
        <button className="ad-item account" onClick={onAccount}>
          <div className="ad-item-icon ad-icon-account"><User size={15} color="#84cc16"/></div>
          <span className="ad-item-label">Account</span>
          <span className="ad-item-arrow">›</span>
        </button>
        <button className="ad-item boost" onClick={onBoost}>
          <div className="ad-item-icon ad-icon-boost"><Crown size={15} color="#fbbf24"/></div>
          <span className="ad-item-label">Profile Upgrade</span>
          <span className="ad-item-arrow">›</span>
        </button>
        <div className="ad-div-danger">
          <div className="ad-div-danger-line"/>
          <div className="ad-div-danger-dot"/>
          <div className="ad-div-danger-line"/>
        </div>
        <button className="ad-item logout" onClick={onLogout}>
          <div className="ad-item-icon ad-icon-logout"><LogOut size={15} color="#ef4444"/></div>
          <span className="ad-item-label">Sign Out</span>
          <span className="ad-item-arrow">›</span>
        </button>
      </div>
    </div>,
    document.body
  );
};

// ── Main Component ────────────────────────────────────────────────────────────
const AvatarDropdown = ({
  profile, userId, avatarUrl, fallbackLetter,
  isValidAvatar, imageLoaded, imageError,
  onImageLoad, onImageError,
  onOpenAccount, onOpenBoost, onSignOut,
  boostTier, boostThemeId,
  themeMode = "dark", setThemeMode,
  isMobile = false,
}) => {
  const [open,              setOpen]              = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showAddOverlay,    setShowAddOverlay]    = useState(false);
  const [showSwitchModal,   setShowSwitchModal]   = useState(false);
  const [savedAccounts,     setSavedAccounts]     = useState(() => loadAccounts());

  const wrapRef = useRef(null);
  const btnRef  = useRef(null);

  // ── Sync current user into saved accounts ─────────────────────────────────
  useEffect(() => {
    if (!userId || !profile) return;
    const accounts = loadAccounts();
    const exists   = accounts.find(a => a.id === userId);

    const currentEntry = {
      id:       userId,
      fullName: profile.fullName || "User",
      username: profile.username || "user",
      avatar:   avatarUrl || null,
      isPro:    profile.isPro    || false,
      verified: profile.verified || false,
    };

    let updated;
    if (!exists) {
      updated = [currentEntry, ...accounts];
    } else {
      // Merge — preserve any fields the AddAccountOverlay stored (avatarId etc.)
      updated = accounts.map(a =>
        a.id === userId ? { ...a, ...currentEntry } : a
      );
    }

    saveAccountsToStorage(updated);
    setSavedAccounts(updated);
  }, [userId, profile?.fullName, profile?.username, avatarUrl]); // eslint-disable-line

  // Initial load
  useEffect(() => { setSavedAccounts(loadAccounts()); }, []);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (wrapRef.current?.contains(e.target)) return;
      if (e.target.closest?.(".ad-panel")) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("touchstart", handler);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("touchstart", handler);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const h = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, [open]);

  const handleLogout = async () => {
    setShowLogoutConfirm(false);
    try { await supabase.auth.signOut(); } catch {}
    if (typeof onSignOut === "function") onSignOut();
  };

  const handleSwitchAccount = async (account) => {
    try {
      // Save hint before signing out so login screen can pre-fill
      localStorage.setItem(
        "grova_switch_hint",
        JSON.stringify({ id: account.id, username: account.username }),
      );
      await supabase.auth.signOut();
      if (typeof onSignOut === "function") onSignOut();
    } catch (err) { console.error(err); }
  };

  const handleRemoveAccount = (id) => {
    const updated = savedAccounts.filter(a => a.id !== id);
    saveAccountsToStorage(updated);
    setSavedAccounts(updated);
  };

  const handleAddAccount = () => {
    setOpen(false);
    setShowAddOverlay(true);
  };

  const handleAddOverlayClose = () => {
    setShowAddOverlay(false);
    // Reload from localStorage — overlay may have added new accounts
    setSavedAccounts(loadAccounts());
  };

  const canAddMore = savedAccounts.length < MAX_ACCOUNTS;
  const sz  = isMobile ? 44 : 56;
  const fSz = isMobile ? 16 : 19;

  return (
    <>
      <style>{`
        @keyframes adFadeIn  { from{opacity:0} to{opacity:1} }
        @keyframes adSlideUp {
          from { opacity:0; transform:translate(-50%,-46%) scale(0.93) }
          to   { opacity:1; transform:translate(-50%,-50%) scale(1)    }
        }
        @keyframes adDropIn {
          0%   { opacity:0; transform:translateY(-12px) scale(0.94); }
          65%  { opacity:1; transform:translateY(2px)   scale(1.01); }
          100% { opacity:1; transform:translateY(0)     scale(1);    }
        }
        @keyframes adItemIn {
          from { opacity:0; transform:translateX(-8px); }
          to   { opacity:1; transform:translateX(0);    }
        }
        @keyframes adAccIn {
          from { opacity:0; transform:translateY(-6px); }
          to   { opacity:1; transform:translateY(0);    }
        }
        @keyframes adShimmer {
          0%   { background-position:-300% center; }
          100% { background-position: 300% center; }
        }
        @keyframes adDotPulse {
          0%,100% { opacity:0.25; transform:scale(0.7); }
          50%     { opacity:1;    transform:scale(1.3); }
        }

        .ad-wrap { position:relative; }

        .ad-avatar-btn {
          position:relative; border-radius:50%;
          border:1px solid rgba(255,255,255,.16);
          background:rgba(10,14,12,.92);
          display:flex; align-items:center; justify-content:center;
          cursor:pointer;
          transition:transform 0.2s, box-shadow 0.2s, border-color 0.2s;
          flex-shrink:0;
          padding:0;
          box-shadow:0 4px 16px rgba(0,0,0,.34);
        }
        .ad-avatar-btn:hover  { transform:scale(1.05); box-shadow:0 0 18px rgba(132,204,22,0.22); border-color:rgba(163,230,53,.55); }
        .ad-avatar-btn:active { transform:scale(0.95); }
        .ad-avatar-btn.open   { border-color:rgba(163,230,53,.62); box-shadow:0 0 18px rgba(132,204,22,0.25); }
        .ad-chevron { position:absolute; bottom:-3px; right:-3px; width:15px; height:15px; background:#000; border:1.5px solid rgba(132,204,22,0.55); border-radius:50%; display:flex; align-items:center; justify-content:center; z-index:10; transition:transform 0.25s; pointer-events:none; }
        .ad-chevron.open { transform:rotate(180deg); }

        .ad-panel {
          position:fixed; width:320px; max-width:calc(100vw - 24px);
          background:var(--panel);
          border:1px solid rgba(132,204,22,0.18);
          border-radius:18px; overflow:hidden;
          box-shadow: 0 24px 70px rgba(0,0,0,0.15), 0 0 0 1px rgba(132,204,22,0.06), inset 0 1px 0 rgba(255,255,255,0.04);
          animation:adDropIn 0.28s cubic-bezier(0.34,1.4,0.64,1) both;
          z-index:999990;
        }

        .ad-profile-card {
          width:100%; display:flex; align-items:center; gap:11px;
          padding:14px 14px 13px;
          background:linear-gradient(135deg,rgba(132,204,22,0.08) 0%,rgba(132,204,22,0.01) 100%);
          border:none; cursor:pointer; text-align:left;
          transition:background 0.2s; position:relative;
        }
        .ad-profile-card:hover { background:linear-gradient(135deg,rgba(132,204,22,0.13) 0%,rgba(132,204,22,0.04) 100%); }
        .ad-profile-card.open  { background:linear-gradient(135deg,rgba(132,204,22,0.14) 0%,rgba(132,204,22,0.05) 100%); }
        .ad-profile-card::after {
          content: 'tap to switch accounts';
          position:absolute; bottom:5px; right:34px;
          font-size:calc((8px) + 1px); color:rgba(132,204,22,0.35); font-weight:600;
          letter-spacing:0.3px; text-transform:uppercase; transition:opacity 0.2s;
        }
        .ad-profile-card.open::after { opacity:0; }

        .ad-mini-avatar { width:38px; height:38px; border-radius:11px; background:linear-gradient(135deg,#84cc16 0%,#4d7c0f 100%); border:1.5px solid rgba(132,204,22,0.4); overflow:hidden; flex-shrink:0; position:relative; display:flex; align-items:center; justify-content:center; }
        .ad-mini-fallback { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; font-size:calc((16px) + 1px); font-weight:800; color:#000; z-index:1; }
        .ad-mini-avatar img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; z-index:2; transition:opacity 0.3s; }
        .ad-mini-info { flex:1; min-width:0; }
        .ad-mini-name { font-size:calc((13px) + 1px); font-weight:800; color:#fff; margin:0 0 1px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:120px; }
        .ad-mini-user { font-size:calc((11px) + 1px); color:#84cc16; font-weight:600; margin:0; }
        .ad-mini-badges { display:flex; align-items:center; gap:4px; margin-top:3px; }
        .ad-mini-badge { display:inline-flex; align-items:center; gap:3px; padding:1px 6px; border-radius:5px; font-size:calc((9px) + 1px); font-weight:800; }
        .ad-mini-badge.pro      { background:rgba(251,191,36,0.14); border:1px solid rgba(251,191,36,0.35); color:#fbbf24; }
        .ad-mini-badge.verified { background:rgba(132,204,22,0.1);  border:1px solid rgba(132,204,22,0.28); color:#84cc16; }
        .ad-acc-chevron { flex-shrink:0; transition:transform 0.28s cubic-bezier(0.34,1.56,0.64,1); margin-left:2px; }
        .ad-acc-chevron.open { transform:rotate(180deg); }

        .ad-switcher { max-height:0; overflow:hidden; transition:max-height 0.32s cubic-bezier(0.4,0,0.2,1), opacity 0.25s; opacity:0; background:var(--panel); border-top:1px solid transparent; }
        .ad-switcher.open { max-height:280px; opacity:1; border-top-color:rgba(132,204,22,0.1); }
        .ad-switcher-inner { padding:10px 10px 6px; }
        .ad-switcher-title { display:flex; align-items:center; gap:5px; font-size:calc((9px) + 1px); font-weight:800; color:var(--text-secondary); text-transform:uppercase; letter-spacing:1px; margin-bottom:8px; padding:0 2px; }
        .ad-switcher-count { margin-left:auto; background:rgba(132,204,22,0.1); border:1px solid rgba(132,204,22,0.2); color:#84cc16; border-radius:8px; padding:0 5px; font-size:calc((9px) + 1px); }
        .ad-switcher-sep { height:1px; background:var(--surface-border); margin:6px 0; }

        .ad-acc-row { display:flex; align-items:center; gap:9px; padding:8px 6px; border-radius:10px; transition:background 0.18s; animation:adAccIn 0.2s ease both; }
        .ad-acc-row:hover { background:var(--surface-strong); }
        .ad-acc-avatar { width:30px; height:30px; border-radius:9px; display:flex; align-items:center; justify-content:center; font-size:calc((13px) + 1px); font-weight:800; color:#000; flex-shrink:0; overflow:hidden; position:relative; border:1.5px solid rgba(132,204,22,0.25); }
        .ad-acc-avatar img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
        .ad-acc-avatar span { position:relative; z-index:1; }
        .ad-acc-active-dot { position:absolute; bottom:-2px; right:-2px; width:8px; height:8px; background:#84cc16; border-radius:50%; border:1.5px solid var(--panel); box-shadow:0 0 6px rgba(132,204,22,0.6); }
        .ad-acc-info { flex:1; min-width:0; }
        .ad-acc-name { font-size:calc((12px) + 1px); font-weight:700; color:#e5e5e5; margin:0 0 1px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
        .ad-acc-user { font-size:calc((10px) + 1px); color:#525252; font-weight:600; margin:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
        .ad-acc-actions { display:flex; align-items:center; gap:4px; flex-shrink:0; }
        .ad-acc-current-badge { display:inline-flex; align-items:center; gap:3px; padding:2px 7px; background:rgba(132,204,22,0.1); border:1px solid rgba(132,204,22,0.25); border-radius:8px; font-size:calc((9px) + 1px); font-weight:800; color:#84cc16; }
        .ad-acc-switch-btn { display:inline-flex; align-items:center; gap:3px; padding:3px 8px; background:rgba(96,165,250,0.08); border:1px solid rgba(96,165,250,0.25); border-radius:8px; font-size:calc((9px) + 1px); font-weight:800; color:#60a5fa; cursor:pointer; transition:all 0.18s; }
        .ad-acc-switch-btn:hover { background:rgba(96,165,250,0.16); }
        .ad-acc-remove-btn { display:inline-flex; align-items:center; justify-content:center; width:22px; height:22px; background:rgba(239,68,68,0.06); border:1px solid rgba(239,68,68,0.15); border-radius:7px; color:#ef444480; cursor:pointer; transition:all 0.18s; }
        .ad-acc-remove-btn:hover { background:rgba(239,68,68,0.14); color:#ef4444; }

        .ad-add-account { width:100%; display:flex; align-items:center; gap:8px; padding:8px 6px; border-radius:10px; border:1px dashed rgba(132,204,22,0.2); background:transparent; cursor:pointer; transition:all 0.2s; margin-top:4px; color:var(--text-secondary); font-size:calc((11px) + 1px); font-weight:700; }
        .ad-add-account:hover:not(:disabled) { border-color:rgba(132,204,22,0.4); background:rgba(132,204,22,0.05); color:#84cc16; }
        .ad-add-account:disabled { opacity:0.3; cursor:not-allowed; }
        .ad-add-icon { width:22px; height:22px; border-radius:7px; background:rgba(132,204,22,0.08); border:1px solid rgba(132,204,22,0.2); display:flex; align-items:center; justify-content:center; }

        .ad-div-shimmer { position:relative; height:1px; background:linear-gradient(90deg,transparent 0%,rgba(132,204,22,0.08) 10%,rgba(132,204,22,0.55) 50%,rgba(132,204,22,0.08) 90%,transparent 100%); background-size:300% auto; animation:adShimmer 2.8s linear infinite; }
        .ad-div-shimmer::before,.ad-div-shimmer::after { content:''; position:absolute; top:50%; transform:translateY(-50%); width:4px; height:4px; border-radius:50%; background:#84cc16; box-shadow:0 0 8px 2px rgba(132,204,22,0.7); }
        .ad-div-shimmer::before { left:12px;  animation:adDotPulse 2s ease-in-out infinite 0s; }
        .ad-div-shimmer::after  { right:12px; animation:adDotPulse 2s ease-in-out infinite 1s; }

        .ad-menu { padding:8px; display:flex; flex-direction:column; gap:3px; }
        .ad-item { display:flex; align-items:center; gap:10px; padding:12px 14px; border-radius:12px; border:1px solid rgba(255,255,255,0.07); cursor:pointer; transition:all 0.18s; text-align:left; width:100%; animation:adItemIn 0.22s ease both; }
        .ad-item:nth-child(1) { animation-delay:0.04s; }
        .ad-item:nth-child(3) { animation-delay:0.09s; }
        .ad-item.account { background:rgba(132,204,22,0.07); border-color:rgba(132,204,22,0.18); }
        .ad-item.account:hover { background:rgba(132,204,22,0.14); border-color:rgba(132,204,22,0.4); transform:translateX(2px); box-shadow:0 4px 16px rgba(132,204,22,0.15); }
        .ad-item.boost { background:rgba(251,191,36,0.07); border-color:rgba(251,191,36,0.18); }
        .ad-item.boost:hover { background:rgba(251,191,36,0.14); border-color:rgba(251,191,36,0.4); transform:translateX(2px); box-shadow:0 4px 16px rgba(251,191,36,0.12); }
        .ad-item.logout  { background:rgba(239,68,68,0.07); border-color:rgba(239,68,68,0.18); }
        .ad-item.logout:hover { background:rgba(239,68,68,0.13); border-color:rgba(239,68,68,0.4); transform:translateX(2px); box-shadow:0 4px 16px rgba(239,68,68,0.12); }
        .ad-item-icon { width:30px; height:30px; border-radius:8px; display:flex; align-items:center; justify-content:center; flex-shrink:0; transition:all 0.18s; }
        .ad-icon-account { background:rgba(132,204,22,0.12); border:1px solid rgba(132,204,22,0.25); }
        .ad-icon-boost  { background:rgba(251,191,36,0.12); border:1px solid rgba(251,191,36,0.25); }
        .ad-icon-logout  { background:rgba(239,68,68,0.1);  border:1px solid rgba(239,68,68,0.25); }
        .ad-item:hover .ad-icon-account { background:rgba(132,204,22,0.22); }
        .ad-item:hover .ad-icon-boost  { background:rgba(251,191,36,0.22); }
        .ad-item:hover .ad-icon-logout  { background:rgba(239,68,68,0.18); }
        .ad-item-label { flex:1; font-size:calc((13px) + 1px); font-weight:800; letter-spacing:0.1px; }
        .ad-item.account .ad-item-label { color:#c4f07c; }
        .ad-item.boost .ad-item-label { color:#f9d66b; }
        .ad-item.logout  .ad-item-label { color:#f87171; }
        .ad-item-arrow { font-size:calc((16px) + 1px); line-height:1; font-weight:300; transition:transform 0.18s, opacity 0.18s; opacity:0.35; }
        .ad-item.account .ad-item-arrow { color:#84cc16; }
        .ad-item.boost .ad-item-arrow { color:#fbbf24; }
        .ad-item.logout  .ad-item-arrow { color:#ef4444; }
        .ad-item:hover .ad-item-arrow { opacity:1; transform:translateX(3px); }

        .ad-div-danger { display:flex; align-items:center; gap:6px; padding:1px 4px; }
        .ad-div-danger-line { flex:1; height:1px; background:linear-gradient(90deg,transparent,rgba(239,68,68,0.2),transparent); }
        .ad-div-danger-dot  { width:3px; height:3px; border-radius:50%; background:rgba(239,68,68,0.35); box-shadow:0 0 4px rgba(239,68,68,0.4); animation:adDotPulse 2.4s ease-in-out infinite; }
      `}</style>

      <div className="ad-wrap" ref={wrapRef}>
        <button
          ref={btnRef}
          className={`ad-avatar-btn${open ? " open" : ""}`}
          style={{
            width: sz, height: sz,
            boxShadow:`0 0 ${isMobile ? "12px" : "18px"} rgba(132,204,22,0.35)`,
          }}
          onClick={() => setOpen(v => !v)}
          aria-label="Account menu"
          aria-expanded={open}
        >
          <BoostAvatarRing
            tier={boostTier}
            themeId={boostThemeId}
            size={sz - 6}
            src={isValidAvatar ? avatarUrl : null}
            letter={fallbackLetter}
            showBadge={false}
            borderRadius="circle"
            style={{ pointerEvents: "none" }}
          />
          <div className={`ad-chevron${open ? " open" : ""}`}>
            <ChevronDown size={8} color="#84cc16" strokeWidth={3}/>
          </div>
        </button>

        {open && (
          <DropdownPortal
            anchorRef={btnRef}
            profile={profile}
            avatarUrl={avatarUrl}
            imageLoaded={imageLoaded}
            imageError={imageError}
            isValidAvatar={isValidAvatar}
            onImageLoad={onImageLoad}
            onImageError={onImageError}
            themeMode={themeMode}
            setThemeMode={setThemeMode}
            fallbackLetter={fallbackLetter}
            savedAccounts={savedAccounts}
            currentUserId={userId}
            canAddMore={canAddMore}
            onAccount={() => { setOpen(false); onOpenAccount?.(); }}
            onBoost={() => { setOpen(false); onOpenBoost?.(); }}
            onLogout={() => { setOpen(false); setShowLogoutConfirm(true); }}
            onSwitchAccount={handleSwitchAccount}
            onRemoveAccount={handleRemoveAccount}
            onAddAccount={handleAddAccount}
            onOpenSwitchModal={() => { setOpen(false); setShowSwitchModal(true); }}
          />
        )}
      </div>

      {showSwitchModal && (
        <SwitchAccountModal
          accounts={savedAccounts}
          currentUserId={userId}
          onClose={() => setShowSwitchModal(false)}
          onSwitchAccount={(account) => {
            setShowSwitchModal(false);
            handleSwitchAccount(account);
          }}
        />
      )}

      {showLogoutConfirm && (
        <LogoutConfirm
          onConfirm={handleLogout}
          onCancel={() => setShowLogoutConfirm(false)}
        />
      )}

      {showAddOverlay && (
        <AddAccountOverlay
          onClose={handleAddOverlayClose}
          currentUserId={userId}
        />
      )}
    </>
  );
};

export default AvatarDropdown;