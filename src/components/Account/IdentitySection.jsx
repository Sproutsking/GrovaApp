// src/components/Account/IdentitySection.jsx — v4 REAL_OAUTH
// ============================================================================
// WHAT'S NEW vs v3:
//   [OAUTH-1] Real OAuth popup linking — same pattern as AddAccountOverlay.
//             Clicking "Link" opens a popup that runs an OAuth flow for that
//             platform specifically, captures the access token, and stores it
//             in `connections` + `tokens` tables.
//   [OAUTH-2] Auto-import existing Supabase identities on mount — if user
//             signed in via X, their X identity is automatically linked.
//   [OAUTH-3] Connected indicator shows platform username when available.
//   [OAUTH-4] Disconnect properly revokes tokens before marking as revoked.
//   [OAUTH-5] Deep link fallback shown if popup is blocked.
//
// v4.1 CARD-LAYOUT PASS:
//   [CARD-1] Card body switched from flex to a fixed grid (icon / text / action)
//             so the icon, name, and button line up on the same axis on every
//             row instead of the button drifting or wrapping.
//   [CARD-2] Removed the per-card category pill — it duplicated the section
//             header directly above the grid (SOCIAL / VISUAL / etc.) and was
//             crowding the platform name for no new information.
//   [CARD-3] Action column is a fixed width, so "Link" / "Reconnect" / "Unlink"
//             render as the same-size control instead of stretching to fill
//             the row on narrow screens.
//   [CARD-4] Fixed a contrast bug: "Not linked" status text and the connect
//             note were set to near-black (#3a3a3a / #2a2a2a) on a dark
//             background — effectively invisible. Bumped both to a legible
//             muted gray in line with the rest of the palette.
//   [CARD-5] Removed the dead .idPdesc paragraph (class was display:none;
//             description was never actually shown).
//
// v4.2 CARD-REFINE PASS:
//   [CARD-6] Card is now a true 3-column row (icon / name+meta / action) on a
//             single line, so the icon sits left, the name+status block is
//             vertically centered, and the action button is pinned to the
//             right edge instead of dropping to a second row.
//   [CARD-7] Icon shrunk (42px → 34px, 38px → 30px on mobile) so it takes up
//             less of the card and the text block gets more room.
//   [CARD-8] Card padding tightened (14px 16px → 11px 12px) so more of the
//             card is content, not empty margin.
//   [CARD-9] Added a hairline divider between the platform name and the
//             status/handle line to separate the two text rows cleanly.
//
// v4.3 ICON+CHIP PASS:
//   [CARD-10] Removed the per-card "connect note" line — was eating a row
//              of vertical space for a hint that didn't earn it.
//   [CARD-11] Status is now a compact pill (idStatusChip) instead of a full
//              text row — near-zero padding, colored from the platform's
//              own accent, sized to the label instead of stretching.
//   [CARD-12] The connected handle now sits directly under the status pill
//              on its own tight line ("account connected"), instead of
//              inline next to the status label — reads cleaner, costs less
//              width, and needs no extra divider since the name→meta
//              divider above it already does that job.
//   [CARD-13] Swapped the letter-monogram icon for each platform's real
//              brand mark. Uses lucide-react's built-in brand icons where
//              exact (GitHub, LinkedIn, Facebook, Instagram, YouTube,
//              Twitch) and react-icons/si (Simple Icons) for the rest
//              (Google, Apple, Discord, Reddit, X, TikTok, Telegram) since
//              Lucide doesn't ship accurate marks for those. Falls back to
//              meta.letter for anything not in the map, so unknown/future
//              platforms never render blank.
//              ⚠ NEW DEPENDENCY: requires `react-icons` — run
//              `npm install react-icons` if it isn't already in the project.
// ============================================================================

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Globe, CheckCircle, AlertCircle, Clock,
  RefreshCw, BarChart2, Shield, Zap, Layers, X,
  Github,
} from "lucide-react";
import {
  FaGoogle, FaApple, FaFacebookF, FaThreads, FaPinterestP, FaSpotify,
  FaLinkedinIn, FaYoutube, FaTwitch, FaTelegram, FaXTwitter,
  FaInstagram, FaDiscord, FaRedditAlien, FaSteam, FaXbox,
  FaKickstarter,
} from "react-icons/fa6";
import {
  SiTiktok, SiSubstack, SiPlaystation, SiEpicgames, SiRoblox,
  SiGitlab, SiNotion, SiFigma, SiBitbucket,
} from "react-icons/si";
import { supabase } from "../../services/config/supabase";
import socialConnectService from "../../services/distribution/socialConnectService";
import { CONNECTOR_DEFINITIONS } from "../../services/connectors/connectorRegistry";
import { useAccountLinking } from "../../contexts/AccountLinkingContext";
import walletIdentityService from "../../services/identity/walletIdentityService";
import { getDetectedWallets } from "../../services/wallet/walletDiscovery";
import { notifySavedSuccessfully } from "../../contexts/ToastContext";

