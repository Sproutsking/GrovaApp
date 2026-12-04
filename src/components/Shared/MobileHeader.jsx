// ============================================================================
// src/components/Header/MobileHeader.jsx
// [4-TAB] Added "news" tab — Posts | Reels | Stories | News
// All other logic (real-time badges, typing animation) unchanged.
// ============================================================================

import React, { useState, useEffect, useRef, useCallback } from "react";
import { Bell, HeadsetIcon, Clock, TrendingUp, Gamepad2, Coins, Radio, BarChart2 } from "lucide-react";
import notificationService from "../../services/notifications/notificationService";
import conversationState from "../../services/messages/ConversationStateManager";
import onlineStatusService from "../../services/messages/onlineStatusService";
import { fetchDirectMessageUnreadSummary } from "../../services/messages/unreadMessageService";
import MobileTrendingModal from "./MobileTrendingModal";
import DMMessagesView from "../Messages/DMMessagesView";
import AvatarDropdown from "../Shared/AvatarDropdown";
import { supabase } from "../../services/config/supabase";
import mediaUrlService from "../../services/shared/mediaUrlService";
import { getBoostNameDesign } from "../../services/boost/boostThemes";
import useTrinitylens from "../../hooks/useTrinitylens";

// ── Boost colours ─────────────────────────────────────────────────────────────
const TIER_GREETING_COLORS = {
  silver: "#d4d4d4", gold: "#fbbf24", diamond: "#a78bfa",
};
const DIAMOND_THEME_COLORS = {
  "diamond-cosmos": "#a78bfa", "diamond-glacier": "#60a5fa",
  "diamond-emerald": "#34d399", "diamond-rose": "#f472b6",
  "diamond-void": "#e5e5e5", "diamond-inferno": "#ff6b35",
  "diamond-aurora": "#22d3ee",
};
const getGreetingColor = (profile) => {
  const tier    = profile?.subscription_tier ?? profile?.subscriptionTier ?? "standard";
  const themeId = profile?.boost_selections?.themeId ?? null;
  const design = getBoostNameDesign(tier, profile?.boost_selections?.fontId, profile?.boost_selections?.colorId);
  if (!TIER_GREETING_COLORS[tier]) return null;
  if (tier === "diamond" && themeId && DIAMOND_THEME_COLORS[themeId])
    return DIAMOND_THEME_COLORS[themeId];
  return design.color?.color || TIER_GREETING_COLORS[tier];
};

// ── Messenger icon ────────────────────────────────────────────────────────────
const MessengerIcon = ({ size = 17, color = "#a3e635" }) => (
  <svg width={size} height={size} viewBox="0 0 17 17" fill="none">
    <path d="M8.5 0.5C3.806 0.5 0 4.045 0 8.401c0 2.494 1.161 4.723 2.984 6.218v3.6l2.794-1.534C6.562 16.826 7.512 17 8.5 17c4.694 0 8.5-3.545 8.5-7.599S13.194 0.5 8.5 0.5Z" fill={color}/>
    <path d="M9 4.5L4.5 9.5h3.8L7.5 13L12 8h-3.8L9 4.5Z" fill="#000" opacity="0.55"/>
  </svg>
);

  // ── Culture tab icon (globe + hearts for Africa-first) ─────────────────────
  const CultureTabIcon = ({ active }) => (
    <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
      <circle cx="7.5" cy="7.5" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.3"/>
      <path d="M7.5 1.5 Q 10 4 10 7.5 Q 10 11 7.5 13.5" fill="none" stroke="currentColor" strokeWidth="1.1"/>
      <path d="M7.5 1.5 Q 5 4 5 7.5 Q 5 11 7.5 13.5" fill="none" stroke="currentColor" strokeWidth="1.1"/>
      <line x1="1.5" y1="7.5" x2="13.5" y2="7.5" stroke="currentColor" strokeWidth="1.1"/>
      <circle cx="4" cy="5" r="0.8" fill={active ? "currentColor" : "#ff6b9d"} opacity={active ? 1 : 0.7}/>
      <circle cx="11" cy="6" r="0.8" fill={active ? "currentColor" : "#ff6b9d"} opacity={active ? 1 : 0.7}/>
    </svg>
  );

