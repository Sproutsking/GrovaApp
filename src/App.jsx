// ============================================================================
// src/App.jsx — v25 PUSH STARTUP RACE FIXED
// ============================================================================
//
// CHANGES vs v24:
//   [PUSH-FIX-1] pushService.start() is no longer inside a setTimeout(2000).
//                The bridge is now attached in index.js before React renders
//                (via attachBridgeEarly()), so there is no race. start() can
//                be called immediately after the 2s guard was just protecting
//                against. Removing the delay means subscriptions are created
//                faster and PENDING_PAYLOADS are drained without a 2-second gap.
//   [PUSH-FIX-2] push:needs_permission listener added inside the init useEffect
//                so when the SW dispatches the event (on first visit with
//                Notification.permission === "default") a non-blocking nudge
//                can show the permission prompt on the next user gesture.
//                This uses window.__pushUserId set by index.js + a custom
//                window.__xvRequestPushPermission hook that any component
//                (e.g. AccountView settings) can call from a button click.
//   [PUSH-FIX-3] The unified push useEffect now also handles "push_received"
//                for general notifications that are NOT incoming_call — they
//                are forwarded directly to the InAppNotificationToast via
//                addToastRef so in-app toasts fire even when the user has
//                not scrolled to the notifications tab.
//   All v24 logic preserved exactly.
// ============================================================================

import React, {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
  lazy,
  Suspense,
  memo,
} from "react";
import "./styles/global.css";
import "./styles/comment.css";
import "./styles/SideBar.css";
import "./styles/create.css";
import "./styles/HomeView.css";
import "./styles/PostCard.css";
import "./styles/ReelCard.css";
import "./styles/StoryCard.css";
import "./styles/ProfileModal.css";
import "./styles/Draft.css";
import "./styles/lightTheme.css";
import BoostStyles from "./components/Boost/BoostStyles";

import { supabase }               from "./services/config/supabase";
import mediaUrlService             from "./services/shared/mediaUrlService";
import { pushService }             from "./services/notifications/pushService";
import { listPwaInstallReports }   from "./services/notifications/pwaInstallationService";
import notificationService         from "./services/notifications/notificationService";
import communityUnreadService      from "./services/community/communityUnreadService";
import { getVisibleUnreadNotifications } from "./services/unread/unreadModel";
import {
  getNotificationHomeTab,
  isHomeActivityNotification,
} from "./services/unread/homeTabUnreadModel";
import MessageNotificationService  from "./services/messages/MessageNotificationService";
import callService                 from "./services/messages/callService";
import { useNavigation }           from "./hooks/useNavigation";
import { useBackButton }           from "./hooks/useBackButton";
import useRegisterBack             from "./hooks/useRegisterBack";
import { usePullToRefresh }        from "./hooks/usePullToRefresh";
import { shouldShowTrendingSidebar } from "./utils/responsiveLayout";
import { ToastProvider }           from "./contexts/ToastContext";

// Auth system
import AuthProvider, { useAuth } from "./components/Auth/AuthContext";
import AuthWall                  from "./components/Auth/AuthWall";
import LinkIdentityCallback      from "./components/Auth/LinkIdentityCallback";
import { AccountLinkingProvider } from "./contexts/AccountLinkingContext";

// Shared UI
import DesktopHeader from "./components/Shared/DesktopHeader";
import MobileHeader from "./components/Shared/MobileHeader";
import MobileBottomNav from "./components/Shared/MobileBottomNav";
import PullToRefreshIndicator from "./components/Shared/PullToRefreshIndicator";
import Sidebar from "./components/Shared/Sidebar";
import AdminSidebar from "./components/Shared/AdminSidebar";
import TrendingSidebar from "./components/Shared/TrendingSidebar";
import xrcService from "./services/xrc";

const HomeViewRouter = lazy(() => import("./components/Home/HomeViewRouter"));
const SupportSidebar = lazy(() => import("./components/Shared/SupportSidebar"));
const NotificationSidebar = lazy(() => import("./components/Shared/NotificationSidebar"));
const InAppNotificationToast = lazy(() => import("./components/Shared/InAppNotificationToast"));
const PushPermissionNudge = lazy(() => import("./components/Shared/PushPermissionNudge"));
const AccountSwitchPrompt = lazy(() => import("./components/Shared/AccountSwitchPrompt"));
const NetworkError = lazy(() => import("./components/Shared/NetworkError"));
const IncomingCallToast = lazy(() => import("./components/Messages/IncomingCallToast"));
const MarketplaceView = lazy(() => import("./components/Marketplace/MarketplaceView"));
// DEV REMINDER: Keep account/security/profile writes inside XRC-aware services.
// Never bypass `xrcService.writeRecord` or direct profile updates for verified user writes.
// This ensures audit trails can trace posts, wallet transfers, profile changes, and security updates.

// Admin dashboard
const AdminDashboard = lazy(() => import("./components/Admin/AdminDashboard"));

// ── Public Pages (no auth required) ──────────────────────────────────────────
const TermsOfService = lazy(() => import("./pages/TermsOfService"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const PublicXrdSharePage = lazy(() => import("./pages/PublicXrdSharePage"));
const XrcProfileRoute = lazy(() => import("./pages/XrcProfileRoute"));
const XRC_AUTH_RETURN_KEY = "xeevia:xrc-auth-return";

const decodeRouteSegment = (segment) => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return "";
  }
};

// ── TRACK A: Keep-alive tab views ─────────────────────────────────────────────
const ExploreView     = lazy(() => import("./components/Explore/ExploreView"));
const CreateView      = lazy(() => import("./components/Create/CreateView"));
const AccountView     = lazy(() => import("./components/Account/AccountView"));
const WalletViewRouter      = lazy(() => import("./components/wallet/WalletViewRouter"));
const loadCommunityView = () => import("./components/Community/CommunityView");
const CommunityView   = lazy(loadCommunityView);
const SportsView      = lazy(() => import("./components/Sports/SportsView"));

// ── TRACK B: Full-screen overlay views ───────────────────────────────────────
const AnalyticsView  = lazy(() => import("./components/Analytics/AnalyticsView"));
const UpgradeView    = lazy(() => import("./components/Upgrade/UpgradeView"));
const RewardsView    = lazy(() => import("./components/Rewards/RewardsView"));
const StreamView     = lazy(() => import("./components/Stream/StreamView"));
const GiftCardsView  = lazy(() => import("./components/GiftCards/GiftCardsView"));
const DMMessagesView = lazy(() => import("./components/Messages/DMMessagesView"));
const ActiveCall     = lazy(() => import("./components/Messages/ActiveCall"));
const AmbassadorView = lazy(() => import("./components/Ambassador/AmbassadorProgramRouter"));
const XRCOracleExplorer = lazy(() => import("./components/Oracle/XRCOracleExplorer"));
const AdsCentre = lazy(() => import("./components/Ads/AdsMarketplace"));

// ── Overlay tab IDs ───────────────────────────────────────────────────────────
const OVERLAY_TABS = new Set([
  "analytics", "upgrade", "rewards", "stream", "giftcards", "ambassador", "referral", "oracle", "sports",
]);
const PSEUDO_TABS = new Set(["support", "notifications", "trending"]); // eslint-disable-line

// ── Helpers ───────────────────────────────────────────────────────────────────
const checkMobile = () => window.innerWidth <= 768;

// ── Skeleton ──────────────────────────────────────────────────────────────────
const TabSkeleton = memo(() => (
  <div style={{ padding: "24px 16px" }}>
    {[1, 2, 3].map((i) => (
      <div
        key={i}
        style={{
          height:          "80px",
          background:      "var(--surface)",
          borderRadius:    "12px",
          marginBottom:    "12px",
          animation:       "skPulse 1.4s ease-in-out infinite",
          animationDelay:  `${i * 0.15}s`,
        }}
      />
    ))}
    <style>{`@keyframes skPulse{0%,100%{opacity:.5}50%{opacity:.15}}`}</style>
  </div>
));
TabSkeleton.displayName = "TabSkeleton";