// ── Real brand icon per platform key ──────────────────────────────────────────
// Keyed to match CONNECTOR_DEFINITIONS keys. Add new entries here as new
// platforms are onboarded; anything missing quietly falls back to the
// platform's letter monogram (meta.letter) so nothing renders blank.
export const PLATFORM_ICONS = {
  google:     FaGoogle,
  apple:      FaApple,
  github:     Github,
  gitlab:     SiGitlab,
  bitbucket:  SiBitbucket,
  figma:      SiFigma,
  notion:     SiNotion,
  linkedin:   FaLinkedinIn,
  discord:    FaDiscord,
  reddit:     FaRedditAlien,
  facebook:   FaFacebookF,
  instagram:  FaInstagram,
  youtube:    FaYoutube,
  twitch:     FaTwitch,
  twitter:    FaXTwitter,
  x:          FaXTwitter,
  tiktok:     SiTiktok,
  telegram:   FaTelegram,
  threads:    FaThreads,
  pinterest:  FaPinterestP,
  spotify:    FaSpotify,
  substack:   SiSubstack,
  kick:       FaKickstarter,
  steam:      FaSteam,
  xbox:       FaXbox,
  playstation: SiPlaystation,
  epic:       SiEpicgames,
  roblox:     SiRoblox,
};

// Safe import
const safeTimeout = (promise, ms = 12000) => {
  try {
    const { default: withTimeout } = require("../../services/shared/requestUtils");
    return withTimeout(promise, ms);
  } catch {
    return promise;
  }
};

// ── Platform definitions (single source of truth) ────────────────────────────
export const PLATFORMS = CONNECTOR_DEFINITIONS;

export const getIdentityConnectionStatus = (connection) => {
  if (!connection) return "none";
  if (connection.auth_status === "revoked") return "revoked";
  return connection.auth_status === "active" ? "active" : "expired";
};

