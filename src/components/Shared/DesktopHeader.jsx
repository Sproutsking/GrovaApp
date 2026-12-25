// ============================================================================
// src/components/Header/DesktopHeader.jsx
// [4-TAB] Added "news" tab — Posts | Reels | Stories | News
// All other logic (real-time badges, typing animation, messages) unchanged.
// ============================================================================

import React, { Suspense, lazy, useState, useEffect, useRef, useCallback } from "react";
import {
  Clock, Bell, HelpCircle, Gamepad2, Coins, Radio, BarChart2, TrendingUp, MessageCircleMore,
  UserCircle, Fingerprint, LayoutDashboard, Settings, Image, Film, Compass, BookOpen,
} from "lucide-react";
import notificationService from "../../services/notifications/notificationService";
import conversationState from "../../services/messages/ConversationStateManager";
import onlineStatusService from "../../services/messages/onlineStatusService";
import { fetchDirectMessageUnreadSummary } from "../../services/messages/unreadMessageService";
import AvatarDropdown from "../Shared/AvatarDropdown";
import { supabase } from "../../services/config/supabase";
import mediaUrlService from "../../services/shared/mediaUrlService";
import { getBoostNameDesign } from "../../services/boost/boostThemes";
import useTrinitylens from "../../hooks/useTrinitylens";

const DMMessagesView = lazy(() => import("../Messages/DMMessagesView"));

// ── Boost tier colours ────────────────────────────────────────────────────────
const TIER_GREETING_COLORS = {
  silver:  "#d4d4d4",
  gold:    "#fbbf24",
  diamond: "#a78bfa",
};
const DIAMOND_THEME_COLORS = {
  "diamond-cosmos":  "#a78bfa",
  "diamond-glacier": "#60a5fa",
  "diamond-emerald": "#34d399",
  "diamond-rose":    "#f472b6",
  "diamond-void":    "#e5e5e5",
  "diamond-inferno": "#ff6b35",
  "diamond-aurora":  "#22d3ee",
};
const getGreetingColor = (profile) => {
  const tier    = profile?.subscription_tier ?? profile?.subscriptionTier ?? "standard";
  const themeId = profile?.boost_selections?.themeId ?? null;
  const design = getBoostNameDesign(tier, profile?.boost_selections?.fontId, profile?.boost_selections?.colorId);
  if (!TIER_GREETING_COLORS[tier]) return "#d1d5db";
  if (tier === "diamond" && themeId && DIAMOND_THEME_COLORS[themeId])
    return DIAMOND_THEME_COLORS[themeId];
  return design.color?.color || TIER_GREETING_COLORS[tier];
};

// ── Custom tab icons ──────────────────────────────────────────────────────────
const PostsIcon = ({ active }) => (
  <svg width="17" height="17" viewBox="0 0 17 17" fill="none">
    <rect x="0.85" y="0.85" width="6.3" height="6.3" rx="1.4"
      fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5"/>
    <rect x="9.85" y="0.85" width="6.3" height="6.3" rx="1.4"
      fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5"/>
    <rect x="0.85" y="9.85" width="6.3" height="6.3" rx="1.4"
      fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5"/>
    <rect x="9.85" y="9.85" width="6.3" height="6.3" rx="1.4"
      fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="1.8 1.6"/>
  </svg>
);

const StoriesIcon = ({ active }) => (
  <svg width="17" height="17" viewBox="0 0 17 17" fill="none">
    <path
      d="M8.5 1.2L10.4 6.1H15.7L11.4 9L12.9 14.1L8.5 11.1L4.1 14.1L5.6 9L1.3 6.1H6.6L8.5 1.2Z"
      fill={active ? "currentColor" : "none"}
      stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round"/>
  </svg>
);