const AdminDashboardLoader = memo(() => (
  <div className="admin-dashboard-loader" role="status" aria-live="polite" aria-label="Opening admin dashboard">
    <div className="admin-loader-grid" />
    <div className="admin-loader-vignette" />
    <div className="admin-loader-core">
      <div className="admin-loader-orbit admin-loader-orbit-a" />
      <div className="admin-loader-orbit admin-loader-orbit-b" />
      <div className="admin-loader-orbit admin-loader-orbit-c" />
      <div className="admin-loader-globe">
        <div className="admin-loader-globe-latitude admin-loader-globe-latitude-a" />
        <div className="admin-loader-globe-latitude admin-loader-globe-latitude-b" />
        <div className="admin-loader-globe-longitude admin-loader-globe-longitude-a" />
        <div className="admin-loader-globe-longitude admin-loader-globe-longitude-b" />
        <span className="admin-loader-node admin-loader-node-a" />
        <span className="admin-loader-node admin-loader-node-b" />
        <span className="admin-loader-node admin-loader-node-c" />
        <span className="admin-loader-node admin-loader-node-d" />
        <span className="admin-loader-node admin-loader-node-e" />
      </div>
      <div className="admin-loader-scan" />
    </div>
    <div className="admin-loader-copy">
      <div className="admin-loader-kicker"><span /> SECURE CONTROL PLANE <span /></div>
      <strong>Opening Admin Dashboard</strong>
      <small>Synchronizing live network systems</small>
      <div className="admin-loader-progress"><i /></div>
    </div>
    <style>{`
      .admin-dashboard-loader{position:fixed;inset:0;z-index:120000;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#020403;color:#eaffd8;font-family:inherit}
      .admin-loader-grid{position:absolute;inset:-30%;opacity:.34;background-image:linear-gradient(rgba(132,204,22,.09) 1px,transparent 1px),linear-gradient(90deg,rgba(132,204,22,.09) 1px,transparent 1px);background-size:46px 46px;transform:perspective(420px) rotateX(58deg) translateY(22%);transform-origin:center bottom;animation:adminGridDrift 8s linear infinite}
      .admin-loader-vignette{position:absolute;inset:0;background:radial-gradient(circle at center,transparent 0%,rgba(1,3,2,.18) 42%,rgba(0,0,0,.9) 100%)}
      .admin-loader-core{position:relative;width:min(360px,72vw);aspect-ratio:1;display:grid;place-items:center}
      .admin-loader-globe{position:relative;width:34%;aspect-ratio:1;border:1px solid rgba(156,255,0,.68);border-radius:50%;background:radial-gradient(circle at 35% 28%,rgba(156,255,0,.2),rgba(4,20,7,.92) 63%,#020503 100%);box-shadow:0 0 0 8px rgba(156,255,0,.035),0 0 28px rgba(156,255,0,.42),inset 0 0 24px rgba(156,255,0,.18);overflow:hidden;animation:adminGlobePulse 2.8s ease-in-out infinite}
      .admin-loader-globe:before,.admin-loader-globe:after{content:"";position:absolute;inset:14% -10%;border:1px solid rgba(156,255,0,.3);border-radius:50%;transform:rotate(25deg)}
      .admin-loader-globe:after{inset:-10% 20%;transform:rotate(-25deg)}
      .admin-loader-globe-latitude,.admin-loader-globe-longitude{position:absolute;border:1px solid rgba(156,255,0,.26);border-radius:50%;pointer-events:none}
      .admin-loader-globe-latitude{left:-12%;right:-12%;height:34%;top:33%}.admin-loader-globe-latitude-b{top:47%;height:15%;opacity:.7}
      .admin-loader-globe-longitude{top:-10%;bottom:-10%;width:38%;left:31%}.admin-loader-globe-longitude-b{left:16%;width:68%;opacity:.65}
      .admin-loader-node{position:absolute;width:5px;height:5px;border-radius:50%;background:#c8ff78;box-shadow:0 0 9px #9cff00;animation:adminNodeBlink 1.8s ease-in-out infinite}
      .admin-loader-node-a{top:21%;left:27%}.admin-loader-node-b{top:38%;right:18%;animation-delay:.3s}.admin-loader-node-c{bottom:25%;left:22%;animation-delay:.6s}.admin-loader-node-d{bottom:18%;right:31%;animation-delay:.9s}.admin-loader-node-e{top:58%;left:48%;animation-delay:1.2s}
      .admin-loader-orbit{position:absolute;inset:13%;border:1px solid rgba(156,255,0,.28);border-radius:50%;transform:rotate(62deg);animation:adminOrbit 4.8s linear infinite}
      .admin-loader-orbit:after{content:"";position:absolute;top:-4px;left:50%;width:7px;height:7px;border-radius:50%;background:#b8ff61;box-shadow:0 0 14px #9cff00}
      .admin-loader-orbit-b{inset:4%;transform:rotate(-34deg) scaleY(.55);border-color:rgba(56,189,248,.25);animation-duration:7s;animation-direction:reverse}.admin-loader-orbit-b:after{background:#67e8f9;box-shadow:0 0 14px #38bdf8}
      .admin-loader-orbit-c{inset:23%;transform:rotate(8deg) scaleY(.42);border-color:rgba(251,191,36,.3);animation-duration:3.4s}.admin-loader-orbit-c:after{background:#fde68a;box-shadow:0 0 14px #fbbf24}
      .admin-loader-scan{position:absolute;width:70%;height:2px;background:linear-gradient(90deg,transparent,#b7ff65,transparent);box-shadow:0 0 16px rgba(156,255,0,.8);animation:adminScan 2.6s ease-in-out infinite}
      .admin-loader-copy{position:absolute;bottom:10%;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center}.admin-loader-kicker{display:flex;align-items:center;gap:9px;color:#84cc16;font-size:calc((9px) + 1px);font-weight:800;letter-spacing:.24em}.admin-loader-kicker span{width:28px;height:1px;background:linear-gradient(90deg,transparent,#84cc16)}.admin-loader-kicker span:last-child{background:linear-gradient(90deg,#84cc16,transparent)}.admin-loader-copy strong{font-size:calc((clamp(16px,2.5vw,23px)) + 1px);letter-spacing:.02em}.admin-loader-copy small{color:#6e826d;font-size:calc((11px) + 1px);letter-spacing:.08em}.admin-loader-progress{width:170px;height:2px;margin-top:4px;border-radius:2px;background:rgba(156,255,0,.12);overflow:hidden}.admin-loader-progress i{display:block;width:42%;height:100%;background:#9cff00;box-shadow:0 0 10px #9cff00;animation:adminProgress 1.6s ease-in-out infinite}
      @keyframes adminOrbit{to{transform:rotate(422deg)}}@keyframes adminGridDrift{to{background-position:0 46px,46px 0}}@keyframes adminGlobePulse{0%,100%{transform:scale(.98)}50%{transform:scale(1.04)}}@keyframes adminNodeBlink{0%,100%{opacity:.35;transform:scale(.7)}50%{opacity:1;transform:scale(1.35)}}@keyframes adminScan{0%{transform:translateY(-110px);opacity:0}25%,75%{opacity:1}100%{transform:translateY(110px);opacity:0}}@keyframes adminProgress{0%{transform:translateX(-120%)}100%{transform:translateX(360%)}}
      @media(prefers-reduced-motion:reduce){.admin-loader-grid,.admin-loader-orbit,.admin-loader-globe,.admin-loader-node,.admin-loader-scan,.admin-loader-progress i{animation:none}.admin-loader-progress i{width:70%}}
    `}</style>
  </div>
));
AdminDashboardLoader.displayName = "AdminDashboardLoader";

const AdsCentreLoader = memo(() => (
  <div className="ads-centre-loader" role="status" aria-live="polite" aria-label="Opening Ads Centre">
    <div className="ads-centre-loader-grid" /><div className="ads-centre-loader-globe"><i /><i /><i /><i /></div>
    <div className="ads-centre-loader-copy"><span>XEEVIA ADS CENTRE</span><strong>Opening trusted growth layer</strong><small>Preparing your campaign workspace</small><b><i /></b></div>
    <style>{` .ads-centre-loader{position:fixed;inset:0;z-index:120000;display:grid;place-items:center;background:#020504;color:#eaffd8;overflow:hidden;font-family:Manrope,system-ui,sans-serif}.ads-centre-loader-grid{position:absolute;inset:-30%;opacity:.25;background-image:linear-gradient(rgba(156,255,0,.1) 1px,transparent 1px),linear-gradient(90deg,rgba(156,255,0,.1) 1px,transparent 1px);background-size:48px 48px;transform:perspective(440px) rotateX(58deg) translateY(24%);animation:adsLoaderGrid 8s linear infinite}.ads-centre-loader-globe{position:relative;width:min(190px,45vw);aspect-ratio:1;border:1px solid rgba(156,255,0,.65);border-radius:50%;background:radial-gradient(circle at 35% 25%,rgba(156,255,0,.2),#041207 68%);box-shadow:0 0 0 10px rgba(156,255,0,.035),0 0 38px rgba(156,255,0,.35);animation:adsLoaderPulse 2.6s ease-in-out infinite}.ads-centre-loader-globe:before,.ads-centre-loader-globe:after{content:"";position:absolute;inset:15% -12%;border:1px solid rgba(156,255,0,.3);border-radius:50%;transform:rotate(25deg)}.ads-centre-loader-globe:after{inset:-10% 22%;transform:rotate(-25deg)}.ads-centre-loader-globe i{position:absolute;width:6px;height:6px;border-radius:50%;background:#c8ff78;box-shadow:0 0 10px #9cff00;animation:adsLoaderNode 1.8s infinite}.ads-centre-loader-globe i:nth-child(1){top:20%;left:25%}.ads-centre-loader-globe i:nth-child(2){top:40%;right:18%;animation-delay:.35s}.ads-centre-loader-globe i:nth-child(3){bottom:22%;left:22%;animation-delay:.7s}.ads-centre-loader-globe i:nth-child(4){bottom:18%;right:30%;animation-delay:1.05s}.ads-centre-loader-copy{position:absolute;bottom:13%;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center}.ads-centre-loader-copy>span{color:#84cc16;font-size:calc((9px) + 1px);font-weight:800;letter-spacing:.25em}.ads-centre-loader-copy strong{font-size:calc((clamp(17px,3vw,24px)) + 1px)}.ads-centre-loader-copy small{color:#718270;font-size:calc((11px) + 1px);letter-spacing:.06em}.ads-centre-loader-copy b{width:170px;height:2px;border-radius:2px;background:rgba(156,255,0,.14);overflow:hidden}.ads-centre-loader-copy b i{display:block;width:45%;height:100%;background:#9cff00;box-shadow:0 0 12px #9cff00;animation:adsLoaderBar 1.5s infinite}@keyframes adsLoaderGrid{to{background-position:0 48px,48px 0}}@keyframes adsLoaderPulse{50%{transform:scale(1.04)}}@keyframes adsLoaderNode{0%,100%{opacity:.35;transform:scale(.7)}50%{opacity:1;transform:scale(1.3)}}@keyframes adsLoaderBar{from{transform:translateX(-120%)}to{transform:translateX(360%)}}@media(prefers-reduced-motion:reduce){.ads-centre-loader-grid,.ads-centre-loader-globe,.ads-centre-loader-globe i,.ads-centre-loader-copy b i{animation:none}.ads-centre-loader-copy b i{width:70%}} `}</style>
  </div>
));
AdsCentreLoader.displayName = "AdsCentreLoader";

// ── Offline banner ────────────────────────────────────────────────────────────
const OfflineBanner = memo(({ visible }) => {
  if (!visible) return null;
  return (
    <div
      style={{
        position:       "fixed",
        top:            0,
        left:           0,
        right:          0,
        zIndex:         99998,
        background:     "var(--danger-bg)",
        color:          "var(--accent-inverse-text)",
        textAlign:      "center",
        padding:        "9px 16px",
        fontSize:       "calc((12.5px) + 1px)",
        fontWeight:     "600",
        display:        "flex",
        alignItems:     "center",
        justifyContent: "center",
        gap:            "8px",
        backdropFilter: "blur(4px)",
      }}
    >
      <span>📡</span> No internet connection — your session is safe, reconnecting…
    </div>
  );
});
OfflineBanner.displayName = "OfflineBanner";