// ── Custom tab icons ──────────────────────────────────────────────────────────
const PostsTabIcon = ({ active }) => (
  <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
    <rect x="0.75" y="0.75" width="5.5" height="5.5" rx="1.25"
      fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.4"/>
    <rect x="8.75" y="0.75" width="5.5" height="5.5" rx="1.25"
      fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.4"/>
    <rect x="0.75" y="8.75" width="5.5" height="5.5" rx="1.25"
      fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.4"/>
    <rect x="8.75" y="8.75" width="5.5" height="5.5" rx="1.25"
      fill="none" stroke="currentColor" strokeWidth="1.4" strokeDasharray="1.5 1.5"/>
  </svg>
);

const StoriesTabIcon = ({ active }) => (
  <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
    <path d="M7.5 1L9.18 5.3H13.8L10.06 7.97L11.41 12.5L7.5 9.6L3.59 12.5L4.94 7.97L1.2 5.3H5.82L7.5 1Z"
      fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/>
  </svg>
);

// ── [4-TAB] News tab icon ─────────────────────────────────────────────────────
const NewsTabIcon = ({ active }) => (
  <svg width="15" height="15" viewBox="0 0 15 15" fill="none">
    <rect x="0.9" y="2.2" width="13.2" height="10.6" rx="1.6"
      fill={active ? "currentColor" : "none"}
      stroke="currentColor" strokeWidth="1.3"/>
    <rect x="2.5" y="4.4" width="10" height="1.8" rx="0.5"
      fill={active ? "rgba(0,0,0,0.55)" : "currentColor"}/>
    <line x1="2.5" y1="8"    x2="8.5"  y2="8"    stroke={active ? "rgba(0,0,0,0.4)" : "currentColor"} strokeWidth="1" strokeLinecap="round"/>
    <line x1="2.5" y1="10.2" x2="8.5"  y2="10.2" stroke={active ? "rgba(0,0,0,0.4)" : "currentColor"} strokeWidth="1" strokeLinecap="round"/>
    <rect x="9.8" y="7.5" width="2.8" height="3.2" rx="0.6"
      fill={active ? "rgba(0,0,0,0.35)" : "none"}
      stroke={active ? "none" : "currentColor"}
      strokeWidth="1"/>
  </svg>
);

// ── [4-TAB] Home tabs array ───────────────────────────────────────────────────
const HOME_TABS = [
  { id: "feed",      Icon: PostsTabIcon,     label: "Feed"      },
  { id: "stories",   Icon: StoriesTabIcon,   label: "Stories"   },
  { id: "news",      Icon: NewsTabIcon,      label: "News"      },
  { id: "culture",   Icon: CultureTabIcon,   label: "Culture"   },

];

const TRINITY_TABS = {
  gaming: [
    { id: "feed", Icon: PostsTabIcon, label: "Feed" },
    { id: "clips", Icon: Gamepad2, label: "Clips" },
    { id: "news", Icon: NewsTabIcon, label: "News" },
    { id: "live", Icon: Radio, label: "Live" },
  ],
  web3: [
    { id: "feed", Icon: PostsTabIcon, label: "Feed" },
    { id: "news", Icon: NewsTabIcon, label: "News" },
    { id: "alpha", Icon: TrendingUp, label: "Alpha" },
    { id: "tokens", Icon: Coins, label: "Tokens" },
    { id: "signals", Icon: BarChart2, label: "Signals" },
  ],
  streaming: [
    { id: "feed", Icon: PostsTabIcon, label: "Feed" },
    { id: "live", Icon: Radio, label: "Live" },
    { id: "events", Icon: StoriesTabIcon, label: "Events" },
    { id: "network", Icon: CultureTabIcon, label: "Network" },
  ],
};