// ── [4-TAB] News icon — newspaper / article design ───────────────────────────
const NewsIcon = ({ active }) => (
  <svg width="17" height="17" viewBox="0 0 17 17" fill="none">
    <rect x="1" y="2.5" width="15" height="12" rx="1.8"
      fill={active ? "currentColor" : "none"}
      stroke="currentColor" strokeWidth="1.4"/>
    {/* Header bar */}
    <rect x="3" y="5" width="11" height="2"
      rx="0.6"
      fill={active ? "rgba(0,0,0,0.55)" : "currentColor"}/>
    {/* Body lines */}
    <line x1="3" y1="9"  x2="10" y2="9"  stroke={active ? "rgba(0,0,0,0.45)" : "currentColor"} strokeWidth="1.1" strokeLinecap="round"/>
    <line x1="3" y1="11.5" x2="10" y2="11.5" stroke={active ? "rgba(0,0,0,0.45)" : "currentColor"} strokeWidth="1.1" strokeLinecap="round"/>
    {/* Right image placeholder */}
    <rect x="11.2" y="8.5" width="3.3" height="3.8" rx="0.7"
      fill={active ? "rgba(0,0,0,0.35)" : "none"}
      stroke={active ? "none" : "currentColor"}
      strokeWidth="1.1"/>
  </svg>
);

// ── Culture icon (globe + hearts) ──────────────────────────────────────────
const CultureIcon = ({ active }) => (
  <svg width="17" height="17" viewBox="0 0 17 17" fill="none">
    <circle cx="8.5" cy="8.5" r="7" fill="none" stroke="currentColor" strokeWidth="1.2" />
    <path d="M8.5 2.5 Q 10.5 5 10.5 8.5 Q 10.5 12 8.5 14.5" stroke="currentColor" strokeWidth="1" fill="none" />
    <path d="M8.5 2.5 Q 6.5 5 6.5 8.5 Q 6.5 12 8.5 14.5" stroke="currentColor" strokeWidth="1" fill="none" />
    <line x1="2" y1="8.5" x2="15" y2="8.5" stroke="currentColor" strokeWidth="1" />
    <circle cx="5" cy="5" r="0.9" fill={active ? "currentColor" : "#ff6b9d"} opacity={active ? 1 : 0.8} />
    <circle cx="12" cy="6" r="0.9" fill={active ? "currentColor" : "#ff6b9d"} opacity={active ? 1 : 0.8} />
  </svg>
);

// ── [4-TAB] Nav tabs array — unified feed + stories + news + culture ──────
const NAV_TABS = [
  { id: "feed",    Icon: PostsIcon,   label: "Feed"    },
  { id: "stories", Icon: StoriesIcon, label: "Stories" },
  { id: "news",    Icon: NewsIcon,    label: "News"    },
  { id: "culture", Icon: CultureIcon, label: "Culture" },
];

const ACCOUNT_TABS = [
  { id: "profile", Icon: UserCircle, label: "Profile" },
  { id: "identity", Icon: Fingerprint, label: "Identity" },
  { id: "dashboard", Icon: LayoutDashboard, label: "Dashboard" },
  { id: "settings", Icon: Settings, label: "Settings" },
];

const CREATE_TABS = [
  { id: "post", Icon: Image, label: "Post" },
  { id: "reel", Icon: Film, label: "Reel" },
  { id: "culture", Icon: Compass, label: "Culture" },
  { id: "story", Icon: BookOpen, label: "Story" },
];

const TRINITY_TABS = {
  gaming: [
    { id: "feed",   Icon: PostsIcon, label: "Feed" },
    { id: "clips",  Icon: Gamepad2, label: "Clips" },
    { id: "news",   Icon: NewsIcon,  label: "News" },
    { id: "live",   Icon: Radio,     label: "Live" },
  ],
  web3: [
    { id: "feed",   Icon: PostsIcon,   label: "Feed" },
    { id: "news",   Icon: NewsIcon,    label: "News" },
    { id: "alpha",   Icon: TrendingUp, label: "Alpha" },
    { id: "tokens",  Icon: Coins,      label: "Tokens" },
    { id: "signals", Icon: BarChart2,  label: "Signals" },
  ],
  streaming: [
    { id: "feed",    Icon: PostsIcon, label: "Feed" },
    { id: "live",    Icon: Radio, label: "Live" },
    { id: "events",  Icon: StoriesIcon, label: "Events" },
    { id: "network", Icon: CultureIcon, label: "Network" },
  ],
};