// ── MainApp ───────────────────────────────────────────────────────────────────
const MainApp = memo(({ onInitialHomeReady }) => {
  const { user, profile, isAdmin, adminData, signOut, signOutAllDevices } = useAuth(); // eslint-disable-line
  const [liveAdminRole, setLiveAdminRole] = useState(null);
  const [adminRoleResolvedFor, setAdminRoleResolvedFor] = useState(null);

  useEffect(() => {
    let active = true;
    if (!user?.id) {
      window.__xvAccountInstallReported = null;
      return () => { active = false; };
    }

    window.__xvAccountInstallReported = null;
    const syncPwaInstallStatus = async () => {
      await window.__xvRecordPwaInstall?.(user.id);
      const reports = await listPwaInstallReports(user.id);
      if (active) window.__xvAccountInstallReported = reports.length > 0;
    };

    syncPwaInstallStatus().catch((error) => {
      console.error("[PWA] Could not sync account install status:", error);
    });

    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    let active = true;
    if (!user?.id) {
      setLiveAdminRole(null);
      setAdminRoleResolvedFor(null);
      return undefined;
    }

    setAdminRoleResolvedFor(null);
    supabase
      .from("admin_team")
      .select("role, status")
      .eq("user_id", user.id)
      .eq("status", "active")
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return;
        setLiveAdminRole(data?.role || null);
        setAdminRoleResolvedFor(user.id);
      })
      .catch(() => {
        if (active) {
          setLiveAdminRole(null);
          setAdminRoleResolvedFor(user.id);
        }
      });

    return () => { active = false; };
  }, [user?.id]);

  const canUseLightTheme = Boolean(
    user?.id &&
    (
      (adminData?.id === user.id && adminData.role === "ceo_owner") ||
      (adminRoleResolvedFor === user.id && liveAdminRole === "ceo_owner")
    ),
  );
  const themeRoleResolvedFor = adminRoleResolvedFor === user?.id || adminData?.id === user?.id;
  const effectiveIsAdmin = Boolean(isAdmin || !!liveAdminRole);

  const [currentUser, setCurrentUser] = useState(() => ({
    id:       user?.id,
    name:     profile?.full_name || "User",
    username: profile?.username  || "user",
    avatar:   profile?.full_name?.charAt(0)?.toUpperCase() || "X",
    verified: profile?.verified  || false,
    fullName: profile?.full_name || "User",
  }));

  const [userBalance,        setUserBalance]        = useState({ tokens: 0, points: 0 });
  const [profileData,        setProfileData]        = useState(null);
  const [activeTab,          setActiveTab]          = useState(() => (
    typeof window !== "undefined" && new URLSearchParams(window.location.search).has("marketplace_order")
      ? "marketplace"
      : typeof window !== "undefined" && new URLSearchParams(window.location.search).has("share_target")
        ? "create"
        : "home"
  ));
  const [marketplaceStoreId, setMarketplaceStoreId] = useState(null);
  const [walletDestination,  setWalletDestination]  = useState(null);
  const [exploreSearchRequest, setExploreSearchRequest] = useState(null);
  const [hasRoomForTrending, setHasRoomForTrending] = useState(true);
  const [overlayTab,         setOverlayTab]         = useState(null);
  const [isMobile,           setIsMobile]           = useState(checkMobile);
  const [sidebarOpen,        setSidebarOpen]        = useState(true);
  const [accountSection,     setAccountSection]     = useState("profile");
  const [profileShortcutRequest, setProfileShortcutRequest] = useState({ action: null, id: 0 });
  const [homeSection,        setHomeSection]        = useState("newsfeed");
  const [activeCreateTab, setActiveCreateTab] = useState("post");
  const [isSubscribed,       setIsSubscribed]       = useState(profile?.is_pro || false);
  const [showNotifications,  setShowNotifications]  = useState(false);
  const [showSupport,        setShowSupport]        = useState(false);
  const [refreshTrigger,     setRefreshTrigger]     = useState(0);
  const [lastRefreshTime,    setLastRefreshTime]    = useState(Date.now());
  const [showAdminDashboard, setShowAdminDashboard] = useState(false);
  const [showAdsCentre, setShowAdsCentre] = useState(false);
  const [adsCentreInitialView, setAdsCentreInitialView] = useState("overview");
  const [isOnline,           setIsOnline]           = useState(navigator.onLine);
  const [showOfflineBanner,  setShowOfflineBanner]  = useState(false);
  const [mountedTabs,        setMountedTabs]        = useState(() => new Set(
    typeof window !== "undefined" && new URLSearchParams(window.location.search).has("marketplace_order")
      ? ["home", "marketplace"]
      : typeof window !== "undefined" && new URLSearchParams(window.location.search).has("share_target")
        ? ["home", "create"]
        : ["home"],
  ));
  const [deepLinkTarget,     setDeepLinkTarget]     = useState(null);
  const [themeMode, setThemeMode] = useState("dark");
  const themeInitializedForUser = useRef(null);
  const effectiveThemeMode = canUseLightTheme ? themeMode : "dark";

  // DM panel state
  const [showMessages,   setShowMessages]   = useState(false);
  const [hasActiveDmCall, setHasActiveDmCall] = useState(false);
  const [dmTargetUserId, setDmTargetUserId] = useState(null);
  const [dmTargetGroupId, setDmTargetGroupId] = useState(null);
  const [dmFocusComposer, setDmFocusComposer] = useState(false);
  const [dmNavigationKey, setDmNavigationKey] = useState(0);
  const [dmInitialTab,   setDmInitialTab]   = useState("chats");
  const [dmInitialStatusId, setDmInitialStatusId] = useState(null);
  const [dmCreateStatusOnOpen, setDmCreateStatusOnOpen] = useState(false);
  const [giftRecipient,  setGiftRecipient]  = useState(null);

  // Active call overlay
  const [showActiveCall,   setShowActiveCall]   = useState(false);
  const [acceptedCallData, setAcceptedCallData] = useState(null);
  const globalCallEndRef = useRef(null);

  // Feed / stream state
  const [feedFilter,    setFeedFilter]    = useState(null);
  const [streamSession, setStreamSession] = useState(null);

  const [activeHomeTab, setActiveHomeTab] = useState("feed");
  const [unreadSnapshot, setUnreadSnapshot] = useState({ notifications: 0, community: 0 });
  const [feedUnreadSnapshot, setFeedUnreadSnapshot] = useState({
    feed: 0,
    stories: 0,
    news: 0,
    culture: 0,
  });
  const homeTabUnreadCounts = { ...unreadSnapshot, ...feedUnreadSnapshot };
  const handleFeedUnreadCountChange = useCallback((section, count) => {
    setFeedUnreadSnapshot((previous) => (
      previous[section] === count ? previous : { ...previous, [section]: count }
    ));
  }, []);

  const feedRef        = useRef(null);
  const refreshTimeout = useRef(null);
  const netCheckRef    = useRef(null);
  const initDone       = useRef(false);
  const addToastRef    = useRef(null);
  const createTabChangeHandlerRef = useRef(null);
  const registerCreateTabChangeHandler = useCallback((handler) => {
    createTabChangeHandlerRef.current = handler;
  }, []);
  const requestCreateTabChange = useCallback((tab) => {
    if (createTabChangeHandlerRef.current) {
      createTabChangeHandlerRef.current(tab);
    } else {
      setActiveCreateTab(tab);
    }
  }, []);

  const { isAtRoot, navigationDirection } = useNavigation(
    activeTab, homeSection, accountSection,
    setActiveTab, setHomeSection, setAccountSection,
    activeHomeTab, setActiveHomeTab,
  );
  const { showExitPrompt } = useBackButton(isAtRoot);

  useRegisterBack(() => {
    if (showAdsCentre) {
      setShowAdsCentre(false);
      return true;
    }
    if (showAdminDashboard) {
      setShowAdminDashboard(false);
      return true;
    }
    if (showMessages) {
      setShowMessages(false);
      setDmTargetUserId(null);
      setDmTargetGroupId(null);
      setDmFocusComposer(false);
      return true;
    }
    if (showNotifications) {
      setShowNotifications(false);
      return true;
    }
    if (showSupport) {
      setShowSupport(false);
      return true;
    }
    if (overlayTab) {
      setOverlayTab(null);
      setStreamSession(null);
      return true;
    }
    if (deepLinkTarget) {
      setDeepLinkTarget(null);
      return true;
    }
    return false;
  }, [
    showAdsCentre,
    showAdminDashboard,
    showMessages,
    showNotifications,
    showSupport,
    overlayTab,
    deepLinkTarget,
  ]);

  // ── Resize ──────────────────────────────────────────────────────────────
  useEffect(() => {
    const onResize = () => {
      const mobile = checkMobile();
      setIsMobile(mobile);
      if (mobile) setShowAdminDashboard(false);
    };
    onResize();
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // ── Network ─────────────────────────────────────────────────────────────
  const onlineRef = useRef(isOnline);
  useEffect(() => {
    onlineRef.current = isOnline;
  }, [isOnline]);

  useEffect(() => {
    const goOnline  = () => { setIsOnline(true);  setShowOfflineBanner(false); };
    const goOffline = () => { setIsOnline(false); setShowOfflineBanner(true);  };
    window.addEventListener("online",  goOnline);
    window.addEventListener("offline", goOffline);
    netCheckRef.current = setInterval(() => {
      if (navigator.onLine !== onlineRef.current) {
        navigator.onLine ? goOnline() : goOffline();
      }
    }, 5000);
    return () => {
      window.removeEventListener("online",  goOnline);
      window.removeEventListener("offline", goOffline);
      clearInterval(netCheckRef.current);
    };
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.classList.toggle("theme-light", effectiveThemeMode === "light");
    root.classList.toggle("theme-dark", effectiveThemeMode === "dark");
    // Keep browser-owned status-bar chrome dark; apply the selected scheme to app controls.
    document.body.style.colorScheme = effectiveThemeMode;
  }, [effectiveThemeMode]);

  useEffect(() => {
    if (!user?.id) {
      themeInitializedForUser.current = null;
      window.localStorage.removeItem("xv_theme_mode");
      setThemeMode("dark");
      return;
    }
    if (!themeRoleResolvedFor || themeInitializedForUser.current === user.id) return;

    if (!canUseLightTheme) {
      themeInitializedForUser.current = user.id;
      window.localStorage.removeItem("xv_theme_mode");
      setThemeMode("dark");
      return;
    }

    if (profile?.id !== user.id) return;
    const preference = profile.preferences?.theme_mode || profile.preferences?.themeMode;
    const stored = window.localStorage.getItem("xv_theme_mode");
    const mode = preference === "light" || preference === "dark"
      ? preference
      : stored === "light" || stored === "dark"
        ? stored
        : "dark";
    themeInitializedForUser.current = user.id;
    setThemeMode(mode);
  }, [user?.id, themeRoleResolvedFor, canUseLightTheme, profile]);

  const handleThemeModeChange = useCallback((mode) => {
    if (mode !== "light" && mode !== "dark") return;
    if (mode === "light" && !canUseLightTheme) return;
    setThemeMode(mode);
    if (canUseLightTheme) window.localStorage.setItem("xv_theme_mode", mode);
  }, [canUseLightTheme]);

  useEffect(() => {
    const openCommunityDm = (event) => {
      const targetId = event.detail?.userId;
      if (!targetId || targetId === user?.id) return;
      setDmTargetUserId(targetId);
      setDmTargetGroupId(null);
      setDmNavigationKey((key) => key + 1);
      setShowMessages(true);
    };
    window.addEventListener("community:open-dm", openCommunityDm);
    return () => window.removeEventListener("community:open-dm", openCommunityDm);
  }, [user?.id]);

  useEffect(() => {
    const openCommunity = () => {
      setFeedFilter(null);
      setOverlayTab(null);
      setShowAdminDashboard(false);
      setActiveTab("community");
      setMountedTabs((previous) => new Set([...previous, "community"]));
    };
    window.addEventListener("xeevia:open-community", openCommunity);
    return () => window.removeEventListener("xeevia:open-community", openCommunity);
  }, []);

  useEffect(() => {
    const openGiftCard = (event) => {
      const recipient = event.detail?.recipient;
      if (!recipient?.id || recipient.id === user?.id) return;
      setGiftRecipient(recipient);
      setOverlayTab("giftcards");
    };
    window.addEventListener("xeevia:open-gift-card", openGiftCard);
    return () => window.removeEventListener("xeevia:open-gift-card", openGiftCard);
  }, [user?.id]);

  // ── Notification deep-link navigate ──────────────────────────────────────
  const handleNotificationNavigate = useCallback((path) => {
    if (!path || path === "/") return;
    let targetUrl;
    try {
      targetUrl = new URL(path, window.location.origin);
    } catch {
      targetUrl = new URL(String(path).split("#")[0], window.location.origin);
    }
    const { pathname } = targetUrl;
    setShowMessages(false);
    setDmTargetUserId(null);
    setDmTargetGroupId(null);
    setDmFocusComposer(false);
    setShowNotifications(false);
    setShowSupport(false);
    setShowAdsCentre(false);
    setShowAdminDashboard(false);
    setDeepLinkTarget(null);
    setOverlayTab(null);
    setStreamSession(null);

    if (pathname === "/messages" || pathname.startsWith("/messages/")) {
      setShowMessages(true);
      setDmTargetUserId(targetUrl.searchParams.get("openUser") || null);
      setDmTargetGroupId(null);
      setDmFocusComposer(targetUrl.searchParams.get("focusComposer") === "1");
      setDmNavigationKey((key) => key + 1);
      if (targetUrl.searchParams.has("openUser") || targetUrl.searchParams.has("focusComposer")) {
        targetUrl.searchParams.delete("openUser");
        targetUrl.searchParams.delete("focusComposer");
        window.history.replaceState(
          window.history.state,
          "",
          `${targetUrl.pathname}${targetUrl.search}${targetUrl.hash}`,
        );
      }
      return;
    }

    const postMatch      = pathname.match(/^\/post\/([^/]+)$/);
    const reelMatch      = pathname.match(/^\/reel\/([^/]+)$/);
    const storyMatch     = pathname.match(/^\/story\/([^/]+)$/);
    const shareMatch     = pathname.match(/^\/share\/(post|reel|story)\/([^/]+)$/);
    const profileMatch   = pathname.match(/^\/profile\/([^/]+)$/);
    const communityMatch = pathname.match(/^\/community\/([^/]+)$/);
    const inviteMatch    = pathname.match(/^\/invite\/([^/]+)$/);
    const walletMatch    = pathname.match(/^\/wallet(?:\/([^/]+))?\/?$/);

    if (shareMatch) {
      const [, sharedType, sharedId] = shareMatch;
      handleNotificationNavigate(`/${sharedType}/${sharedId}`);
    } else if (postMatch) {
      setActiveTab("home"); setHomeSection("newsfeed");
      setActiveHomeTab("feed");
      setDeepLinkTarget({ type: "post", id: decodeURIComponent(postMatch[1]) });
      setMountedTabs((p) => new Set([...p, "home"]));
    } else if (reelMatch) {
      setActiveTab("home"); setHomeSection("reels");
      setActiveHomeTab("reels");
      setDeepLinkTarget({ type: "reel", id: decodeURIComponent(reelMatch[1]) });
      setMountedTabs((p) => new Set([...p, "home"]));
    } else if (storyMatch) {
      setActiveTab("home"); setHomeSection("stories");
      setActiveHomeTab("stories");
      setDeepLinkTarget({ type: "story", id: decodeURIComponent(storyMatch[1]) });
      setMountedTabs((p) => new Set([...p, "home"]));
    } else if (communityMatch) {
      const targetId = decodeURIComponent(communityMatch[1]);
      setActiveTab("community");
      setMountedTabs((p) => new Set([...p, "community"]));
      window.dispatchEvent(new CustomEvent("community:navigate", {
        detail: {
          communityId: targetId,
          channelId: targetUrl.searchParams.get("channel"),
        },
      }));
    } else if (inviteMatch) {
      const inviteCode = decodeURIComponent(inviteMatch[1]);
      setActiveTab("community");
      setMountedTabs((p) => new Set([...p, "community"]));
      window.dispatchEvent(new CustomEvent("community:invite", { detail: { inviteCode } }));
    } else if (walletMatch) {
      const walletSection = walletMatch[1];
      const walletDestinations = {
        collections: "collections",
        "founders-cards": "foundersCards",
        send: "send",
        deposit: "deposit",
        "deposit-confirm": "deposit",
        receive: "receive",
        settings: "settings",
        withdraw: "withdraw",
        paywave: "paywave",
      };
      setWalletDestination(walletDestinations[walletSection] || null);
      setActiveTab("wallet");
      setMountedTabs((p) => new Set([...p, "wallet"]));
    } else if (profileMatch) {
      const targetId = decodeURIComponent(profileMatch[1]);
      if (targetId === user?.id) {
        setActiveTab("account");
        setMountedTabs((p) => new Set([...p, "account"]));
      } else {
        setActiveTab("search");
        setDeepLinkTarget({ type: "profile", id: targetId });
        setMountedTabs((p) => new Set([...p, "search"]));
      }
    } else if (pathname === "/account") {
      setActiveTab("account");
      setMountedTabs((p) => new Set([...p, "account"]));
    }

    setShowAdminDashboard(false);
    setOverlayTab(null);
  }, [user?.id]);
  const clearDeepLink = useCallback(() => setDeepLinkTarget(null), []);

  useEffect(() => {
    if (!user?.id || !profile) return;
    const path = window.location.pathname;
    const params = new URLSearchParams(window.location.search);
    const isAppLink = /^\/(post|reel|story|profile|community|invite)\//.test(path)
      || /^\/wallet(?:\/|$)/.test(path);
    if (isAppLink || path === "/account" || path === "/messages") {
      handleNotificationNavigate(window.location.href);
      return;
    }
    if (params.has("invite")) {
      setActiveTab("community");
      setMountedTabs((previous) => new Set([...previous, "community"]));
    }
  }, [user?.id, profile, handleNotificationNavigate]);

  // ── Init ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (initDone.current || !user?.id || !profile) return;
    initDone.current = true;

    callService.init(
      user.id,
      profile.full_name || "User",
      profile.avatar_id || null,
    );

    notificationService.init(user.id).catch(() => {});

    MessageNotificationService.init(user.id, (toast) => {
      addToastRef.current?.(toast);
    });

    // [PUSH-FIX-1] No setTimeout — bridge is already attached via
    // attachBridgeEarly() in index.js. start() is safe to call immediately.
    if (navigator.onLine) {
      pushService.start(user.id).catch(() => {});
    } else {
      // If offline at mount, start() when connectivity returns.
      // pushService.start() itself handles the online event internally,
      // but we still need to call it to set _userId and attach the visibility check.
      pushService.start(user.id).catch(() => {});
    }

    // [PUSH-FIX-2] Expose a hook so any component (e.g. account settings
    // "Enable notifications" button) can trigger the permission flow from
    // within a user gesture without importing pushService directly.
    window.__xvRequestPushPermission = async () => {
      const granted = await pushService.enablePushNotifications(user.id);
      if (granted) {
        console.log("[App] Push permission granted and subscription created");
      }
      return granted;
    };

    loadWalletAndAvatar(user.id, profile).catch(() => {});
    setTimeout(() => {
      try {
        supabase
          .rpc("end_my_live_sessions", { p_user_id: user.id })
          .then(() => {})
          .catch(() => {});
      } catch (_) {}
    }, 3000);

    return () => clearTimeout(refreshTimeout.current);
  }, [user?.id, profile]); // eslint-disable-line

  useEffect(() => {
    if (!user?.id) return undefined;
    const syncUnread = () => {
      const notifications = getVisibleUnreadNotifications(
        notificationService._cache || [],
        notificationService._badgeClearedAt || null,
      );
      const count = (predicate) => notifications.filter((item) => predicate(item)).length;
      const isWallet = (item) => item.metadata?.category === "wallet" || item.metadata?.category === "paywave" || item.metadata?.pw_type;
      const isCommunity = (item) => item.metadata?.community_id || item.metadata?.channel_id || String(item.type || "").startsWith("community_");
      const isHomeActivity = isHomeActivityNotification;
      const homeTabs = Object.fromEntries(["stories", "news", "culture", "clips", "alpha", "tokens", "signals", "live", "events", "network"].map((tab) => [
        tab, count((item) => getNotificationHomeTab(item) === tab),
      ]));
      homeTabs.feed = count((item) => getNotificationHomeTab(item) === "feed");
      setUnreadSnapshot({
        ...homeTabs,
        home: count(isHomeActivity),
        wallet: count(isWallet),
        community: communityUnreadService.getTotalCount() + count(isCommunity),
      });
    };
    const stopNotifications = notificationService.subscribe(syncUnread);
    const stopCommunity = communityUnreadService.subscribe(syncUnread);
    syncUnread();
    return () => { stopNotifications(); stopCommunity(); };
  }, [user?.id]);

  useEffect(() => {
    setFeedUnreadSnapshot({ feed: 0, stories: 0, news: 0, culture: 0 });
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id || activeTab !== "home" || !activeHomeTab) return;
    notificationService.markTabRead(activeHomeTab, user.id).catch(() => {});
  }, [user?.id, activeTab, activeHomeTab]);

  // ── UNIFIED PUSH + CALL EVENT HANDLER ────────────────────────────────────
  useEffect(() => {
    if (!user?.id) return;

    // ── OS / SW notification tapped → navigate ──────────────────────────
    const unsubClick = pushService.on("notification_clicked", ({ url }) => {
      if (url) handleNotificationNavigate(url);
    });

    // ── SW updated ───────────────────────────────────────────────────────
    const unsubSwUpdate = pushService.on("sw_updated", ({ version }) => {
      console.log("[App] SW updated to", version);
    });

    // ── Incoming call arrived via push (app backgrounded/closed) ─────────
    const unsubCallPush = pushService.on("incoming_call_push", (callData) => {
      if (!callData) return;
      callService._onIncomingCall({
        callId:         callData.call_id          || callData.callId,
      });
    });

    // ── OS notification: user tapped "Accept" on call notification ────────
    const unsubAcceptNotif = pushService.on("call_accepted_from_notification", async (callData) => {
      if (!callData) return;
      let verifiedCall;
      try {
        verifiedCall = await callService.getVerifiedIncomingCall({
          callId: callData.call_id || callData.callId,
        });
      } catch (error) {
        console.warn("[App] Could not verify accepted call notification:", error.message);
        return;
      }
      if (!verifiedCall) return;
      setAcceptedCallData({ ...verifiedCall, outgoing: false, accepted: true });
      setShowActiveCall(true);
      setShowMessages(false);
    });

    // ── OS notification: user tapped "Decline" on call notification ───────
    const unsubDeclineNotif = pushService.on("call_declined_from_notification", async (callData) => {
      if (!callData) return;
      const callId   = callData.call_id || callData.callId;
      if (!callId) return;
      try {
        const verifiedCall = await callService.getVerifiedIncomingCall({ callId });
        if (!verifiedCall) return;
        if (verifiedCall.groupName) {
          await callService.declineGroupCallInvitation(callId);
        } else {
          await callService.declineCall(callId, verifiedCall.callerId);
        }
      } catch (error) {
        console.error("[Call] Could not decline notification call:", error);
      }
    });

    // ── Route DM pushes to the reply-capable toast ─────────────────────────
    // InAppNotificationToast owns the single in-app route for other pushes.
    const unsubPushReceived = pushService.on("push_received", (payload) => {
      if (!payload) return;
      const type = payload?.data?.type || "general";
      if (type === "dm") {
        MessageNotificationService.handleDmPush(payload);
      }
    });

    // ── In-app toast: user tapped "Accept" inside the app ────────────────
    const handleInAppAccept = (e) => {
      const callData = e.detail;
      if (!callData) return;
      setAcceptedCallData({
        ...callData,
        outgoing: false,
        accepted: true,
        user: callData.user || callData.caller || {
          id: callData.callerId,
          full_name: callData.callerName || callData.name || "Caller",
          avatar_id: callData.callerAvatarId || callData.callerAvId || null,
        },
      });
      setShowActiveCall(true);
      setShowMessages(false);
    };
    window.addEventListener("nova:accept_call", handleInAppAccept);

    // ── Cold start: app opened via ?accept_call=<id> deep link ───────────
    const params = new URLSearchParams(window.location.search);
    const coldAcceptCallId = params.get("accept_call");
    if (coldAcceptCallId) {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete("accept_call");
      window.history.replaceState({}, "", cleanUrl.toString());
      (async () => {
        try {
          const verifiedCall = await callService.getVerifiedIncomingCall({ callId: coldAcceptCallId });
          if (!verifiedCall) throw new Error("This call is no longer available to answer.");
          setAcceptedCallData({
            ...verifiedCall,
            outgoing: false,
            accepted: true,
            user: verifiedCall.caller,
          });
          setShowActiveCall(true);
          setShowMessages(false);
        } catch (error) {
          console.error("[Call] Could not open accepted call:", error);
          addToastRef.current?.({
            type: "error",
            title: "Call unavailable",
            message: error.message || "This call could not be opened.",
          });
        }
      })();
    }

    return () => {
      unsubClick();
      unsubSwUpdate();
      unsubCallPush();
      unsubAcceptNotif();
      unsubDeclineNotif();
      unsubPushReceived();
      window.removeEventListener("nova:accept_call", handleInAppAccept);
    };
  }, [user?.id, handleNotificationNavigate]); // eslint-disable-line

  // ── Auto-refresh (desktop) ───────────────────────────────────────────────
  useEffect(() => {
    if (!isMobile && isOnline) {
      const tick = () => {
        setRefreshTrigger((p) => p + 1);
        refreshTimeout.current = setTimeout(tick, 30_000);
      };
      refreshTimeout.current = setTimeout(tick, 30_000);
    }
    return () => clearTimeout(refreshTimeout.current);
  }, [isMobile, isOnline]);

  // ── Visibility / focus recovery ──────────────────────────────────────────
  useEffect(() => {
    if (!user?.id) return;
    let lastHidden = 0;

    const onVisible = async () => {
      if (document.hidden) { lastHidden = Date.now(); return; }
      const awayMs = Date.now() - lastHidden;
      if (awayMs < 30_000) return;
      try {
        const { error } = await supabase.auth.refreshSession();
        if (error) {
          console.warn("[Session] Token refresh failed after background:", error.message);
          return;
        }
        loadWalletAndAvatar(user.id, null).catch(() => {});
        setRefreshTrigger((p) => p + 1);
      } catch { /* Network offline */ }
    };

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [user?.id]); // eslint-disable-line

  // ── Load wallet + avatar ─────────────────────────────────────────────────
  const loadWalletAndAvatar = async (userId, p) => {
    try {
      const { data: w } = await supabase
        .from("wallets")
        .select("xev_tokens,engagement_points")
        .eq("user_id", userId)
        .maybeSingle();
      if (w) setUserBalance({ tokens: w.xev_tokens || 0, points: w.engagement_points || 0 });
      if (p) {
        const avatarUrl = [
          ...mediaUrlService.resolveAvatarUrls(p.avatar_id, 400),
          ...mediaUrlService.resolveAvatarUrls(p.avatar_metadata, 400),
        ][0] || null;
        const userObj = {
          id:        p.id || userId,
          name:      p.full_name || "User",
          username:  p.username  || "user",
          avatar:    avatarUrl || p.full_name?.charAt(0)?.toUpperCase() || "X",
          verified:  p.verified || false,
          fullName:  p.full_name || "User",
          avatarId:  p.avatar_id || null,
          avatar_id: p.avatar_id || null,
          avatarMetadata: p.avatar_metadata || null,
        };
        setCurrentUser(userObj);
        setProfileData({
          id:       p.id,
          fullName: p.full_name,
          username: p.username,
          avatar:   avatarUrl,
          verified: p.verified,
          isPro:    p.is_pro,
        });
        setIsSubscribed(p.is_pro || false);
        callService.init(userId, p.full_name, p.avatar_id);
      }
    } catch { /* Silent */ }
  };

  const handleRefresh = useCallback(async () => {
    if (!isOnline) return;
    const now = Date.now();
    if (now - lastRefreshTime < 2000) return;
    setLastRefreshTime(now);
    setRefreshTrigger((p) => p + 1);
    loadWalletAndAvatar(user.id, profile).catch(() => {});
  }, [isOnline, lastRefreshTime, user?.id, profile]); // eslint-disable-line

  const { containerRef, indicatorRef, isRefreshing } =
    usePullToRefresh(handleRefresh, isMobile && !!user);

  const handleProfileUpdate = useCallback((up) => {
    setProfileData(up);
    setCurrentUser((prev) => ({
      ...prev,
      fullName: up.fullName,
      username: up.username,
      avatar:   up.avatar,
      verified: up.verified,
    }));
  }, []);

  // ── Sign out ─────────────────────────────────────────────────────────────
  const handleSignOut = useCallback(async () => {
    try {
      if (user?.id) {
        await pushService.unsubscribe(user.id).catch(() => {});
        notificationService.destroy();
        MessageNotificationService.cleanup();
        callService.cleanup();
      }
    } catch {}
    await signOut();
  }, [user?.id, signOut]);

  const getGreeting = useCallback(() => {
    const h = new Date().getHours();
    if (h < 12) return "Good Morning";
    if (h < 17) return "Good Afternoon";
    return "Good Evening";
  }, []);

  const handleJoinStream = useCallback((session) => {
    setStreamSession(session);
    setOverlayTab("stream");
  }, []);

  // ── MASTER NAVIGATION HANDLER ────────────────────────────────────────────
  const handleTabChange = useCallback((newTab, targetId) => {
    setShowMessages(false);
    setDmTargetUserId(null);
    setDmTargetGroupId(null);
    setDmFocusComposer(false);
    setShowNotifications(false);
    setShowSupport(false);
    setShowAdsCentre(false);
    setShowAdminDashboard(false);
    setDeepLinkTarget(null);
    setOverlayTab(null);
    setStreamSession(null);

    if (newTab === "support")       { setShowSupport(true);       return; }
    if (newTab === "notifications") { setShowNotifications(true); return; }
    if (newTab === "messages")      {
      setShowMessages(true);
      setDmInitialTab("chats");
      setDmTargetUserId(null);
      setDmTargetGroupId(null);
      setDmFocusComposer(false);
      setDmInitialStatusId(null);
      setDmCreateStatusOnOpen(false);
      return;
    }
    if (newTab === "trending") {
      if (isMobile) {
        setActiveTab("search");
        setMountedTabs((p) => new Set([...p, "search"]));
      }
      return;
    }
    if (newTab === "admin") {
      if (isAdmin) setShowAdminDashboard(true);
      return;
    }
    if (newTab === "marketplace") {
      setMarketplaceStoreId(targetId || null);
    }
    if (OVERLAY_TABS.has(newTab)) {
      if (newTab !== "stream") setStreamSession(null);
      setOverlayTab(newTab);
      return;
    }
    if (newTab !== "home") setFeedFilter(null);
    setActiveTab(newTab);
    setMountedTabs((p) => { if (p.has(newTab)) return p; return new Set([...p, newTab]); });
  }, [isAdmin, isMobile]);

  const handleOpenMessages = useCallback(() => {
    handleTabChange("messages");
  }, [handleTabChange]);

  const handleCreatePublishSuccess = useCallback((item, type) => {
    if (item?.id && (type === "culture" || item.category?.trim().toLowerCase() === "culture")) {
      handleTabChange("home");
    }
  }, [handleTabChange]);

  const openWalletCollections = useCallback(() => {
    setWalletDestination("collections");
    handleTabChange("wallet");
  }, [handleTabChange]);

  const handleWalletDestinationHandled = useCallback(() => {
    setWalletDestination(null);
  }, []);

  useEffect(() => {
    const openIdentitySection = () => {
      setAccountSection("identity");
      handleTabChange("account");
    };
    window.addEventListener("xeevia:open-identity", openIdentitySection);
    return () => window.removeEventListener("xeevia:open-identity", openIdentitySection);
  }, [handleTabChange]);

  useEffect(() => {
    const handleProfileShortcut = (event) => {
      const action = event.detail?.action;
      if (action === "ambassador") {
        handleTabChange("ambassador");
        return;
      }

      setAccountSection("profile");
      handleTabChange("account");
      setProfileShortcutRequest((previous) => ({ action, id: previous.id + 1 }));
    };
    window.addEventListener("xeevia:profile-shortcut", handleProfileShortcut);
    return () => window.removeEventListener("xeevia:profile-shortcut", handleProfileShortcut);
  }, [handleTabChange]);

  useEffect(() => {
    const handleProfileAppNavigation = (event) => {
      const tab = event.detail?.tab;
      if (["home", "search", "create", "community", "wallet", "account"].includes(tab)) {
        handleTabChange(tab);
      }
    };
    window.addEventListener("xeevia:profile-app-nav", handleProfileAppNavigation);
    return () => window.removeEventListener("xeevia:profile-app-nav", handleProfileAppNavigation);
  }, [handleTabChange]);

  useEffect(() => {
    const handleProfileSearch = (event) => {
      const query = event.detail?.query;
      if (typeof query !== "string" || !query.trim()) return;
      setExploreSearchRequest({ query: query.trim() });
      handleTabChange("search");
    };
    window.addEventListener("xeevia:profile-app-search", handleProfileSearch);
    return () => window.removeEventListener("xeevia:profile-app-search", handleProfileSearch);
  }, [handleTabChange]);

  useEffect(() => {
    const openCreatorOffers = () => {
      setAdsCentreInitialView("offers");
      setShowAdsCentre(true);
    };
    window.addEventListener("xeevia:open-ad-offers", openCreatorOffers);
    return () => window.removeEventListener("xeevia:open-ad-offers", openCreatorOffers);
  }, []);

  useEffect(() => {
    const handleProfileAppNavigation = (event) => {
      const tab = event.detail?.tab;
      if (["home", "search", "create", "community", "wallet", "account"].includes(tab)) {
        handleTabChange(tab);
      }
    };
    window.addEventListener("xeevia:profile-app-nav", handleProfileAppNavigation);
    return () => window.removeEventListener("xeevia:profile-app-nav", handleProfileAppNavigation);
  }, [handleTabChange]);

  const handleSearchNavigate = useCallback((query) => {
    setExploreSearchRequest({ query });
    handleTabChange("search");
  }, [handleTabChange]);

  const closeOverlayToAccount = useCallback(() => {
    setOverlayTab(null);
    setStreamSession(null);
    setActiveTab("account");
    setMountedTabs((p) => new Set([...p, "account"]));
  }, []);

  const closeOverlayToHome = useCallback(() => {
    setOverlayTab(null);
    setStreamSession(null);
    setActiveTab("home");
    setMountedTabs((p) => new Set([...p, "home"]));
  }, []);

  const handleOpenStatusFeed = useCallback((item) => {
    setShowMessages(true);
    setDmInitialTab("updates");
    setDmTargetUserId(null);
    setDmTargetGroupId(null);
    setDmInitialStatusId(item?.latest?.id || null);
    setDmCreateStatusOnOpen(Boolean(item?.isMe && !item?.statuses?.length));
  }, []);
  const handleDmCallActiveChange = useCallback((active) => {
    setHasActiveDmCall(Boolean(active));
  }, []);
  const handleActivateDmMessages = useCallback(() => {
    setShowMessages(true);
  }, []);
  const openGlobalCallMessages = useCallback(() => {
    const groupId = acceptedCallData?.groupId;
    if (groupId) {
      setDmTargetGroupId(groupId);
      setDmTargetUserId(null);
      setDmFocusComposer(false);
    } else {
      const otherUserId = acceptedCallData?.user?.id || acceptedCallData?.callerId;
      setDmTargetGroupId(null);
      if (otherUserId && otherUserId !== user.id) {
        setDmTargetUserId(otherUserId);
        setDmFocusComposer(true);
      }
    }
    setDmNavigationKey((key) => key + 1);
    setShowMessages(true);
    setShowActiveCall(false);
  }, [acceptedCallData, user.id]);

  const handleGlobalStartCall = useCallback((callInfo) => {
    if (!callInfo) return;
    const callId = callInfo.callId || callInfo.id || `call_${user.id}_${Date.now()}`;
    setAcceptedCallData({
      ...callInfo,
      callId,
      id: callInfo.id || callId,
      outgoing: true,
      accepted: false,
    });
    setShowActiveCall(true);
    setShowMessages(false);
  }, [user.id]);

  const viewProps    = {
    currentUser,
    userId: user.id,
    refreshTrigger,
    deepLinkTarget,
    onInitialHomeReady,
    themeMode: effectiveThemeMode,
    setThemeMode: handleThemeModeChange,
    canUseLightTheme,
    onNavigate: handleTabChange,
    onOpenDMUpdates: handleOpenStatusFeed,
    onStartCall: handleGlobalStartCall,
  };
  const wantsTrendingSidebar = ["home", "search", "create", "account", "sports"].includes(activeTab);

  useLayoutEffect(() => {
    const measureTrendingFit = () => {
      if (isMobile) {
        setHasRoomForTrending(false);
        return;
      }

      const frame = document.querySelector(".desktop-layout");
      if (!frame) {
        setHasRoomForTrending(false);
        return;
      }

      const frameWidth = frame.getBoundingClientRect().width;
      setHasRoomForTrending(shouldShowTrendingSidebar(frameWidth));
    };

    measureTrendingFit();
    window.addEventListener("resize", measureTrendingFit);

    return () => {
      window.removeEventListener("resize", measureTrendingFit);
    };
  }, [isMobile, wantsTrendingSidebar]);

  const showTrending = wantsTrendingSidebar && hasRoomForTrending;

  // ── Tab content ──────────────────────────────────────────────────────────
  const renderContent = () => {
    const tabs = [
      {
        id: "home",
        el: (
          <Suspense fallback={<TabSkeleton />}>
            <div ref={feedRef}>
              <HomeViewRouter
                {...viewProps}
                        routeActive={activeTab === "home"}
                clearDeepLink={clearDeepLink}
                homeSection={homeSection}
                setHomeSection={setHomeSection}
                feedFilter={feedFilter}
                onClearFilter={() => setFeedFilter(null)}
                onJoinStream={handleJoinStream}
                activeHomeTab={activeHomeTab}
                setActiveHomeTab={setActiveHomeTab}
                onFeedUnreadCountChange={handleFeedUnreadCountChange}
              />
            </div>
          </Suspense>
        ),
      },
      {
        id: "search",
        el: (
          <Suspense fallback={<TabSkeleton />}>
            <ExploreView
              {...viewProps}
              routeActive={activeTab === "search"}
              clearDeepLink={clearDeepLink}
              xrcService={xrcService}
              searchRequest={exploreSearchRequest}
            />
          </Suspense>
        ),
      },
      {
        id: "create",
        el: (
          <Suspense fallback={<TabSkeleton />}>
            <CreateView
              currentUser={currentUser}
              userId={user.id}
              onPublishSuccess={handleCreatePublishSuccess}
              activeCreateTab={activeCreateTab}
              onActiveCreateTabChange={setActiveCreateTab}
              registerCreateTabChangeHandler={registerCreateTabChangeHandler}
            />
          </Suspense>
        ),
      },
      {
        id: "community",
        el: (
          <Suspense fallback={<TabSkeleton />}>
            <CommunityView {...viewProps} activeTab={activeTab} />
          </Suspense>
        ),
      },
      {
        id: "marketplace",
        el: (
          <Suspense fallback={<TabSkeleton />}>
            <MarketplaceView
              currentUser={currentUser}
              initialStoreId={marketplaceStoreId}
              onClose={() => handleTabChange("home")}
            />
          </Suspense>
        ),
      },
      {
        id: "account",
        el: (
          <Suspense fallback={<TabSkeleton />}>
            <AccountView
              {...viewProps}
              accountSection={accountSection}
              setAccountSection={setAccountSection}
              profileShortcutRequest={profileShortcutRequest}
              setActiveTab={handleTabChange}
              isSubscribed={isSubscribed}
              onSignOut={handleSignOut}
              onProfileLoad={handleProfileUpdate}
              onNavigate={handleTabChange}
            />
          </Suspense>
        ),
      },
      {
        id: "wallet",
        el: (
          <Suspense fallback={<TabSkeleton />}>
            <WalletViewRouter
              userBalance={userBalance}
              setUserBalance={setUserBalance}
              isMobile={isMobile}
              userId={user.id}
              refreshTrigger={refreshTrigger}
              walletDestination={walletDestination}
              onWalletDestinationHandled={handleWalletDestinationHandled}
              isSectionActive={activeTab === "wallet" && !showAdminDashboard && !overlayTab}
            />
          </Suspense>
        ),
      },
    ];

    return (
      <>
        {tabs.map(({ id, el }) => {
          if (!mountedTabs.has(id)) return null;
          const isActive = activeTab === id && !showAdminDashboard && !overlayTab;
          return (
            <div
              key={id}
              className={isActive ? `app-route-panel app-route-panel-active app-route-enter-${navigationDirection}` : "app-route-panel"}
              style={{ display: isActive ? "block" : "none", width: "100%" }}
            >
              {el}
            </div>
          );
        })}
      </>
    );
  };

  // ── Overlay views ────────────────────────────────────────────────────────
  const renderOverlay = () => {
    const renderProgramOverlay = (program) => (
      <Suspense fallback={null}>
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9500,
            background: "var(--bg-strong)",
            overflowY: "auto",
            fontFamily: "'DM Sans','Inter',system-ui,sans-serif",
          }}
        >
          <div
            style={{
              position: "sticky",
              top: 0,
              zIndex: 10,
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: isMobile ? "12px 16px" : "14px 24px",
              background: "#000",
              borderBottom: "1px solid var(--surface-border)",
            }}
          >
            <button
              onClick={closeOverlayToAccount}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 7,
                background: "transparent",
                border: "none",
                color: "var(--accent)",
                fontWeight: 700,
                fontSize: 14,
                cursor: "pointer",
                fontFamily: "inherit",
                padding: "6px 0",
              }}
            >
              ← Back
            </button>
          </div>
          <AmbassadorView program={program} />
        </div>
      </Suspense>
    );
    const overlayViews = {
      analytics: (
        <Suspense fallback={null}>
          <AnalyticsView
            onClose={closeOverlayToAccount}
          />
        </Suspense>
      ),
      upgrade: (
        <Suspense fallback={null}>
          <UpgradeView currentUser={currentUser} onClose={closeOverlayToAccount} />
        </Suspense>
      ),
      sports: (
        <Suspense fallback={<TabSkeleton />}>
          <div style={{ position: "fixed", inset: 0, zIndex: 9500, overflowY: "auto", background: "var(--bg-strong, #050505)" }}>
            <SportsView currentUser={currentUser} userId={user.id} onClose={closeOverlayToHome} />
          </div>
        </Suspense>
      ),
      rewards: (
        <Suspense fallback={null}>
          <RewardsView
            currentUser={currentUser}
            userId={user.id}
            onClose={closeOverlayToAccount}
          />
        </Suspense>
      ),
      stream: (
        <Suspense fallback={null}>
          <StreamView
            currentUser={currentUser}
            userId={user.id}
            onClose={closeOverlayToHome}
            streamSession={streamSession}
          />
        </Suspense>
      ),
      giftcards: (
        <Suspense fallback={null}>
          <GiftCardsView
            currentUser={currentUser}
            userId={user.id}
            initialRecipient={giftRecipient}
            onClose={closeOverlayToAccount}
          />
        </Suspense>
      ),
      ambassador: renderProgramOverlay("ambassador"),
      referral: renderProgramOverlay("referral"),
      oracle: (
        <Suspense fallback={<TabSkeleton />}>
          <XRCOracleExplorer
            xrcService={xrcService}
            currentUser={currentUser}
            onClose={closeOverlayToAccount}
          />
        </Suspense>
      ),
    };

    if (!overlayTab || !overlayViews[overlayTab]) return null;
    return <div key={overlayTab}>{overlayViews[overlayTab]}</div>;
  };

  // ── Sidebar ──────────────────────────────────────────────────────────────
  const renderSidebar = () => {
    if (isMobile || showAdminDashboard) return null;
    if (effectiveIsAdmin) {
      return (
        <Suspense fallback={null}>
          <AdminSidebar
            activeTab={activeTab}
            setActiveTab={handleTabChange}
            onSignOut={handleSignOut}
            user={user}
            adminData={adminData}
            onOpenDashboard={() => setShowAdminDashboard(true)}
            onOpenAdsCentre={() => setShowAdsCentre(true)}
            xrcService={xrcService}
            unreadCounts={homeTabUnreadCounts}
          />
        </Suspense>
      );
    }
    return (
      <Suspense fallback={null}>
        <Sidebar
          activeTab={activeTab}
          setActiveTab={handleTabChange}
          onPrefetchCommunity={() => {
            loadCommunityView().catch((error) => {
              console.error("Failed to preload community view:", error);
            });
          }}
          sidebarOpen={sidebarOpen}
          setSidebarOpen={setSidebarOpen}
          onSignOut={handleSignOut}
          user={user}
          xrcService={xrcService}
          setActiveHomeTab={setActiveHomeTab}
          onOpenAdsCentre={() => setShowAdsCentre(true)}
          onOpenCollections={openWalletCollections}
          unreadCounts={homeTabUnreadCounts}
        />
      </Suspense>
    );
  };

  const currentUserNorm = {
    id:        currentUser.id,
    name:      currentUser.fullName || currentUser.name || "User",
    fullName:  currentUser.fullName || currentUser.name || "User",
    username:  currentUser.username || "user",
    avatar:    currentUser.avatar,
    avatarId:  currentUser.avatarId || currentUser.avatar_id,
    avatar_id: currentUser.avatar_id || currentUser.avatarId,
    verified:  currentUser.verified || false,
  };

  return (
    <div className="app-container">
      <OfflineBanner visible={showOfflineBanner} />

      {showAdminDashboard && effectiveIsAdmin && (
        <Suspense fallback={<AdminDashboardLoader />}>
          <AdminDashboard
            adminData={adminData}
            onClose={() => setShowAdminDashboard(false)}
            xrcService={xrcService}
          />
        </Suspense>
      )}

      {showAdsCentre && (
        <Suspense fallback={<AdsCentreLoader />}>
          <AdsCentre
            userId={user.id}
            initialView={adsCentreInitialView}
            onClose={() => {
              setShowAdsCentre(false);
              setAdsCentreInitialView("overview");
            }}
          />
        </Suspense>
      )}

      {renderOverlay()}

      <div
        style={{
          visibility:    showAdminDashboard ? "hidden" : "visible",
          pointerEvents: showAdminDashboard ? "none"   : "auto",
        }}
      >
        {!isMobile && (
        <Suspense fallback={null}>
          <DesktopHeader
            activeTab={activeTab}
            setActiveTab={handleTabChange}
            themeMode={effectiveThemeMode}
            setThemeMode={canUseLightTheme ? handleThemeModeChange : undefined}
            userBalance={userBalance}
            currentUser={currentUser}
            getGreeting={getGreeting}
            setSidebarOpen={setSidebarOpen}
            onNotificationClick={() => setShowNotifications(true)}
            onSupportClick={() => setShowSupport(true)}
            onOpenMessages={handleOpenMessages}
            isMessagesOpen={showMessages}
            profile={profileData}
            userId={user?.id}
            onSignOut={handleSignOut}
            activeHomeTab={activeHomeTab}
            setActiveHomeTab={setActiveHomeTab}
            activeCreateTab={activeCreateTab}
            onCreateTabChange={requestCreateTabChange}
            accountSection={accountSection}
            setAccountSection={setAccountSection}
            unreadCounts={homeTabUnreadCounts}
          />
        </Suspense>
      )}
      {isMobile && (
        <Suspense fallback={null}>
          <MobileHeader
            userBalance={userBalance}
            getGreeting={getGreeting}
            themeMode={effectiveThemeMode}
            setThemeMode={canUseLightTheme ? handleThemeModeChange : undefined}
            setActiveTab={handleTabChange}
            onNotificationClick={() => setShowNotifications(true)}
            onSupportClick={() => setShowSupport(true)}
            onOpenMessages={handleOpenMessages}
            isMessagesOpen={showMessages}
            profile={profileData}
            userId={user?.id}
            currentUser={currentUser}
            onSignOut={handleSignOut}
            activeTab={activeTab}
            activeHomeTab={activeHomeTab}
            setActiveHomeTab={setActiveHomeTab}
            unreadCounts={homeTabUnreadCounts}
          />
        </Suspense>
      )}

      {renderSidebar()}

      {!isMobile && (
        <div className={`desktop-layout${wantsTrendingSidebar && !showTrending ? " desktop-layout--without-trending" : ""}${activeTab === "marketplace" ? " desktop-layout--marketplace" : ""}${activeTab === "create" ? " desktop-layout--create" : ""}`}>
          {sidebarOpen && <div className="left-sidebar-placeholder" />}
          <main
            ref={containerRef}
            className={`main-content-desktop${activeTab === "home" ? " main-content-desktop--home" : ""}${activeTab === "create" ? " main-content-desktop--create" : ""}`}
          >
            {renderContent()}
          </main>
          {wantsTrendingSidebar && (
            <Suspense fallback={null}>
              <TrendingSidebar
                currentUser={currentUser}
                isMobile={false}
                setActiveTab={handleTabChange}
                setFeedFilter={setFeedFilter}
                onJoinStream={handleJoinStream}
                onSearchNavigate={handleSearchNavigate}
              />
            </Suspense>
          )}
        </div>
      )}

      {isMobile && (
        <main
          ref={containerRef}
          className={`main-content-mobile${activeTab === "home" ? " main-content-mobile--home" : ""}${activeTab === "create" ? " main-content-mobile--create" : ""}`}
        >
          <PullToRefreshIndicator
            indicatorRef={indicatorRef}
            isRefreshing={isRefreshing}
          />
          {renderContent()}
        </main>
      )}

      {isMobile && activeTab !== "marketplace" && (
        <Suspense fallback={null}>
          <MobileBottomNav
            activeTab={activeTab}
            activeHomeTab={activeHomeTab}
            setActiveTab={handleTabChange}
            currentUser={currentUser}
            xrcService={xrcService}
            onOpenAdsCentre={() => setShowAdsCentre(true)}
            onOpenCollections={openWalletCollections}
            unreadCounts={homeTabUnreadCounts}
          />
        </Suspense>
      )}
    </div>

      {showExitPrompt && (
        <div
          style={{
            position:   "fixed",
            bottom:     isMobile ? "68px" : "20px",
            left:       "50%",
            transform:  "translateX(-50%)",
            background: "var(--panel)",
            color:      "var(--accent)",
            padding:    "12px 24px",
            borderRadius: "8px",
            fontSize:   "calc((14px) + 1px)",
            fontWeight: "600",
            zIndex:     10000,
            border:     "1px solid var(--accent)",
            animation:  "xSlideUp .3s ease-out",
          }}
        >
          Use your browser controls to leave the app
        </div>
      )}

      <Suspense fallback={null}>
        <NotificationSidebar
          isOpen={showNotifications}
          onClose={() => setShowNotifications(false)}
          userId={user?.id}
          currentUser={currentUser}
          onNavigate={handleNotificationNavigate}
        />
      </Suspense>
      <Suspense fallback={null}>
        <SupportSidebar
          isOpen={showSupport}
          onClose={() => setShowSupport(false)}
          isMobile={isMobile}
          userId={user?.id}
        />
      </Suspense>

      {(showMessages || hasActiveDmCall) && (
        <Suspense fallback={null}>
          <DMMessagesView
            currentUser={currentUserNorm}
            isVisible={showMessages}
            onCallActiveChange={handleDmCallActiveChange}
            onActivateMessages={handleActivateDmMessages}
            onClose={() => {
              setShowMessages(false);
              setDmTargetUserId(null);
              setDmTargetGroupId(null);
              setDmFocusComposer(false);
              setDmInitialTab("chats");
              setDmInitialStatusId(null);
              setDmCreateStatusOnOpen(false);
            }}
            initialOtherUserId={dmTargetUserId}
            initialGroupId={dmTargetGroupId}
            focusComposer={dmFocusComposer}
            navigationKey={dmNavigationKey}
            initialTab={dmInitialTab}
            initialStatusId={dmInitialStatusId}
            openCreateStatus={dmCreateStatusOnOpen}
            onNavigate={handleNotificationNavigate}
          />
        </Suspense>
      )}

      {acceptedCallData && (
        <div style={{ position: "fixed", inset: 0, zIndex: 100001, background: "var(--overlay)", display: showActiveCall ? "block" : "none" }}>
          <Suspense fallback={null}>
            <ActiveCall
              key={acceptedCallData.callId || acceptedCallData.id}
              call={acceptedCallData}
              onEnd={() => { setShowActiveCall(false); setAcceptedCallData(null); }}
              onRetry={(retryCall) => {
                setAcceptedCallData(retryCall);
                setShowActiveCall(true);
              }}
              onMessage={openGlobalCallMessages}
              onMinimize={openGlobalCallMessages}
              quickEndRef={globalCallEndRef}
              currentUser={currentUserNorm}
            />
          </Suspense>
        </div>
      )}
      {acceptedCallData && !showActiveCall && (
        <div
          role="status"
          aria-label="Call in progress"
          style={{
            position: "fixed", left: "50%", bottom: "max(18px, env(safe-area-inset-bottom))",
            transform: "translateX(-50%)", zIndex: 100002, display: "flex", alignItems: "center",
            gap: 10, padding: "10px 12px", border: "1px solid rgba(163,230,53,.28)",
            borderRadius: 16, background: "rgba(10,14,10,.96)", color: "#fff",
            boxShadow: "0 12px 40px rgba(0,0,0,.4)", backdropFilter: "blur(16px)",
          }}
        >
          <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: "#84cc16" }}/>
          <span style={{ maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 13, fontWeight: 700 }}>
            {acceptedCallData.name || acceptedCallData.groupName || "Call in progress"}
          </span>
          <button type="button" onClick={openGlobalCallMessages} style={{ border: 0, borderRadius: 10, padding: "8px 10px", background: "rgba(255,255,255,.1)", color: "inherit", cursor: "pointer" }}>
            Messages
          </button>
          <button type="button" onClick={() => setShowActiveCall(true)} style={{ border: 0, borderRadius: 10, padding: "8px 10px", background: "rgba(132,204,22,.2)", color: "#d9ff9d", cursor: "pointer" }}>
            Return
          </button>
          <button type="button" onClick={() => globalCallEndRef.current?.()} aria-label="End call" style={{ border: 0, borderRadius: 10, padding: "8px 10px", background: "rgba(239,68,68,.2)", color: "#fecaca", cursor: "pointer" }}>
            End
          </button>
        </div>
      )}

      <Suspense fallback={null}>
        <IncomingCallToast
          onDecline={(callId, callData) => {
            const decline = callData?.groupName
              ? callService.declineGroupCallInvitation(callId)
              : callService.declineCall(callId);
            decline.catch((error) => console.error("[Call] Could not decline invitation:", error));
          }}
        />
      </Suspense>

      <Suspense fallback={null}>
        <InAppNotificationToast
          navigate={handleNotificationNavigate}
          addToastRef={addToastRef}
        />
      </Suspense>

      {user?.id && (
        <Suspense fallback={null}>
          <PushPermissionNudge userId={user.id} />
        </Suspense>
      )}

      <Suspense fallback={null}>
        <AccountSwitchPrompt
          userId={user?.id}
          userName={currentUser?.name || profile?.full_name || null}
          onSwitchAccount={() => {
            try {
              window.dispatchEvent(new CustomEvent("xv:request_account_switch"));
            } catch {}
          }}
        />
      </Suspense>

      {showOfflineBanner && (
        <Suspense fallback={null}>
          <NetworkError
            onRetry={() => {
              setShowOfflineBanner(false);
              handleRefresh();
            }}
          />
        </Suspense>
      )}

      <style>{`
        @keyframes xSlideUp {
          from { transform: translateX(-50%) translateY(20px); opacity: 0; }
          to   { transform: translateX(-50%) translateY(0);    opacity: 1; }
        }
        .sidebar, .xv-sidebar { z-index: 10 !important; }
        .sdm-portal { position: fixed !important; inset: 0 !important; z-index: 10050 !important; }
      `}</style>
    </div>
  );
});
MainApp.displayName = "MainApp";