// ── CSS ───────────────────────────────────────────────────────────────────────
const CSS = `
  @keyframes idIn    { from{opacity:0;transform:translateY(10px)} to{opacity:1;transform:translateY(0)} }
  @keyframes idSpin  { to{transform:rotate(360deg)} }
  @keyframes idPulse { 0%,100%{opacity:1} 50%{opacity:.35} }
  @keyframes idSlide { from{opacity:0;transform:translateY(-6px)} to{opacity:1;transform:translateY(0)} }

  .idRoot {
    padding: 20px 20px 40px;
    display: flex; flex-direction: column; gap: 24px;
    animation: idIn .32s ease both;
  }

  /* ── Hero ── */
  .idHero {
    position: relative; overflow: hidden;
    background: linear-gradient(135deg,
      rgba(99,102,241,.13) 0%, rgba(139,92,246,.08) 55%, rgba(16,185,129,.05) 100%);
    border: 1px solid rgba(139,92,246,.28);
    border-radius: 22px; padding: 24px 22px 22px;
  }
  .idHero::after {
    content:""; pointer-events:none;
    position:absolute; top:-80px; right:-80px;
    width:240px; height:240px; border-radius:50%;
    background:radial-gradient(circle,rgba(139,92,246,.15) 0%,transparent 65%);
  }
  .idHeroEyebrow {
    display:flex; align-items:center; gap:7px;
    font-size:calc((10px) + 1px); font-weight:800; text-transform:uppercase;
    letter-spacing:.9px; color:#818cf8; margin-bottom:10px;
  }
  .idHeroTitle {
    font-size:calc((20px) + 1px); font-weight:900; color:#f5f5f5;
    margin:0 0 8px; line-height:1.2;
  }
  .idHeroTitle em { font-style:normal; color:#c4b5fd; }
  .idHeroBody {
    font-size:calc((12.5px) + 1px); color:#d6dde7; line-height:1.7;
    margin:0 0 18px; max-width:480px;
  }
  .idStats { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; }
  .idStat {
    text-align:center; padding:12px 6px;
    background:rgba(255,255,255,.035); border:1px solid rgba(255,255,255,.07);
    border-radius:12px; transition:border-color .2s;
  }
  .idStat:hover { border-color:rgba(139,92,246,.3); }
  .idStatV { font-size:calc((24px) + 1px); font-weight:900; color:#c4b5fd; line-height:1; margin-bottom:4px; }
  .idStatL { font-size:calc((10px) + 1px); color:#dfe7f2; font-weight:700; text-transform:uppercase; letter-spacing:.5px; }

  /* ── Section label ── */
  .idLabel {
    display:flex; align-items:center; gap:6px;
    font-size:calc((10px) + 1px); font-weight:800; color:#dfe7f2;
    text-transform:uppercase; letter-spacing:.7px; margin:0 0 10px;
  }

  /* ── How it works ── */
  .idHow {
    background:rgba(255,255,255,.02);
    border:1px solid rgba(255,255,255,.06);
    border-radius:16px; padding:18px 20px;
  }
  .idHowSteps { display:flex; margin-top:14px; position:relative; }
  .idHowSteps::before {
    content:""; position:absolute; top:17px; left:0; right:0; height:1px;
    background:linear-gradient(90deg,transparent,rgba(139,92,246,.25) 20%,rgba(132,204,22,.25) 80%,transparent);
  }
  .idHowStep { flex:1; display:flex; flex-direction:column; align-items:center; text-align:center; gap:8px; padding:0 6px; }
  .idHowNum {
    width:34px; height:34px; border-radius:50%;
    display:flex; align-items:center; justify-content:center;
    font-size:calc((12px) + 1px); font-weight:900; color:#c4b5fd;
    background:#0a0a0b; border:1px solid rgba(255,255,255,.1);
    position:relative; z-index:1;
  }
  .idHowText { font-size:calc((11px) + 1px); color:#dfe7f2; line-height:1.55; }

  /* ── Platform cards ── */
  .idGrid { display:grid; grid-template-columns:1fr; gap:8px; }
  @media(min-width:768px) { .idGrid { grid-template-columns:repeat(2, 1fr); } }
  .idCard {
    position:relative; overflow:hidden;
    background:#111315;
    border:1px solid #292e33;
    border-radius:16px; padding:0;
    display:flex; flex-direction:column; min-width:0;
    box-shadow:0 8px 22px rgba(0,0,0,.28);
    transition:border-color .2s, transform .14s, box-shadow .2s;
  }
  .idCard:hover { transform:translateY(-2px); border-color:rgba(255,255,255,.17); box-shadow:0 12px 28px rgba(0,0,0,.22); }
  .idCard::before {
    content:""; position:absolute; left:0; right:0; top:0; height:2px;
    opacity:0; transition:opacity .2s;
    background:var(--cAccent,transparent);
  }
  .idCard.scActive  { border-color:#3c521d; background:#11170d; }
  .idCard.scActive::before  { --cAccent:#84cc16; opacity:1; }
  .idCard.scExpired { border-color:#57431b; background:#19150d; }
  .idCard.scExpired::before { --cAccent:#f59e0b; opacity:1; }
  .idCard.scSoon    { opacity:.62; }

  .idCardHead {
    min-height:58px; display:flex; align-items:center; gap:11px;
    padding:12px 15px; border-bottom:1px solid rgba(255,255,255,.09);
  }
  .idIcon {
    width:36px; height:36px; border-radius:11px;
    display:flex; align-items:center; justify-content:center;
    font-size:calc((14px) + 1px); font-weight:900; border:1px solid;
    font-style:normal; transition:transform .18s;
    flex-shrink:0; grid-row:1 / span 2;
  }
  .idCard:hover .idIcon { transform:scale(1.06); }
  .idPname {
    min-width:0; font-size:calc((13px) + 1px); font-weight:800; color:#f8fafc; margin:0;
    white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
  }
  .idConnection {
    min-height:64px; padding:12px 15px; display:flex; flex-direction:column;
    justify-content:center; gap:5px; border-bottom:1px solid rgba(255,255,255,.09);
  }
  .idConnectionLabel { color:#7d8590; font-size:10px; font-weight:700; letter-spacing:.55px; text-transform:uppercase; }
  .idConnectionValue { min-width:0; color:#dce3ed; font-size:12px; line-height:1.4; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .idConnectionValue.idAccountEmpty { color:#7d8590; }
  .idConnectionNote { color:#a1a1aa; font-size:10px; line-height:1.45; }
  .idActions {
    display:grid; grid-template-columns:1fr; align-items:center; gap:8px;
    padding:12px 15px 15px; background:#0d0f11;
  }
  .idActions.idActionsSplit { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .idActions .btnConnected { grid-column:1 / -1; }
  .idCard > .idBtn,
  .idCard > .idSoonBadge { margin:12px 15px 15px; align-self:stretch; }

  /* ── Action buttons ── */
  .idBtn {
    width:100%; min-width:0; max-width:100%; display:inline-flex; align-items:center; justify-content:center; gap:7px;
    padding:10px 11px; min-height:40px; box-sizing:border-box; border-radius:10px; border:1px solid #3a424a;
    background:#242a30; color:#f1f5f9;
    font-size:11px; line-height:1.15; font-weight:800; cursor:pointer; white-space:nowrap;
    font-family:inherit; transition:background .14s, transform .1s, border-color .14s, box-shadow .14s;
  }
  .idBtn:hover:not(:disabled) { background:#343c44; border-color:#56616c; box-shadow:0 3px 10px rgba(0,0,0,.22); }
  .idBtn:active:not(:disabled) { transform:translateY(1px); }
  .idBtn:focus-visible { outline:2px solid #e2e8f0; outline-offset:2px; }
  .idBtn:disabled { opacity:.68; cursor:not-allowed; }
  .idBtn.btnLink {
    padding:12px 16px; min-height:42px;
    border-color:#e2e8f0; background:#cbd5e1; color:#111827;
    box-shadow:inset 0 1px 0 rgba(255,255,255,.55),0 4px 12px rgba(0,0,0,.2);
  }
  .idBtn.btnLink:hover:not(:disabled) { background:#e2e8f0; border-color:#f8fafc; }
  .idBtn.btnConnected {
    padding:10px 16px; min-height:42px;
    border-color:#65a30d; background:#4d7c0f; color:#f7fee7;
    box-shadow:inset 0 1px 0 rgba(255,255,255,.13);
    cursor:default; opacity:1;
  }
  .idBtn.btnDisconnect { border-color:#7f1d1d; background:#501b1b; color:#fecaca; }
  .idBtn.btnDisconnect:hover:not(:disabled) { border-color:#b91c1c; background:#702020; }
  .idBtn.btnReconnect { border-color:#a16207; background:#69440a; color:#fef3c7; }
  .idBtn.btnReconnect:hover:not(:disabled) { border-color:#d97706; background:#80520a; }
  .idActions .idBtn.btnReconnect,
  .idActions .idBtn.btnDisconnect { padding:9px 10px; min-height:39px; }
  .idActionsSplit .idBtn.btnReconnect,
  .idActionsSplit .idBtn.btnDisconnect { padding-right:7px; padding-left:7px; gap:4px; }
  .idCard > .idBtn { width:auto; padding:12px 16px; min-height:42px; }
  .idSoonBadge {
    display:flex; align-items:center; justify-content:center; min-width:0; flex-shrink:0; text-align:center;
    padding:10px 12px; border-radius:10px; font-size:10px; font-weight:800;
    background:#202428; color:#cbd5e1;
    border:1px solid #343b42; letter-spacing:.4px; text-transform:uppercase;
  }
  .idActionLink { min-width:0; color:#a3e635; font-size:11px; font-weight:700; text-decoration:none; white-space:nowrap; }
  .idActionLink:hover { text-decoration:underline; }

  /* ── Connecting overlay on card ── */
  .idConnecting {
    position:absolute; inset:0; border-radius:14px;
    background:rgba(0,0,0,.7); backdrop-filter:blur(4px);
    display:flex; align-items:center; justify-content:center; gap:10px;
    font-size:calc((12px) + 1px); font-weight:700; color:#c4b5fd;
    animation:idSlide .2s ease;
    z-index:5;
  }

  /* ── Error toast ── */
  .idErrToast {
    position:fixed; bottom:24px; left:50%; transform:translateX(-50%);
    background:#1a0a0a; border:1px solid rgba(239,68,68,.3);
    border-radius:12px; padding:12px 20px;
    display:flex; align-items:center; gap:10px;
    font-size:calc((12.5px) + 1px); color:#f87171; z-index:9999;
    max-width:360px; box-shadow:0 8px 30px rgba(0,0,0,.6);
    animation:idSlide .25s ease;
  }
  .idErrToast button {
    background:none; border:none; color:#f87171; cursor:pointer; padding:0; margin-left:auto;
  }

  /* ── Success toast ── */
  .idSuccToast {
    position:fixed; bottom:24px; left:50%; transform:translateX(-50%);
    background:#0a1a0a; border:1px solid rgba(132,204,22,.3);
    border-radius:12px; padding:12px 20px;
    display:flex; align-items:center; gap:10px;
    font-size:calc((12.5px) + 1px); color:#84cc16; z-index:9999;
    max-width:360px; box-shadow:0 8px 30px rgba(0,0,0,.6);
    animation:idSlide .25s ease;
  }

  /* ── Deep link fallback ── */
  .idDeepLink {
    margin-top:6px;
    background:rgba(245,158,11,.06); border:1px solid rgba(245,158,11,.2);
    border-radius:10px; padding:10px 12px;
    font-size:calc((11px) + 1px); color:#fbbf24; line-height:1.6;
  }
  .idDeepLink a {
    color:#fbbf24; font-weight:700; text-decoration:underline;
  }

  /* ── Table ── */
  .idTableWrap {
    background:rgba(255,255,255,.02);
    border:1px solid rgba(255,255,255,.06);
    border-radius:16px; padding:18px;
  }
  .idTable { width:100%; border-collapse:collapse; margin-top:12px; }
  .idTable th {
    font-size:calc((10px) + 1px); font-weight:700; color:#dfe7f2;
    text-transform:uppercase; letter-spacing:.4px;
    text-align:left; padding:5px 8px;
    border-bottom:1px solid rgba(255,255,255,.06);
  }
  .idTable td {
    font-size:calc((12px) + 1px); color:#cbd5e1; padding:9px 8px;
    border-bottom:1px solid rgba(255,255,255,.04); vertical-align:middle;
  }
  .idTable tr:last-child td { border-bottom:none; }
  .idPill {
    display:inline-flex; align-items:center; gap:4px;
    padding:2px 8px; border-radius:20px; font-size:calc((11px) + 1px); font-weight:700;
  }
  .idPill.ok  { background:rgba(132,204,22,.12); color:#84cc16; }
  .idPill.err { background:rgba(239,68,68,.12);  color:#f87171; }
  .idPill.pnd { background:rgba(245,158,11,.12); color:#fbbf24; }

  /* ── Trust callout ── */
  .idCallout {
    background:rgba(96,165,250,.05); border:1px solid rgba(96,165,250,.14);
    border-radius:14px; padding:14px; display:flex; gap:12px; align-items:flex-start;
  }
  .idCallout p { font-size:calc((12px) + 1px); color:#737373; line-height:1.7; margin:0; }
  .idCallout p strong { color:#93c5fd; }

  .idNotice {
    border-radius:16px; padding:20px;
    display:flex; gap:14px; align-items:flex-start;
  }
  .idNotice.warn { background:rgba(245,158,11,.06); border:1px solid rgba(245,158,11,.2); }
  .idNotice.err  { background:rgba(239,68,68,.06);  border:1px solid rgba(239,68,68,.2);  }
  .idNotice p { font-size:calc((13px) + 1px); color:#d4d4d4; line-height:1.65; margin:0; }
  .idNotice p strong { display:block; margin-bottom:6px; font-size:calc((14px) + 1px); }
  .idNotice .warnTitle { color:#fbbf24; }
  .idNotice .errTitle  { color:#f87171; }

  .idSkel {
    border-radius:14px; background:rgba(255,255,255,.03);
    animation:idPulse 1.7s ease-in-out infinite;
  }
  .idSpin { animation:idSpin .8s linear infinite; }
  .idProfileLink { color:#93c5fd; text-decoration:none; }
  .idProfileLink:hover { text-decoration:underline; }

  @media(max-width:480px){
    .idRoot { padding:14px 14px 32px; gap:18px; }
    .idCardHead { min-height:54px; padding:10px 12px; }
    .idIcon { width:32px; height:32px; font-size:calc((12px) + 1px); border-radius:9px; }
    .idConnection { padding:10px 12px; }
    .idActions { padding:11px 12px 13px; }
    .idCard > .idBtn, .idCard > .idSoonBadge { margin:11px 12px 13px; }
    .idActionsSplit .idBtn.btnReconnect, .idActionsSplit .idBtn.btnDisconnect { padding:9px 5px; font-size:10px; }
  }
  @media(max-width:1100px){
    .idActionsSplit .idBtn.btnReconnect svg,
    .idActionsSplit .idBtn.btnDisconnect svg { display:none; }
  }
`;