// ── Component ─────────────────────────────────────────────────────────────────
const DesktopHeader = ({
  currentUser,
  getGreeting = () => {
    const h = new Date().getHours();
    if (h < 12) return "Good Morning";
    if (h < 17) return "Good Afternoon";
    return "Good Evening";
  },
  onNotificationClick,
  onSupportClick,
  onOpenMessages,
  isMessagesOpen = false,
  setActiveTab,
  activeTab,
  profile,
  userId,
  onSignOut,
  activeHomeTab,
  setActiveHomeTab,
  activeCreateTab = "post",
  onCreateTabChange,
  accountSection = "profile",
  setAccountSection,
  unreadCounts = {},
  themeMode = "dark",
  setThemeMode,
}) => {
  const isOnHome = activeTab === "home";
  const isOnAccount = activeTab === "account";
  const isOnCreate = activeTab === "create";
  const { activeTrinityLens } = useTrinitylens();
  // ── Instant trinity mode transition ────────────────────────────────────────
  const trinityTransition = 'all 0.15s cubic-bezier(0.25, 0.46, 0.45, 0.94)';
  const headerTabs = activeTrinityLens === "everyday" ? NAV_TABS : TRINITY_TABS[activeTrinityLens];
  const selectedHomeTab = headerTabs.some(tab => tab.id === activeHomeTab) ? activeHomeTab : headerTabs[0].id;
  const showGreeting = isOnHome && selectedHomeTab === "feed";
  const [displayedText,  setDisplayedText]  = useState("");
  const [isTyping,       setIsTyping]        = useState(false);
  const [greetingText,   setGreetingText]    = useState(getGreeting());
  const [imageLoaded,    setImageLoaded]     = useState(false);
  const [imageError,     setImageError]      = useState(false);
  const [badgeCount,     setBadgeCount]      = useState(() => notificationService.getHeaderBadgeCountSync());
  const [unreadMessages, setUnreadMessages]  = useState(0);
  const [showMessages,   setShowMessages]    = useState(false);
  const messagesOpen = isMessagesOpen || showMessages;

  const timerRef        = useRef(null);
  const typeIntervalRef = useRef(null);
  const showMessagesRef = useRef(false);
  const myConvSetRef    = useRef(new Set());
  const refreshingUnreadRef = useRef(false);
  const pollRef         = useRef(null);

  useEffect(() => { showMessagesRef.current = messagesOpen; }, [messagesOpen]);

  const avatarMetadata = profile?.avatar_metadata || profile?.avatarMetadata || currentUser?.avatar_metadata || currentUser?.avatarMetadata || {};
  let avatarUrl = profile?.avatar_url || profile?.avatarUrl || profile?.avatar || avatarMetadata.url || avatarMetadata.publicUrl || avatarMetadata.avatar_url || currentUser?.avatar_url || currentUser?.avatarUrl || currentUser?.avatar;
  const avatarId = profile?.avatar_id || profile?.avatarId || currentUser?.avatar_id || currentUser?.avatarId;
  if (avatarId) {
    avatarUrl = mediaUrlService.resolveAvatarUrl(avatarId, 480) || avatarUrl;
  } else if (avatarUrl && typeof avatarUrl === "string") {
    avatarUrl = mediaUrlService.getOptimizedImageUrl(avatarUrl, { width: 480, height: 480, quality: "100", format: "webp", crop: "fill", gravity: "face" }) || avatarUrl;
  }
  const fallbackLetter = (profile?.fullName || profile?.full_name || currentUser?.fullName || currentUser?.name)?.charAt(0)?.toUpperCase() || "U";
  const isValidAvatar  =
    avatarUrl && typeof avatarUrl === "string" && !imageError &&
    (avatarUrl.startsWith("http") || avatarUrl.startsWith("blob:"));

  const tier          = profile?.subscription_tier ?? profile?.subscriptionTier ?? "standard";
  const themeId       = profile?.boost_selections?.themeId ?? null;
  const hasBoosted    = ["silver", "gold", "diamond"].includes(tier);
  const greetingColor = getGreetingColor(profile);

  const syncBadge = useCallback(() => {
    setBadgeCount(notificationService.getHeaderBadgeCountSync());
  }, []);

  const refreshUnread = useCallback(async () => {
    if (!userId || showMessagesRef.current || document.visibilityState === "hidden" || refreshingUnreadRef.current) return;
    refreshingUnreadRef.current = true;
    try {
      const { count, convSet } = await fetchDirectMessageUnreadSummary();
      myConvSetRef.current = convSet;
      setUnreadMessages(count);
    } catch (error) {
      console.error("Unable to refresh direct-message unread count:", error);
    } finally {
      refreshingUnreadRef.current = false;
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    notificationService.getHeaderBadgeCount(userId).then(setBadgeCount).catch(() => {});
    refreshUnread();
    const unsubNotif = notificationService.subscribe(syncBadge);
    const msgChannel = supabase
      .channel(`dh-msgs-${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (payload) => {
        const row = payload.new ?? {};
        if (row.sender_id === userId || showMessagesRef.current) return;
        if (myConvSetRef.current.has(row.conversation_id)) setUnreadMessages((prev) => prev + 1);
        else refreshUnread();
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") refreshUnread();
      });
    const notifChannel = supabase
      .channel(`dh-notifs-${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, (payload) => {
        const row = payload.new ?? {};
        const isForMe = row.recipient_user_id === userId || row.user_id === userId || row.recipient_id === userId;
        if (isForMe) setBadgeCount((p) => p + 1);
      })
      .subscribe();
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") refreshUnread();
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("online", refreshUnread);
    pollRef.current = setInterval(refreshUnread, 5 * 60_000);
    onlineStatusService.start(userId);
    return () => {
      unsubNotif();
      supabase.removeChannel(msgChannel);
      supabase.removeChannel(notifChannel);
      clearInterval(pollRef.current);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.removeEventListener("online", refreshUnread);
    };
  }, [userId, syncBadge, refreshUnread]);

  const handleMessagesClick = useCallback(() => {
    if (currentUser?.id || userId) {
      setUnreadMessages(0);
      conversationState.markAllRead?.();
      if (onOpenMessages) onOpenMessages();
      else setShowMessages(true);
    }
  }, [currentUser?.id, userId, onOpenMessages]);

  const handleNotificationClick = useCallback(() => {
    setBadgeCount(0);
    onNotificationClick?.();
  }, [onNotificationClick]);

  useEffect(() => {
    if (messagesOpen) setUnreadMessages(0);
    else              refreshUnread();
  }, [messagesOpen, refreshUnread]);

  // Typing animation
  useEffect(() => {
    const fullText = `${greetingText}, ${currentUser?.name || currentUser?.fullName || "User"}`;
    let cancelled  = false;
    const typeText = (text, cb) => {
      setIsTyping(true); let i = 0;
      const tick = () => {
        if (cancelled) return;
        setDisplayedText(text.slice(0, i)); i++;
        if (i <= text.length) typeIntervalRef.current = setTimeout(tick, 80);
        else { setIsTyping(false); cb?.(); }
      };
      tick();
    };
    const unTypeText = (text, cb) => {
      setIsTyping(true); let i = text.length;
      const tick = () => {
        if (cancelled) return;
        setDisplayedText(text.slice(0, i)); i--;
        if (i >= 0) typeIntervalRef.current = setTimeout(tick, 45);
        else { setIsTyping(false); cb?.(); }
      };
      tick();
    };
    const cycle = () => {
      typeText(fullText, () => {
        timerRef.current = setTimeout(() => {
          unTypeText(fullText, () => { timerRef.current = setTimeout(cycle, 60_000); });
        }, 240_000);
      });
    };
    const greetingInterval = setInterval(() => {
      const ng = getGreeting();
      if (ng !== greetingText) setGreetingText(ng);
    }, 60_000);
    const startDelay = setTimeout(cycle, 500);
    return () => {
      cancelled = true;
      clearTimeout(startDelay); clearTimeout(timerRef.current);
      clearTimeout(typeIntervalRef.current); clearInterval(greetingInterval);
    };
  }, [greetingText, currentUser?.name, currentUser?.fullName, getGreeting]);

  return (
    <>
      <style>{desktopHeaderStyles(isTyping, displayedText, greetingColor, hasBoosted)}</style>

      <header className="dh-header">
        <div className="dh-content">

          {/* LEFT */}
          <div className="dh-left">
            <AvatarDropdown
              profile={profile} userId={userId}
              avatarUrl={avatarUrl} fallbackLetter={fallbackLetter}
              isValidAvatar={isValidAvatar} imageLoaded={imageLoaded} imageError={imageError}
              onImageLoad={() => { setImageLoaded(true);  setImageError(false); }}
              onImageError={() => { setImageLoaded(false); setImageError(true); }}
              onOpenAccount={() => setActiveTab("account")}
              onOpenBoost={() => setActiveTab("upgrade")}
              onSignOut={onSignOut} isMobile={false}
              boostTier={hasBoosted ? tier    : null}
              boostThemeId={hasBoosted ? themeId : null}
              themeMode={themeMode}
              setThemeMode={setThemeMode}
            />
            {showGreeting && (
              <div className="dh-greeting-box">
                <Clock size={14} className="dh-greeting-icon" />
                <span className="dh-greeting-text">{displayedText}</span>
              </div>
            )}
          </div>

          {/* CENTRE — Home and Account navigation */}
          {isOnHome && (
            <nav className="dh-nav-strip" aria-label="Feed navigation">
              {headerTabs.map(({ id, Icon, label }) => {
                const isActive = selectedHomeTab === id;
                return (
                  <button
                    key={id}
                    className={`dh-nav-tab${isActive ? " dh-nav-tab--active" : ""}`}
                    onClick={() => setActiveHomeTab?.(id)}
                    aria-label={label}
                    aria-current={isActive ? "page" : undefined}
                  >
                    <span className="dh-tab-icon"><Icon active={isActive} /></span>
                    <span className="dh-tab-label">{label}</span>
                    {(unreadCounts[id] || 0) > 0 && <span className="dh-tab-badge">{unreadCounts[id] > 99 ? "99+" : unreadCounts[id]}</span>}
                  </button>
                );
              })}
            </nav>
          )}
          {isOnAccount && (
            <nav className="dh-nav-strip dh-nav-strip--account" aria-label="Account navigation" role="tablist">
              {ACCOUNT_TABS.map(({ id, Icon, label }) => {
                const isActive = (accountSection === "security" ? "settings" : accountSection) === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    className={`dh-nav-tab${isActive ? " dh-nav-tab--active" : ""}`}
                    onClick={() => setAccountSection?.(id)}
                    aria-label={label}
                    aria-selected={isActive}
                    title={label}
                  >
                    <span className="dh-tab-icon"><Icon size={16} aria-hidden="true" /></span>
                    <span className="dh-tab-label">{label}</span>
                  </button>
                );
              })}
            </nav>
          )}
          {isOnCreate && (
            <nav className="dh-nav-strip dh-nav-strip--create" aria-label="Create content" role="tablist">
              {CREATE_TABS.map(({ id, Icon, label }) => {
                const isActive = activeCreateTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    className={`dh-nav-tab${isActive ? " dh-nav-tab--active" : ""}`}
                    onClick={() => onCreateTabChange?.(id)}
                    aria-label={label}
                    aria-selected={isActive}
                    title={label}
                  >
                    <span className="dh-tab-icon"><Icon size={16} aria-hidden="true" /></span>
                    <span className="dh-tab-label">{label}</span>
                  </button>
                );
              })}
            </nav>
          )}

          {/* RIGHT */}
          <div className="dh-right">
            <button className="dh-action-btn messages" onClick={handleMessagesClick} aria-label="Messages" title="Messages">
              <MessageCircleMore size={18} color="#c6f879" />
              <span className="dh-action-label">Messages</span>
              {unreadMessages > 0 && (
                <span className="dh-badge dh-badge--msg">
                  {unreadMessages > 99 ? "99+" : unreadMessages}
                </span>
              )}
            </button>
            <button className="dh-action-btn notification" onClick={handleNotificationClick} aria-label="Notifications" title="Alerts">
              <Bell size={18} strokeWidth={2.5} />
              <span className="dh-action-label">Alerts</span>
              {badgeCount > 0 && (
                <span className="dh-badge dh-badge--notif">
                  {badgeCount > 99 ? "99+" : badgeCount}
                </span>
              )}
            </button>
            <button className="dh-action-btn support" onClick={onSupportClick} aria-label="Support" title="Support">
              <HelpCircle size={18} strokeWidth={2.5} />
              <span className="dh-action-label">Support</span>
            </button>
          </div>
        </div>
      </header>

      {!onOpenMessages && showMessages && (
        <Suspense fallback={null}>
          <DMMessagesView
            currentUser={{
              id:       userId || currentUser?.id,
              name:     currentUser?.name     || currentUser?.fullName || "User",
              fullName: currentUser?.fullName || currentUser?.name     || "User",
              username: currentUser?.username || profile?.username     || "user",
              avatar:   avatarUrl             || currentUser?.avatar,
              avatarId: profile?.avatar_id    || currentUser?.avatarId,
              verified: currentUser?.verified || profile?.verified     || false,
            }}
            onClose={() => setShowMessages(false)}
          />
        </Suspense>
      )}
    </>
  );
};