// ── AppRouter ─────────────────────────────────────────────────────────────────
function StartupRecovery({
  title,
  message,
  retryLabel = "Try again",
  onRetry,
  onSignOut,
}) {
  return (
    <main className="startup-recovery" role="alert">
      <section className="startup-recovery-card" aria-labelledby="startup-recovery-title">
        <div className="startup-recovery-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none">
            <path d="M12 8v4m0 4h.01M10.3 3.9 2.8 17a2 2 0 0 0 1.7 3h15a2 2 0 0 0 1.7-3l-7.5-13.1a2 2 0 0 0-3.4 0Z" />
          </svg>
        </div>
        <p className="startup-recovery-eyebrow">Connection recovery</p>
        <h1 id="startup-recovery-title">{title}</h1>
        <p className="startup-recovery-message">{message}</p>
        <div className="startup-recovery-actions">
          <button type="button" className="startup-recovery-primary" onClick={onRetry}>
            {retryLabel}
          </button>
          {onSignOut && (
            <button type="button" className="startup-recovery-secondary" onClick={onSignOut}>
              Sign out
            </button>
          )}
        </div>
      </section>
      <style>{`
        .startup-recovery {
          min-height: 100dvh;
          display: grid;
          place-items: center;
          padding: max(24px, env(safe-area-inset-top)) 20px max(24px, env(safe-area-inset-bottom));
          color: #f5f7f2;
          background:
            radial-gradient(ellipse at 50% 35%, rgba(132,204,22,.11), transparent 58%),
            #050605;
          font-family: Inter, system-ui, sans-serif;
        }
        .startup-recovery-card {
          width: min(100%, 440px);
          padding: clamp(26px, 7vw, 40px);
          text-align: center;
          border: 1px solid rgba(255,255,255,.1);
          border-radius: 24px;
          background: linear-gradient(160deg, rgba(22,25,20,.96), rgba(11,12,11,.98));
          box-shadow: 0 24px 80px rgba(0,0,0,.5), inset 0 1px rgba(255,255,255,.04);
        }
        .startup-recovery-mark {
          width: 52px;
          height: 52px;
          margin: 0 auto 20px;
          display: grid;
          place-items: center;
          border: 1px solid rgba(163,230,53,.28);
          border-radius: 16px;
          color: #b7ed68;
          background: rgba(132,204,22,.09);
        }
        .startup-recovery-mark svg {
          width: 25px;
          height: 25px;
          stroke: currentColor;
          stroke-width: 1.7;
          stroke-linecap: round;
          stroke-linejoin: round;
        }
        .startup-recovery-eyebrow {
          margin: 0 0 10px;
          color: #a3e635;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: .14em;
          text-transform: uppercase;
        }
        .startup-recovery-card h1 {
          margin: 0;
          font-size: clamp(22px, 6vw, 28px);
          line-height: 1.2;
          letter-spacing: -.035em;
        }
        .startup-recovery-message {
          margin: 12px auto 26px;
          max-width: 340px;
          color: #a6aaa1;
          font-size: 14px;
          line-height: 1.65;
        }
        .startup-recovery-actions {
          display: flex;
          justify-content: center;
          flex-wrap: wrap;
          gap: 10px;
        }
        .startup-recovery-actions button {
          min-height: 46px;
          padding: 0 20px;
          border-radius: 12px;
          font: inherit;
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
          transition: background-color .16s ease, border-color .16s ease, transform .16s ease;
        }
        .startup-recovery-primary {
          border: 1px solid #b7ed68;
          color: #11170a;
          background: #a3e635;
        }
        .startup-recovery-primary:hover { background: #b7ed68; transform: translateY(-1px); }
        .startup-recovery-secondary {
          border: 1px solid rgba(255,255,255,.14);
          color: #e5e7eb;
          background: rgba(255,255,255,.045);
        }
        .startup-recovery-secondary:hover {
          border-color: rgba(255,255,255,.28);
          background: rgba(255,255,255,.08);
        }
        .startup-recovery-actions button:focus-visible {
          outline: 2px solid #d9f99d;
          outline-offset: 3px;
        }
        @media (max-width: 420px) {
          .startup-recovery-actions { flex-direction: column; }
          .startup-recovery-actions button { width: 100%; }
        }
        @media (prefers-reduced-motion: reduce) {
          .startup-recovery-actions button { transition: none; }
          .startup-recovery-primary:hover { transform: none; }
        }
      `}</style>
    </main>
  );
}