// ── Component ─────────────────────────────────────────────────────────────────
const MobileHeader = ({
  getGreeting,
  onNotificationClick,
  onSupportClick,
  setActiveTab,
  profile,
  userId,
  currentUser,
  onSignOut,
  activeTab,
  activeHomeTab,
  setActiveHomeTab,
  unreadCounts = {},
  themeMode = "dark",
  setThemeMode,
}) => {
  const { activeTrinityLens } = useTrinitylens();
  // ── Instant trinity mode transition ────────────────────────────────────────
  const trinityTransition = 'all 0.15s cubic-bezier(0.25, 0.46, 0.45, 0.94)';
  const mobileTabs = activeTrinityLens === "everyday" ? HOME_TABS : TRINITY_TABS[activeTrinityLens];
  const selectedHomeTab = mobileTabs.some(tab => tab.id === activeHomeTab) ? activeHomeTab : mobileTabs[0].id;
  const showGreeting = activeTab === "home" && selectedHomeTab === "feed";
  const [displayedText,     setDisplayedText]     = useState("");
  const [isTyping,          setIsTyping]           = useState(false);
  const [greetingText,      setGreetingText]       = useState(getGreeting?.() || "Good Morning");
  const [imageLoaded,       setImageLoaded]        = useState(false);
  const [imageError,        setImageError]         = useState(false);
  const [badgeCount,        setBadgeCount]         = useState(() => notificationService.getHeaderBadgeCountSync());
  const [unreadMessages,    setUnreadMessages]     = useState(0);
  const [showTrendingModal, setShowTrendingModal]  = useState(false);
  const [showMessages,      setShowMessages]       = useState(false);

  const timerRef        = useRef(null);
  const typeIntervalRef = useRef(null);
  const showMessagesRef = useRef(showMessages);
  const myConvSetRef    = useRef(new Set());
  const refreshingUnreadRef = useRef(false);
  const pollRef         = useRef(null);

  useEffect(() => { showMessagesRef.current = showMessages; }, [showMessages]);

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

  const tier       = profile?.subscription_tier ?? profile?.subscriptionTier ?? "standard";
  const themeId    = profile?.boost_selections?.themeId ?? null;
  const hasBoosted = ["silver", "gold", "diamond"].includes(tier);
  const tierColor  = getGreetingColor(profile);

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
      .channel(`mh-inbound-messages-${userId}`)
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
      .channel(`mh-inbound-notifs-${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `recipient_user_id=eq.${userId}` }, () => {
        setBadgeCount((prev) => prev + 1);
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
      setShowMessages(true);
    }
  }, [currentUser?.id, userId]);

  const handleNotificationClick = useCallback(() => {
    setBadgeCount(0);
    onNotificationClick?.();
  }, [onNotificationClick]);

  useEffect(() => {
    if (showMessages) setUnreadMessages(0);
    else              refreshUnread();
  }, [showMessages, refreshUnread]);

  useEffect(() => {
    let cancelled = false;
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
      typeText(greetingText, () => {
        timerRef.current = setTimeout(() => {
          unTypeText(greetingText, () => { timerRef.current = setTimeout(cycle, 60_000); });
        }, 240_000);
      });
    };
    const greetingInterval = setInterval(() => {
      const ng = getGreeting?.();
      if (ng && ng !== greetingText) setGreetingText(ng);
    }, 60_000);
    const startDelay = setTimeout(cycle, 500);
    return () => {
      cancelled = true;
      clearTimeout(startDelay); clearTimeout(timerRef.current);
      clearTimeout(typeIntervalRef.current); clearInterval(greetingInterval);
    };
  }, [greetingText, getGreeting]);

  const isOnHome = activeTab === "home";

  return (
    <>
      <style>{mobileHeaderStyles(isTyping, displayedText, tierColor, hasBoosted, isOnHome)}</style>

      <header className="mh-header">
        <div className="mh-content">
          <div className="mh-left">
            <AvatarDropdown
              profile={profile} userId={userId}
              avatarUrl={avatarUrl} fallbackLetter={fallbackLetter}
              isValidAvatar={isValidAvatar} imageLoaded={imageLoaded} imageError={imageError}
              onImageLoad={() => { setImageLoaded(true);  setImageError(false); }}
              onImageError={() => { setImageLoaded(false); setImageError(true); }}
              onOpenAccount={() => setActiveTab("account")}
              onOpenBoost={() => setActiveTab("upgrade")}
              onSignOut={onSignOut} isMobile={true}
              boostTier={hasBoosted ? tier    : null}
              boostThemeId={hasBoosted ? themeId : null}
              themeMode={themeMode}
              setThemeMode={setThemeMode}
            />
            {showGreeting && (
              <div className="mh-greeting-box">
                <Clock size={14} className="mh-greeting-icon" />
                <span className="mh-greeting-text">{displayedText}</span>
              </div>
            )}
          </div>

          <div className="mh-actions">
            <button className="mh-btn support" onClick={onSupportClick} aria-label="Support">
              <HeadsetIcon size={22} strokeWidth={2.7} />
            </button>
            <button className="mh-btn trending" onClick={() => setShowTrendingModal(true)} aria-label="Trending">
              <TrendingUp size={22} strokeWidth={2.7} />
            </button>
            <button className="mh-btn notification" onClick={handleNotificationClick} aria-label="Notifications">
              <Bell size={22} strokeWidth={2.7} />
              {badgeCount > 0 && (
                <span className="mh-badge mh-badge--notif">
                  {badgeCount > 99 ? "99+" : badgeCount}
                </span>
              )}
            </button>
            <button className="mh-btn messages" onClick={handleMessagesClick} aria-label="Messages">
              <MessengerIcon size={22} color="#a3e635" />
              {unreadMessages > 0 && (
                <span className="mh-badge mh-badge--msg">
                  {unreadMessages > 99 ? "99+" : unreadMessages}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* [4-TAB] Tab bar — only on home, now 4 tabs */}
        {isOnHome && (
          <nav className="mh-tab-bar" aria-label="Feed tabs">
            {mobileTabs.map(({ id, Icon, label }) => {
              const active = selectedHomeTab === id;
              return (
                <button
                  key={id}
                  className={`mh-tab${active ? " mh-tab--active" : ""}${id === "news" ? " mh-tab--news" : ""}`}
                  onClick={() => setActiveHomeTab?.(id)}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon active={active} />
                  <span>{label}</span>
                  {(unreadCounts[id] || 0) > 0 && <span className="mh-tab-badge">{unreadCounts[id] > 99 ? "99+" : unreadCounts[id]}</span>}
                </button>
              );
            })}
          </nav>
        )}
      </header>

      <MobileTrendingModal
        isOpen={showTrendingModal}
        onClose={() => setShowTrendingModal(false)}
        currentUser={currentUser}
      />

      {showMessages && (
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
      )}
    </>
  );
};

const mobileHeaderStyles = (isTyping, displayedText, tierColor, hasBoosted, isOnHome) => {
  const textStyle = hasBoosted && tierColor
    ? `color: ${tierColor}; text-shadow: 0 0 10px ${tierColor}55;`
    : `color: var(--text);`;
  const cursorColor = hasBoosted && tierColor ? tierColor : "#84cc16";
  const iconColor   = hasBoosted && tierColor ? tierColor : "#84cc16";
  const boxBorder   = hasBoosted && tierColor ? `${tierColor}22` : "rgba(255,255,255,0.07)";
  const boxBg       = hasBoosted && tierColor ? `${tierColor}07` : "rgba(255,255,255,0.02)";

  return `
    .mh-header { position: sticky; top: 0; z-index: 100; background: #000; border: 0; margin: 0; padding-top: var(--app-safe-top, env(safe-area-inset-top, 0px)); }
    .mh-content { display: flex; align-items: center; justify-content: space-between; padding: 4px 12px; gap: 8px; margin: 0; min-height: var(--mobile-header-row-height, 44px); }
    .mh-left { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; }
    .mh-greeting-box { display: flex; align-items: center; gap: 6px; min-width: 0; min-height: 26px; padding: 3px 9px; background: ${boxBg}; border: 1px solid color-mix(in srgb, ${boxBorder} 60%, var(--surface-border)); border-radius: 9px; overflow: hidden; transition: background 0.12s, border-color 0.12s; }
    .mh-greeting-icon { color: ${iconColor}; flex-shrink: 0; opacity: ${displayedText ? "1" : "0"}; transition: opacity 0.12s, color 0.12s; }
    .mh-greeting-text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; font-size: 12px; font-weight: 650; ${textStyle} white-space: nowrap; overflow: hidden; text-overflow: ellipsis; position: relative; letter-spacing: 0.15px; }
    .mh-greeting-text::after { content: ""; position: absolute; right: -5px; top: 50%; transform: translateY(-50%); width: 1.5px; height: 85%; background: ${cursorColor}; border-radius: 1px; animation: ${isTyping ? "mhBlink 0.9s ease-in-out infinite" : "none"}; }
    @keyframes mhBlink { 0%,45%{opacity:1} 50%,95%{opacity:0} 100%{opacity:1} }

    .mh-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
    .mh-btn { position: relative; width: 40px; height: 40px; padding: 0; border: 0; border-radius: 10px; display: flex; align-items: center; justify-content: center; background: transparent; box-shadow: none; cursor: pointer; transition: color 0.16s ease, transform 0.16s cubic-bezier(0.34,1.56,0.64,1); color: #e5e7eb; }
    .mh-btn.trending     { color: #b7ee63; }
    .mh-btn.messages     { color: #c6f879; }
    .mh-btn.notification { color: #b7ee63; }
    .mh-btn.support      { color: #8bc4ff; }
    .mh-btn:hover        { filter: brightness(1.22); }
    .mh-btn:active       { transform: scale(0.92); }
    .mh-btn:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }

    .mh-badge { position: absolute; top: -7px; right: -7px; min-width: 17px; height: 17px; padding: 0 4px; border-radius: 9px; font-size: calc((9.5px) + 1px); font-weight: 900; display: flex; align-items: center; justify-content: center; border: 2.5px solid var(--bg-strong); line-height: 1; z-index: 2; letter-spacing: -0.2px; animation: mhBadgePop 0.35s cubic-bezier(.34,1.56,.64,1), mhBadgePulse 2.5s ease-in-out 0.35s infinite; }
    .mh-badge--msg   { background: #ff3b30; color: #ffffff; box-shadow: 0 0 0 1px rgba(0,0,0,0.35), 0 2px 8px rgba(255,59,48,0.6); }
    .mh-badge--notif { background: #ff3b30; color: #ffffff; box-shadow: 0 0 0 1px rgba(0,0,0,0.35), 0 2px 8px rgba(255,59,48,0.6); }
    @keyframes mhBadgePop   { from{transform:scale(0);opacity:0} to{transform:scale(1);opacity:1} }
    @keyframes mhBadgePulse { 0%,100%{transform:scale(1)} 50%{transform:scale(1.15)} }

    /* [4-TAB] Tab bar */
    .mh-tab-bar { display: flex; border-top: 1px solid rgba(255,255,255,0.12); background: linear-gradient(180deg,#080a08,#000); }
    .mh-tab { flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px; height: calc(var(--mobile-home-tabs-height, 39px) - 1px); background: transparent; border: none; color: #b6bec9; font-size: calc((11px) + 1px); font-weight: 750; cursor: pointer; transition: color 0.16s ease, background 0.16s ease, border-bottom-color 0.16s ease; border-bottom: 2px solid transparent; margin-bottom: -1px; font-family: inherit; willChange: "color, transform"; }
    .mh-tab:hover { color: #fff; background: rgba(255,255,255,0.035); }
    .mh-tab--active { color: #c7f77a; border-bottom-color: #a3e635; background: linear-gradient(180deg,rgba(132,204,22,0.12),rgba(132,204,22,0.035)); }
    /* News tab uses blue accent */
    .mh-tab--news.mh-tab--active { color: #93c5fd; border-bottom-color: #60a5fa; background: linear-gradient(180deg,rgba(59,130,246,0.14),rgba(59,130,246,0.04)); }

    @media (min-width: 769px) { .mh-header { display: none; } }
    @media (max-width: 360px) { .mh-greeting-text { font-size: calc((9px) + 1px); } .mh-content { padding: 6px 10px; } .mh-actions { gap: 4px; } .mh-btn { width: 36px; height: 36px; } .mh-tab { font-size: calc((10px) + 1px); } }
  `;
};

export default MobileHeader;