// ── Styles — nav strip slightly wider to fit 4 tabs ───────────────────────────
const desktopHeaderStyles = (isTyping, displayedText, greetingColor, hasBoosted) => `
  .dh-header {
    height: var(--desktop-header-height, 58px);
    position: sticky; top: 0; z-index: 100;
    background: var(--bg-strong);
    border-bottom: 1px solid var(--border);
  }
  .dh-content {
    display: flex; align-items: center; justify-content: space-between;
    padding: 0 20px; height: 100%;
    max-width: 1600px; margin: 0 auto;
    position: relative;
  }
  .dh-left  { display: flex; align-items: center; gap: 10px; flex: 1; }
  .dh-right { display: flex; align-items: center; gap: 6px; flex: 1; justify-content: flex-end; }

  .dh-greeting-box {
    display: flex; align-items: center; gap: 6px;
    padding: 4px 10px;
    background: ${hasBoosted ? `${greetingColor}10` : "var(--surface-muted)"};
    border: 1px solid ${hasBoosted ? `${greetingColor}18` : "var(--surface-border)"};
    border-radius: 9px;
    min-height: 28px; min-width: 36px;
    transition: background 0.12s, border-color 0.12s;
  }
  .dh-greeting-icon {
    color: ${greetingColor}; flex-shrink: 0;
    opacity: ${displayedText ? "1" : "0"};
    transition: opacity 0.12s, color 0.12s;
  }
  .dh-greeting-text {
    font-size: calc((12px) + 1px); font-weight: 650;
    color: ${greetingColor};
    white-space: nowrap; position: relative;
    transition: color 0.12s;
    ${hasBoosted ? `text-shadow: 0 0 10px ${greetingColor}50;` : ""}
  }
  .dh-greeting-text::after {
    content: "";
    position: absolute; right: -5px; top: 50%; transform: translateY(-50%);
    width: 2px; height: 13px;
    background: ${greetingColor}; border-radius: 1px;
    animation: ${isTyping ? "dhBlink 0.9s ease-in-out infinite" : "none"};
  }
  @keyframes dhBlink { 0%,45%{opacity:1} 50%,95%{opacity:0} 100%{opacity:1} }

  /* [4-TAB] Nav strip — wider to fit 4 tabs comfortably */
  .dh-nav-strip {
    position: absolute; left: 50%; transform: translateX(-50%);
    display: flex; align-items: center; gap: 2px;
    padding: 4px;
    background: linear-gradient(180deg,rgba(255,255,255,0.075),rgba(255,255,255,0.035));
    border: 1px solid rgba(255,255,255,0.2);
    border-radius: 13px; height: 42px;
    box-shadow: 0 5px 18px rgba(0,0,0,0.22), inset 0 1px rgba(255,255,255,0.055);
  }
  .dh-nav-strip--account { gap: 2px; }
  .dh-nav-tab {
    position: relative;
    display: flex; align-items: center; gap: 6px;
    padding: 0 12px; height: 32px;
    border-radius: 9px; border: 1px solid transparent;
    background: transparent; color: #c1c9d3;
    font-size: calc((11.5px) + 1px); font-weight: 750; letter-spacing: 0.01em;
    cursor: pointer;
    transition: color 0.06s cubic-bezier(0.34,1.56,0.64,1), background 0.06s cubic-bezier(0.34,1.56,0.64,1), border-color 0.06s cubic-bezier(0.34,1.56,0.64,1), transform 0.04s cubic-bezier(0.34,1.56,0.64,1), box-shadow 0.06s cubic-bezier(0.34,1.56,0.64,1);
    white-space: nowrap; font-family: inherit; user-select: none;
    willChange: "transform, opacity";
  }
  .dh-nav-tab:hover { color: var(--text-secondary); background: var(--surface-highlight); transform: translateY(-0.5px); }
  .dh-nav-tab:active { transform: scale(0.97); }
  .dh-nav-tab--active {
    color: #d9ff9d;
    background: linear-gradient(145deg,rgba(132,204,22,0.22),rgba(132,204,22,0.1));
    border-color: rgba(163,230,53,0.62);
    box-shadow: 0 0 14px rgba(132,204,22,0.16), inset 0 1px 0 rgba(217,249,157,0.16);
    transform: translateY(-0.5px);
  }
  /* News tab active — uses blue accent */
  .dh-nav-tab[aria-label="News"].dh-nav-tab--active {
    color: #bfdbfe;
    background: linear-gradient(145deg,rgba(59,130,246,0.22),rgba(59,130,246,0.1));
    border-color: rgba(96,165,250,0.62);
    box-shadow: 0 0 14px rgba(59,130,246,0.16), inset 0 1px 0 rgba(191,219,254,0.16);
  }
  .dh-nav-tab--active:hover { background: linear-gradient(145deg,rgba(132,204,22,0.27),rgba(132,204,22,0.13)); border-color: rgba(163,230,53,0.72); }
  .dh-nav-tab[aria-label="News"].dh-nav-tab--active:hover { background: linear-gradient(145deg,rgba(59,130,246,0.27),rgba(59,130,246,0.13)); border-color: rgba(96,165,250,0.72); }
  .dh-nav-tab:focus-visible,.dh-action-btn:focus-visible { outline:2px solid currentColor; outline-offset:3px; }
  .dh-tab-icon { display: flex; align-items: center; flex-shrink: 0; }
  .dh-tab-label { line-height: 1; }

  .dh-action-btn {
    position: relative;
    display: flex; align-items: center; gap: 6px;
    min-height: 38px; padding: 7px 13px;
    background: rgba(255,255,255,0.065);
    border: 1px solid rgba(255,255,255,0.2);
    border-radius: 10px;
    font-size: calc((12.5px) + 1px); font-weight: 700;
    cursor: pointer; transition: all 0.18s;
    white-space: nowrap; font-family: inherit;
  }
  .dh-action-btn.messages     { color: #d9ff9d; }
  .dh-action-btn.notification { color: #c7f77a; }
  .dh-action-btn.support      { color: #bfdbfe; }
  .dh-action-btn.messages:hover     { background: rgba(163,230,53,0.14);  border-color: rgba(163,230,53,0.55); transform: translateY(-1px); }
  .dh-action-btn.notification:hover { background: rgba(132,204,22,0.14);  border-color: rgba(132,204,22,0.55); transform: translateY(-1px); }
  .dh-action-btn.support:hover      { background: rgba(96,165,250,0.14);  border-color: rgba(96,165,250,0.55); transform: translateY(-1px); }
  .dh-action-btn:active { transform: scale(0.97); }

  .dh-badge {
    position: absolute; top: -8px; right: -8px;
    min-width: 19px; height: 19px; padding: 0 5px;
    border-radius: 10px; font-size: calc((10px) + 1px); font-weight: 900;
    display: flex; align-items: center; justify-content: center;
    border: 2.5px solid var(--bg-strong);
    line-height: 1; z-index: 2; letter-spacing: -0.2px;
    animation: dhBadgePop 0.35s cubic-bezier(.34,1.56,.64,1),
               dhBadgePulse 2.8s ease-in-out 0.35s infinite;
  }
  .dh-badge--msg   { background: #ff3b30; color: #ffffff; box-shadow: 0 0 0 1px rgba(0,0,0,0.35), 0 2px 8px rgba(255,59,48,0.6); }
  .dh-badge--notif { background: #ff3b30; color: #ffffff; box-shadow: 0 0 0 1px rgba(0,0,0,0.35), 0 2px 8px rgba(255,59,48,0.6); }

  @keyframes dhBadgePop   { from{transform:scale(0);opacity:0} to{transform:scale(1);opacity:1} }
  @keyframes dhBadgePulse { 0%,100%{transform:scale(1)} 50%{transform:scale(1.14)} }

  /* Responsive: collapse labels on narrow desktop */
  @media (max-width: 1100px) {
    .dh-tab-label { display: none; }
    .dh-nav-tab { padding: 0 10px; }
    .dh-greeting-box,
    .dh-action-label { display: none; }
    .dh-right { gap: 4px; }
    .dh-action-btn {
      justify-content: center;
      min-width: 38px;
      padding: 7px 10px;
    }
  }
`;

export default DesktopHeader;