function releaseBootSplash() {
  window.__xvHideBootSplash?.();
}

function BootSplashRelease() {
  useEffect(() => {
    releaseBootSplash();
  }, []);
  return null;
}

function AppRouter() {
  const {
    user, profile,
    loading,
    profileLoadError,
    refreshProfile,
    signOut,
  } = useAuth();

  const [authLoadStalled, setAuthLoadStalled] = useState(false);
  const [initialHomeReady, setInitialHomeReady] = useState(false);
  const [startupTimedOut, setStartupTimedOut] = useState(false);
  const markInitialHomeReady = useCallback(() => setInitialHomeReady(true), []);
  const hasAuthUser = Boolean(user);
  const hasStartupSession = Boolean(user && profile);
  const pathname = typeof window !== "undefined" ? window.location.pathname : "";
  const publicXrdMatch = pathname.match(/^\/xrd\/([^/]+)\/?$/);
  const xrcProfileMatch = pathname.match(/^\/xrc\/([^/]+)\/?$/);

  useEffect(() => {
    if (!xrcProfileMatch || user || typeof window === "undefined") return;
    try {
      window.sessionStorage.setItem(
        XRC_AUTH_RETURN_KEY,
        `${window.location.pathname}${window.location.search}${window.location.hash}`,
      );
    } catch (error) {
      console.error("[XRC] Could not preserve the deep link through sign-in:", error);
    }
  }, [pathname, user?.id]);

  useEffect(() => {
    if (!user?.id || typeof window === "undefined") return;
    try {
      const destination = window.sessionStorage.getItem(XRC_AUTH_RETURN_KEY);
      if (!destination) return;
      const parsed = new URL(destination, window.location.origin);
      if (parsed.origin !== window.location.origin || !/^\/xrc\/[^/]+\/?$/.test(parsed.pathname)) {
        window.sessionStorage.removeItem(XRC_AUTH_RETURN_KEY);
        return;
      }
      const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (currentPath === destination) {
        window.sessionStorage.removeItem(XRC_AUTH_RETURN_KEY);
        return;
      }
      window.sessionStorage.removeItem(XRC_AUTH_RETURN_KEY);
      window.location.replace(`${parsed.pathname}${parsed.search}${parsed.hash}`);
    } catch (error) {
      console.error("[XRC] Could not restore the deep link after sign-in:", error);
    }
  }, [pathname, user?.id]);

  useEffect(() => {
    if (!hasStartupSession) return undefined;

    const startupTimer = setTimeout(() => setStartupTimedOut(true), 30_000);
    return () => {
      clearTimeout(startupTimer);
    };
  }, [hasStartupSession, user?.id]);

  useEffect(() => {
    const isLazyPublicRoute =
      pathname === "/terms" ||
      pathname === "/privacy" ||
      /^\/xrd\/[^/]+\/?$/.test(pathname) ||
      /^\/xrc\/[^/]+\/?$/.test(pathname);

    if (
      pathname === "/auth/link-callback" ||
      (!isLazyPublicRoute &&
        (authLoadStalled ||
          (startupTimedOut && !initialHomeReady) ||
          (!loading &&
            (!hasAuthUser || hasStartupSession || profileLoadError))))
    ) {
      releaseBootSplash();
    }
  }, [
    authLoadStalled,
    initialHomeReady,
    hasAuthUser,
    hasStartupSession,
    loading,
    pathname,
    profileLoadError,
    startupTimedOut,
  ]);

  useEffect(() => {
    if (!loading) {
      setAuthLoadStalled(false);
      return undefined;
    }
    const timer = setTimeout(() => {
      setAuthLoadStalled(true);
    }, 30_000);
    return () => clearTimeout(timer);
  }, [loading]);

  // ── Handle public pages (no auth required) ────────────────────────────────
  if (pathname === "/terms") {
    return (
      <Suspense fallback={null}>
        <BootSplashRelease />
        <TermsOfService />
      </Suspense>
    );
  }
  if (pathname === "/privacy") {
    return (
      <Suspense fallback={null}>
        <BootSplashRelease />
        <PrivacyPolicy />
      </Suspense>
    );
  }

  if (pathname === "/auth/link-callback") return <LinkIdentityCallback />;

  if (publicXrdMatch) {
    return (
      <Suspense fallback={null}>
        <BootSplashRelease />
        <PublicXrdSharePage username={decodeRouteSegment(publicXrdMatch[1])} currentUser={user} />
      </Suspense>
    );
  }

  if (loading) {
    return authLoadStalled
      ? (
        <StartupRecovery
          title="Xeevia is taking longer to start"
          message="Your secure session is still being checked. Check your connection, then reload to try again."
          retryLabel="Reload Xeevia"
          onRetry={() => window.location.reload()}
        />
      )
      : null;
  }
  if (!user) return <AuthWall />;
  if (xrcProfileMatch) {
    return (
      <Suspense fallback={null}>
        <BootSplashRelease />
        <XrcProfileRoute username={decodeRouteSegment(xrcProfileMatch[1])} currentUser={user} />
      </Suspense>
    );
  }
  if (!profile && !profileLoadError) return null;
  if (!profile) {
    return (
      <StartupRecovery
        title="We couldn’t load your profile"
        message="Xeevia tried several times but could not reach your profile. Your session is still active. Check your connection and try again."
        onRetry={refreshProfile}
        onSignOut={signOut}
      />
    );
  }
  if (startupTimedOut && !initialHomeReady) {
    return (
      <StartupRecovery
        title="Xeevia is taking longer to start"
        message="Your session is active, but the home feed is taking too long to prepare. Check your connection and reload to try again."
        retryLabel="Reload Xeevia"
        onRetry={() => window.location.reload()}
      />
    );
  }
  return <MainApp onInitialHomeReady={markInitialHomeReady} />;
}

// ── Root ──────────────────────────────────────────────────────────────────────
const App = () => (
  <ToastProvider>
    <AuthProvider>
      <AccountLinkingProvider>
        <BoostStyles />
        <AppRouter />
      </AccountLinkingProvider>
    </AuthProvider>
  </ToastProvider>
);

export default App;