// ── Main Component ─────────────────────────────────────────────────────────────
const IdentitySection = ({ userId }) => {
  const [connections,  setConnections]  = useState({});
  const [walletIdentities, setWalletIdentities] = useState([]);
  const [walletIdentityError, setWalletIdentityError] = useState("");
  const [availableWallets, setAvailableWallets] = useState([]);
  const [walletPickerOpen, setWalletPickerOpen] = useState(false);
  const [distStats,    setDistStats]    = useState({});
  const [summary,      setSummary]      = useState({ connected: 0, published: 0 });
  const [loading,      setLoading]      = useState(true);
  const [connecting,   setConnecting]   = useState(null); // platform key being connected
  const [linkingWallet, setLinkingWallet] = useState(null);
  const [busy,         setBusy]         = useState(null);  // platform being disconnected
  const [toast,        setToast]        = useState(null);  // { type, message }
  const [fetchError,   setFetchError]   = useState(null);
  const toastTimer = useRef(null);
  const { openAccountLink } = useAccountLinking();

  // ── Show toast ─────────────────────────────────────────────────────────────
  const showToast = useCallback((type, message, duration = 4000) => {
    clearTimeout(toastTimer.current);
    setToast({ type, message });
    toastTimer.current = setTimeout(() => setToast(null), duration);
  }, []);

  // ── Load data ──────────────────────────────────────────────────────────────
  const load = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      // Auto-import any existing Supabase identities (e.g. signed in via X)
      await socialConnectService.checkAndImportExistingIdentities(userId);

      // Load connections
      const connMap = await socialConnectService.getConnections(userId);
      setConnections(connMap);

      let walletRows = [];
      try {
        walletRows = await walletIdentityService.list(userId);
        setWalletIdentityError("");
      } catch (walletError) {
        setWalletIdentityError(walletError?.message || "Wallet identity linking is temporarily unavailable.");
      }
      setWalletIdentities(walletRows);

      // Load distribution stats (soft fail)
      let distRows = [];
      try {
        const distRes = await safeTimeout(
          supabase.from("post_distribution").select("platform, status").eq("user_id", userId),
          10000
        );
        if (!distRes.error) distRows = distRes.data || [];
      } catch {}

      const statsMap = {};
      distRows.forEach(d => {
        if (!statsMap[d.platform]) statsMap[d.platform] = { success: 0, failed: 0, pending: 0 };
        const k = d.status === "success" ? "success" : d.status === "failed" ? "failed" : "pending";
        statsMap[d.platform][k] = (statsMap[d.platform][k] || 0) + 1;
      });
      setDistStats(statsMap);

      setSummary({
        connected: Object.values(connMap).filter(c => getIdentityConnectionStatus(c) === "active").length + walletRows.length,
        published: distRows.filter(d => d.status === "success").length,
      });
    } catch (err) {
      setFetchError(err?.message || "Failed to load identity data");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => { if (userId) load(); }, [userId, load]);

  // ── Connect platform via OAuth popup ──────────────────────────────────────
  const handleConnect = async (platform) => {
    setConnecting(platform);
    try {
      const result = await openAccountLink({
        userId,
        platform,
        profileUrl: connections[platform]?.connected_via === "profile_link"
          ? connections[platform]?.platform_user_id
          : "",
      });
      if (result?.cancelled) return;
      notifySavedSuccessfully(`${PLATFORMS[platform]?.name || platform} connection updated.`);
      await load();
      window.dispatchEvent(new Event("xeevia:connections-changed"));
    } catch (err) {
      const msg = err?.message || "Connection failed";
      if (msg.includes("Popup was blocked")) {
        showToast("error", "Popup blocked — please allow popups and try again.", 6000);
      } else if (msg.toLowerCase().includes("already linked") || msg.toLowerCase().includes("already exists")) {
        showToast("error", "That provider account is already connected to another Xeevia account. Sign in to that account before managing it.", 7000);
      } else {
        showToast("error", msg, 6000);
      }
    } finally {
      setConnecting(null);
    }
  };

  // ── Disconnect ─────────────────────────────────────────────────────────────
  const handleDisconnect = async (platform) => {
    const meta = PLATFORMS[platform];
    const disablesXPostingOnly = platform === "x" && connections.x?.authIdentityLinked;
    const confirmation = disablesXPostingOnly
      ? "Disable X posting access?\n\nYour X account will remain connected for sign-in."
      : `Disconnect ${meta?.name}?\n\nPosts already published will stay on that platform.`;
    if (!window.confirm(confirmation)) return;

    setBusy(platform);
    try {
      await socialConnectService.unlinkPlatform(userId, platform);
      notifySavedSuccessfully(disablesXPostingOnly
        ? "X posting access disabled. Your X sign-in remains connected."
        : `${meta?.name} disconnected.`);
      await load();
      window.dispatchEvent(new Event("xeevia:connections-changed"));
    } catch (err) {
      showToast("error", err.message || "Failed to disconnect.");
    } finally {
      setBusy(null);
    }
  };

  const openWalletLinker = () => {
    setAvailableWallets(typeof window === "undefined" ? [] : getDetectedWallets(window));
    setWalletPickerOpen((open) => !open);
  };

  const handleLinkWallet = async (wallet) => {
    if (linkingWallet) return;
    setLinkingWallet(wallet.id);
    setWalletPickerOpen(false);
    try {
      await walletIdentityService.link(wallet.chain, wallet.provider, wallet.name);
      notifySavedSuccessfully(`${wallet.name} wallet linked to this account.`);
      await load();
      window.dispatchEvent(new Event("xeevia:connections-changed"));
    } catch (err) {
      const message = err?.message || "Wallet verification failed.";
      showToast("error", /reject|cancel|denied/i.test(message)
        ? "Wallet signature was cancelled."
        : message, 6000);
    } finally {
      setLinkingWallet(null);
    }
  };

  const handleUnlinkWallet = async (wallet) => {
    if (!window.confirm(`Unlink ${wallet.wallet_name || wallet.chain} wallet ${wallet.address}?`)) return;
    setBusy(wallet.id);
    try {
      await walletIdentityService.unlink(userId, wallet.id);
      notifySavedSuccessfully("Wallet identity unlinked.");
      await load();
      window.dispatchEvent(new Event("xeevia:connections-changed"));
    } catch (err) {
      showToast("error", err?.message || "Could not unlink this wallet.", 6000);
    } finally {
      setBusy(null);
    }
  };

  // ── Loading skeleton ───────────────────────────────────────────────────────
  if (loading) return (
    <>
      <style>{CSS}</style>
      <div className="idRoot">
        <div className="idSkel" style={{ height: 200 }} />
        <div className="idSkel" style={{ height: 110 }} />
        {[1,2,3,4].map(i => (
          <div key={i} className="idSkel" style={{ height: 76 }} />
        ))}
      </div>
    </>
  );

  if (fetchError) return (
    <>
      <style>{CSS}</style>
      <div className="idRoot">
        <div className="idNotice err">
          <AlertCircle size={20} color="#f87171" style={{ flexShrink:0, marginTop:2 }} />
          <p><strong className="errTitle">Could not load identity data</strong>{fetchError}</p>
        </div>
        <button onClick={load} style={{
          alignSelf:"flex-start", padding:"10px 20px",
          background:"rgba(239,68,68,.1)", border:"1px solid rgba(239,68,68,.3)",
          borderRadius:10, color:"#f87171", fontWeight:700, cursor:"pointer",
          fontFamily:"inherit", fontSize:14, display:"flex", alignItems:"center", gap:7,
        }}>
          <RefreshCw size={13} /> Retry
        </button>
      </div>
    </>
  );

  // ── Group platforms by category ────────────────────────────────────────────
  const byCategory = Object.entries(PLATFORMS).reduce((acc, [key, meta]) => {
    if (!acc[meta.category]) acc[meta.category] = [];
    acc[meta.category].push([key, meta]);
    return acc;
  }, {});

  const hasDistStats = Object.keys(distStats).length > 0;

  return (
    <>
      <style>{CSS}</style>

      {/* Toast notifications */}
      {toast && (
        <div className={toast.type === "success" ? "idSuccToast" : "idErrToast"}>
          {toast.type === "success"
            ? <CheckCircle size={16} />
            : <AlertCircle size={16} />
          }
          {toast.message}
          <button onClick={() => setToast(null)}><X size={14} /></button>
        </div>
      )}

      <div className="idRoot">

        {/* ── Hero ── */}
        <div className="idHero">
          <div className="idHeroEyebrow">
            <Layers size={11} />
            Xeevia Identity Layer
          </div>
          <h2 className="idHeroTitle">
            One Identity.<br /><em>Every Platform.</em>
          </h2>
          <p className="idHeroBody">
            Link your account once. Publish once and distribute everywhere.
          </p>
          <div className="idStats">
            <div className="idStat">
              <div className="idStatV">{summary.connected}</div>
              <div className="idStatL">Linked</div>
            </div>
            <div className="idStat">
              <div className="idStatV">{summary.published}</div>
              <div className="idStatL">Distributed</div>
            </div>
            <div className="idStat">
              <div className="idStatV">{Object.keys(PLATFORMS).length}</div>
              <div className="idStatL">Platforms</div>
            </div>
          </div>
        </div>

        {/* ── How it works ── */}
        <div className="idHow">
          <p className="idLabel"><Zap size={11} /> How it works</p>
          <div className="idHowSteps">
            {[
              { n:"1", text:"Link account" },
              { n:"2", text:"Create content once" },
              { n:"3", text:"Publish once & distribute everywhere" },
            ].map(s => (
              <div key={s.n} className="idHowStep">
                <div className="idHowNum">{s.n}</div>
                <p className="idHowText">{s.text}</p>
              </div>
            ))}
          </div>
        </div>

        {!walletIdentityError && (
        <section
          aria-labelledby="idWalletIdentitiesTitle"
          style={{
            padding: 18,
            borderRadius: 16,
            border: "1px solid rgba(132,204,22,.18)",
            background: "linear-gradient(135deg, rgba(132,204,22,.045), rgba(255,255,255,.015))",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
            <div>
              <p className="idLabel" id="idWalletIdentitiesTitle" style={{ margin: 0 }}>
                <Shield size={11} /> Verified wallet identities
              </p>
              <p style={{ margin: "8px 0 0", color: "#8b8b8b", fontSize: 12, lineHeight: 1.6 }}>
                Prove wallet ownership with a message signature. No transaction or token approval is requested.
              </p>
            </div>
            <button
              type="button"
              className="idBtn btnLink"
              onClick={openWalletLinker}
              disabled={Boolean(linkingWallet)}
            >
              {linkingWallet ? "Verifying…" : walletPickerOpen ? "Close wallets" : "Link wallet"}
            </button>
          </div>

          {walletPickerOpen && (
            <div style={{ display: "grid", gap: 8, marginTop: 14 }}>
              {availableWallets.length ? availableWallets.map((wallet) => (
                <button
                  type="button"
                  key={wallet.id}
                  onClick={() => handleLinkWallet(wallet)}
                  disabled={Boolean(linkingWallet)}
                  style={{
                    width: "100%",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                    padding: "11px 12px",
                    borderRadius: 10,
                    border: "1px solid rgba(255,255,255,.09)",
                    background: "rgba(0,0,0,.2)",
                    color: "#e5e5e5",
                    cursor: linkingWallet ? "wait" : "pointer",
                    font: "inherit",
                    textAlign: "left",
                  }}
                >
                  <span>{wallet.name}</span>
                  <span style={{ color: "#a3e635", fontSize: 11, textTransform: "uppercase" }}>
                    {wallet.chain === "ethereum" ? "EVM" : wallet.chain}
                  </span>
                </button>
              )) : (
                <p style={{ margin: 0, color: "#a1a1aa", fontSize: 12, lineHeight: 1.6 }}>
                  No compatible wallet was detected in this browser. Open Xeevia in your wallet app or install a browser wallet, then try again.
                </p>
              )}
            </div>
          )}

          <div style={{ display: "grid", gap: 8, marginTop: 14 }}>
            {walletIdentities.map((wallet) => (
              <div
                key={wallet.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "10px 11px",
                  borderRadius: 10,
                  border: "1px solid rgba(255,255,255,.07)",
                  background: "rgba(0,0,0,.18)",
                  minWidth: 0,
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
                    <strong style={{ color: "#dedede", fontSize: 12 }}>
                      {wallet.wallet_name || (wallet.chain === "ethereum" ? "EVM wallet" : `${wallet.chain[0].toUpperCase()}${wallet.chain.slice(1)} wallet`)}
                    </strong>
                    <span style={{ color: "#a3e635", fontSize: 9, textTransform: "uppercase", letterSpacing: ".5px" }}>
                      Verified · {wallet.chain === "ethereum" ? "EVM" : wallet.chain}
                    </span>
                  </div>
                  <code style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginTop: 4, color: "#8d8d8d", fontSize: 11 }}>
                    {wallet.address}
                  </code>
                </div>
                <button
                  type="button"
                  className="idBtn btnDisconnect"
                  onClick={() => handleUnlinkWallet(wallet)}
                  disabled={busy === wallet.id}
                >
                  {busy === wallet.id ? "Working…" : "Unlink"}
                </button>
              </div>
            ))}
            {!walletIdentities.length && (
              <p style={{ margin: 0, color: "#777", fontSize: 12 }}>No wallet identities linked yet.</p>
            )}
          </div>
        </section>
        )}

        {/* ── Platform cards grouped by category ── */}
        {Object.entries(byCategory).map(([category, pairs]) => (
          <div key={category}>
            <p className="idLabel"><Globe size={11} /> {category}</p>
            <div className="idGrid">
              {pairs.map(([key, meta]) => {
                const conn    = connections[key];
                const status  = getIdentityConnectionStatus(conn);
                const isConnecting = connecting === key;
                const isBusy  = busy === key;
                const handle  = conn?.platform_user_id || null;
                const isProfileLink = conn?.connected_via === "profile_link";
                const hasPublishingAccess = conn?.hasValidToken === true;
                const needsXAuthorization = key === "x" && status === "active" && !hasPublishingAccess;
                const needsReconnect = status === "active" && !isProfileLink
                  && key !== "x" && !hasPublishingAccess;
                const canUnlinkX = key !== "x" || !conn?.authIdentityLinked;
                const splitActions = isProfileLink || needsReconnect
                  || (needsXAuthorization && canUnlinkX);
                const scClass = status === "active"  ? "scActive"
                              : status === "expired" ? "scExpired"
                              : !meta.live           ? "scSoon" : "";

                return (
                  <div key={key} className={`idCard ${scClass}`}>

                    {/* Connecting overlay */}
                    {isConnecting && (
                      <div className="idConnecting">
                        <RefreshCw size={14} className="idSpin" />
                        Opening {meta.name}…
                      </div>
                    )}

                    <div className="idCardHead">
                      <div className="idIcon" style={{
                        background: meta.bg,
                        borderColor: meta.border,
                        color: meta.color,
                      }}>
                        {(() => {
                          const Icon = PLATFORM_ICONS[key] || null;
                          if (!Icon) return meta.letter;
                          return <Icon size={16} />;
                        })()}
                      </div>
                      <p className="idPname">{meta.name}</p>
                    </div>

                    <div className="idConnection">
                      <span className="idConnectionLabel">{status === "active" ? "Connected account" : "Connection status"}</span>
                      {handle ? (
                        conn?.connected_via === "profile_link" ? (
                          <a className="idConnectionValue idActionLink" href={handle} target="_blank" rel="noreferrer">
                            {handle}
                          </a>
                        ) : (
                          <span className="idConnectionValue" title={handle}>@{handle}</span>
                        )
                      ) : (
                        <span className="idConnectionValue idAccountEmpty">
                          {!meta.live ? "Available soon" : "No account connected"}
                        </span>
                      )}
                      {needsXAuthorization && (
                        <span className="idConnectionNote">
                          Your X account stays connected. Approve posting once when you’re ready.
                        </span>
                      )}
                    </div>

                    {!meta.live ? (
                      <span className="idSoonBadge">Coming soon</span>
                    ) : status === "active" ? (
                      <div className={`idActions${splitActions ? " idActionsSplit" : ""}`}>
                        <button className="idBtn btnConnected" disabled>
                          <CheckCircle size={14} strokeWidth={2.5} /> Connected
                        </button>
                        {isProfileLink && (
                          <button className="idBtn btnLink" onClick={() => handleConnect(key)} disabled={isBusy || isConnecting}>
                            {isConnecting ? "Working…" : "Edit"}
                          </button>
                        )}
                        {needsReconnect && (
                          <button className="idBtn btnReconnect" onClick={() => handleConnect(key)} disabled={isBusy || isConnecting}>
                            {isConnecting ? <><RefreshCw size={13} className="idSpin" /> Working…</> : <><RefreshCw size={13} /> Reconnect</>}
                          </button>
                        )}
                        {needsXAuthorization && (
                          <button className="idBtn btnLink" onClick={() => handleConnect(key)} disabled={isBusy || isConnecting}>
                            {isConnecting
                              ? <><RefreshCw size={13} className="idSpin" /> Authorizing…</>
                              : <><Globe size={13} /> {conn?.connected_via === "x_oauth2" ? "Renew posting access" : "Enable posting"}</>}
                          </button>
                        )}
                        {canUnlinkX && (
                          <button className="idBtn btnDisconnect" onClick={() => handleDisconnect(key)} disabled={isBusy || isConnecting}>
                            {isBusy ? "Working…" : <><X size={13} /> Unlink</>}
                          </button>
                        )}
                        {!canUnlinkX && hasPublishingAccess && (
                          <button className="idBtn btnDisconnect" onClick={() => handleDisconnect(key)} disabled={isBusy || isConnecting}>
                            {isBusy ? "Working…" : <><X size={13} /> Disable posting</>}
                          </button>
                        )}
                      </div>
                    ) : status === "expired" ? (
                      <div className="idActions idActionsSplit">
                        <button className="idBtn btnReconnect" onClick={() => handleConnect(key)} disabled={isBusy || isConnecting}>
                          {isConnecting ? <><RefreshCw size={13} className="idSpin" /> Working…</> : <><RefreshCw size={13} /> Reconnect</>}
                        </button>
                        <button className="idBtn btnDisconnect" onClick={() => handleDisconnect(key)} disabled={isBusy || isConnecting}>
                          {isBusy ? "Working…" : <><X size={13} /> Unlink</>}
                        </button>
                      </div>
                    ) : (
                      <button className="idBtn btnLink" onClick={() => handleConnect(key)} disabled={isBusy || isConnecting}>
                        {isConnecting ? <><RefreshCw size={14} className="idSpin" /> Connecting…</> : <><Globe size={14} /> Connect</>}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        {/* ── Distribution history ── */}
        {hasDistStats && (
          <div className="idTableWrap">
            <p className="idLabel" style={{ margin: 0 }}>
              <BarChart2 size={11} /> Distribution history
            </p>
            <table className="idTable">
              <thead>
                <tr>
                  <th>Platform</th>
                  <th>Published</th>
                  <th>Failed</th>
                  <th>Pending</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(distStats).map(([p, s]) => (
                  <tr key={p}>
                    <td style={{ fontWeight: 700, color: "#d4d4d4" }}>
                      {PLATFORMS[p]?.name || p}
                    </td>
                    <td><span className="idPill ok"><CheckCircle size={10} /> {s.success || 0}</span></td>
                    <td><span className="idPill err"><AlertCircle size={10} /> {s.failed  || 0}</span></td>
                    <td><span className="idPill pnd"><Clock size={10} /> {s.pending || 0}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* ── Trust callout ── */}
        <div className="idCallout">
          <Shield size={17} color="#93c5fd" style={{ flexShrink:0, marginTop:2 }} />
          <p>
            <strong>Your identity stays yours.</strong> Xeevia only publishes on your behalf
            when you explicitly hit Publish — it never reads your DMs, contacts, or private data
            from any connected platform. Unlink any network at any time, instantly.
          </p>
        </div>

      </div>
    </>
  );
};

export default IdentitySection;