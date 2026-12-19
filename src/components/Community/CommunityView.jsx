// components/Community/CommunityView.jsx
// REVISION: wires a background channel-prefetch into the sidebar (fires on
// pointer-hover, fetches silently, never changes anything visually) so that
// by the time a click lands, ChatTab/ChannelsView already have the data
// cached and paint instantly. Everything else is unchanged from the
// original "no loading gate" architecture.
import React, { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "../../services/config/supabase";
import CommunitySidebar from "./tabs/CommunitySidebar";
import DiscoverTab from "./tabs/DiscoverTab";
import ChannelsView from "./tabs/ChannelsView";
import ChatTab from "./tabs/ChatTab";
import CreateCommunityModal from "./modals/CreateCommunityModal";
import InviteModal from "./modals/InviteModal";
import InviteHandler from "./components/InviteHandler";
import ConfirmModal from "../Modals/ConfirmModal";
import UnifiedLoader from "../Shared/UnifiedLoader";
import communityService from "../../services/community/communityService";
import channelService from "../../services/community/channelService";
import communityCache from "../../services/community/communityCache";
import communityUnreadService from "../../services/community/communityUnreadService";
import roleService from "../../services/community/roleService";
import useRegisterBack from "../../hooks/useRegisterBack";
import { pushHistoryState } from "../../utils/navigationHistory";
import "../../styles/CommunityView.css";

const COMMUNITY_HISTORY_KEY = "__communityNavigation";

const CommunityView = ({ userId, currentUser, onNavigate, activeTab, onStartCall }) => {
  const [view, setView] = useState("discover");
  const [selectedCommunity, setSelectedCommunity] = useState(null);
  const [selectedChannel, setSelectedChannel] = useState(null);
  const [myCommunities, setMyCommunities] = useState(() => communityService.getCachedUserCommunities(userId));
  const [allCommunities, setAllCommunities] = useState(() => communityService.getCachedCommunities(userId));
  const [isCommunitiesLoading, setIsCommunitiesLoading] = useState(() => (
    !communityService.getCachedUserCommunities(userId).length &&
    !communityService.getCachedCommunities(userId).length
  ));
  const [communitiesLoadError, setCommunitiesLoadError] = useState(null);
  const [showCreateCommunity, setShowCreateCommunity] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteCommunity, setInviteCommunity] = useState(null);
  const [pendingInvite, setPendingInvite] = useState(null);
  const [postCreateGuide, setPostCreateGuide] = useState(null);
  const [fullUserProfile, setFullUserProfile] = useState(null);
  const [isMobile, setIsMobile] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [touchStart, setTouchStart] = useState(0);
  const [touchCurrent, setTouchCurrent] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);
  const [trialReminder, setTrialReminder] = useState(null);
  const lastLocationKey = `xeevia:last-community-location:${userId}`;
  const readLocations = () => {
    try {
      const stored = JSON.parse(localStorage.getItem(lastLocationKey) || "{}");
      return stored.locations || (stored.communityId ? { [stored.communityId]: stored } : {});
    } catch {
      return {};
    }
  };
  const saveLocation = (communityId, location) => {
    const locations = readLocations();
    locations[communityId] = { communityId, ...locations[communityId], ...location };
    localStorage.setItem(lastLocationKey, JSON.stringify({ locations, lastVisitedCommunityId: communityId }));
  };

  const currentCommunityRef = useRef(null);
  const switchTimeoutRef    = useRef(null);
  const sidebarRef          = useRef(null);
  const communityViewRef    = useRef(null);

  useRegisterBack(() => {
    if (!isMobile || activeTab !== "community") return false;
    if (showInviteModal) {
      setShowInviteModal(false);
      setInviteCommunity(null);
      return true;
    }
    if (showCreateCommunity) {
      setShowCreateCommunity(false);
      return true;
    }
    if (confirmAction) {
      setConfirmAction(null);
      return true;
    }
    if (sidebarOpen) {
      setSidebarOpen(false);
      return true;
    }
    return false;
  }, [isMobile, activeTab, showInviteModal, showCreateCommunity, confirmAction, sidebarOpen]);

  const pushCommunityHistory = (community, channel, nextView) => {
    const currentState = window.history.state && typeof window.history.state === "object"
      ? window.history.state
      : {};
    const previousEntry = currentState[COMMUNITY_HISTORY_KEY];
    const entry = {
      view: nextView,
      community,
      channel: channel || null,
      depth: (Number(previousEntry?.depth) || 0) + 1,
    };
    pushHistoryState(
      { ...currentState, [COMMUNITY_HISTORY_KEY]: entry },
      window.location.href,
    );
  };

  const resetCommunityView = useCallback(() => {
    setSelectedCommunity(null);
    setSelectedChannel(null);
    setView("discover");
    currentCommunityRef.current = null;
  }, []);

  const restoreCommunityHistory = useCallback((event) => {
    const state = event?.state || window.history.state || {};
    const route = state.route || state;
    if (route.tab && route.tab !== "community") return;

    const entry = state[COMMUNITY_HISTORY_KEY];
    if (!entry?.community?.id || !["channels", "chat"].includes(entry.view)) {
      resetCommunityView();
      return;
    }

    setSelectedCommunity(entry.community);
    setSelectedChannel(entry.channel || null);
    setView(entry.view);
    currentCommunityRef.current = entry.community.id;
  }, [resetCommunityView]);

  useEffect(() => {
    restoreCommunityHistory();
    window.addEventListener("popstate", restoreCommunityHistory);
    return () => window.removeEventListener("popstate", restoreCommunityHistory);
  }, [restoreCommunityHistory]);

  const navigateCommunityBack = () => {
    if (window.history.state?.[COMMUNITY_HISTORY_KEY]) {
      window.history.back();
      return;
    }
    if (selectedCommunity && view === "chat") {
      setSelectedChannel(null);
      setView("channels");
      return;
    }
    resetCommunityView();
  };

  const navigateCommunityHome = () => {
    const depth = Number(window.history.state?.[COMMUNITY_HISTORY_KEY]?.depth) || 0;
    if (depth > 0) {
      window.history.go(-depth);
      return;
    }
    resetCommunityView();
  };

  useEffect(() => {
    let cancelled = false;
    setTrialReminder(null);
    if (!selectedCommunity?.id || selectedCommunity.owner_id !== userId) return undefined;

    supabase.rpc("get_community_premium_access", { p_community_id: selectedCommunity.id })
      .then(({ data, error }) => {
        if (error) throw error;
        if (cancelled || !data?.is_trial || !data.trial_expires_at) return;
        const remainingDays = Math.ceil((new Date(data.trial_expires_at).getTime() - Date.now()) / 86_400_000);
        const reminderDays = Number(data.trial_reminder_days) || 7;
        if (remainingDays > 0 && remainingDays <= reminderDays) {
          setTrialReminder({ communityId: selectedCommunity.id, remainingDays });
        }
      })
      .catch((error) => {
        console.error("Could not check the community Premium trial reminder:", error);
      });

    return () => { cancelled = true; };
  }, [selectedCommunity?.id, selectedCommunity?.owner_id, userId]);

  // ── Mobile detection ──────────────────────────────────────────────────────
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth <= 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  // Keep this surface below the actual root header, including devices where
  // the header height changes because of safe-area or responsive content.
  useEffect(() => {
    if (!isMobile) return undefined;

    const updateHeaderOffset = () => {
      const header = document.querySelector(".mh-header");
      const viewElement = communityViewRef.current;
      if (!header || !viewElement) return;
      const headerBottom = Math.max(0, Math.ceil(header.getBoundingClientRect().bottom));
      viewElement.style.setProperty("--community-mobile-top", `${headerBottom}px`);
    };

    updateHeaderOffset();
    const header = document.querySelector(".mh-header");
    const observer = typeof ResizeObserver !== "undefined" && header
      ? new ResizeObserver(updateHeaderOffset)
      : null;
    observer?.observe(header);
    window.addEventListener("resize", updateHeaderOffset);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateHeaderOffset);
    };
  }, [isMobile]);

  // ── Give the community its own full mobile surface ───────────────────────
  // Only hide the global shell while an actual community surface is open.
  // This prevents the root header/bottom nav from disappearing by default on
  // mobile when the user is elsewhere in the app.
  useEffect(() => {
    if (!isMobile) return undefined;
    document.body.classList.add("community-layout-active");
    return () => document.body.classList.remove("community-layout-active");
  }, [isMobile]);

  useEffect(() => {
    if (!isMobile) {
      document.body.classList.remove("community-fullscreen");
      return undefined;
    }

    const shouldHide = activeTab === "community" && !!selectedCommunity && (view === "chat" || view === "channels");
    document.body.classList.toggle("community-fullscreen", shouldHide);

    return () => {
      document.body.classList.remove("community-fullscreen");
    };
  }, [isMobile, activeTab, selectedCommunity, view]);

  // ── User profile ──────────────────────────────────────────────────────────
  useEffect(() => { loadFullUserProfile(); }, [userId]);

  const loadFullUserProfile = async () => {
    try {
      const { data } = await supabase.from("profiles").select("*").eq("id", userId).single();
      setFullUserProfile({
        id: data.id,
        username: data.username,
        full_name: data.full_name,
        avatar_id: data.avatar_id,
        avatar_metadata: data.avatar_metadata,
        verified: data.verified || false,
        subscription_tier: data.subscription_tier || null,
        boost_selections: data.boost_selections || {},
      });
    } catch {
      setFullUserProfile({
        id: userId,
        username: currentUser?.username || "user",
        full_name: currentUser?.fullName || currentUser?.full_name || "User",
        avatar_id: null, avatar_metadata: null, verified: false,
        subscription_tier: null, boost_selections: {},
      });
    }
  };

  // ── Load communities (no loading gate) ───────────────────────────────────
  useEffect(() => {
    loadCommunities();
    checkPendingInvite();
    return () => { if (switchTimeoutRef.current) clearTimeout(switchTimeoutRef.current); };
  }, [userId]);

  // Presence belongs to the selected community surface, including mobile
  // channels. ChatTab previously owned this, which left active members at zero
  // while browsing channels or immediately after creating a community.
  useEffect(() => {
    const communityId = selectedCommunity?.id;
    if (!communityId || !userId) return undefined;

    let disposed = false;
    const refreshCounts = async () => {
      try {
        const fresh = await communityService.fetchCommunityDetails(communityId);
        if (disposed || !fresh) return;
        setSelectedCommunity((current) => current?.id === communityId ? fresh : current);
        setMyCommunities((current) => current.map((item) => item.id === communityId ? { ...item, ...fresh } : item));
        setAllCommunities((current) => current.map((item) => item.id === communityId ? { ...item, ...fresh } : item));
      } catch {}
    };

    communityService.markOnline(communityId, userId, currentUser?.username || "");
    const initialRefresh = setTimeout(refreshCounts, 250);
    const refreshInterval = setInterval(refreshCounts, 60000);

    return () => {
      disposed = true;
      clearTimeout(initialRefresh);
      clearInterval(refreshInterval);
      communityService.markOffline(communityId, userId).catch(() => {});
    };
  }, [selectedCommunity?.id, userId, currentUser?.username]);

  const checkPendingInvite = () => {
    const code = new URLSearchParams(window.location.search).get("invite");
    if (code) {
      setPendingInvite(code);
      window.history.replaceState({}, "", window.location.pathname);
    }
  };

  const loadCommunities = async () => {
    if (!myCommunities.length && !allCommunities.length) setIsCommunitiesLoading(true);
    setCommunitiesLoadError(null);
    try {
      const [userComms, allComms] = await Promise.all([
        communityService.fetchUserCommunities(userId),
        communityService.fetchCommunities(userId),
      ]);
      setMyCommunities(userComms);
      setAllCommunities(allComms);
      communityUnreadService.sync(userId, userComms).catch((error) => console.warn("Community unread sync:", error));
      const locations = readLocations();
      const savedCommunityId = Object.values(locations).sort((a, b) => (b?.lastVisited || 0) - (a?.lastVisited || 0))[0]?.communityId;
      const restoredCommunity = userComms.find((item) => item.id === savedCommunityId);
      if (restoredCommunity && !new URLSearchParams(window.location.search).get("invite")) {
        const restored = await communityService.fetchCommunityDetails(restoredCommunity.id);
        if (restored) handleSelectCommunity(restored);
      }
    } catch (error) {
      console.error("Error loading communities:", error);
      setCommunitiesLoadError(error?.message || "Communities could not be loaded.");
    } finally {
      setIsCommunitiesLoading(false);
    }
  };

  // ── Background channel prefetch ───────────────────────────────────────────
  // Fired on sidebar hover (see CommunitySidebar). Purely a background
  // network call into the shared cache — nothing renders differently while
  // it runs, so it never conflicts with "no hover reveals" from the UI side.
  const handlePrefetchCommunity = (communityId) => {
    if (!communityId) return;
    communityCache.prefetchChannels(communityId, (id) => channelService.fetchChannels(id)).catch(() => {});
  };

  // ── Community actions ─────────────────────────────────────────────────────
  const handleSelectCommunity = async (community, { pushHistory = true } = {}) => {
    if (switchTimeoutRef.current) clearTimeout(switchTimeoutRef.current);
    const mobileViewport = window.innerWidth <= 768;
    if (currentCommunityRef.current !== community.id) {
      setSelectedChannel(null);
      currentCommunityRef.current = community.id;
    }
    // Kick a prefetch off immediately too — covers touch devices / clicks
    // that land without a preceding hover.
    handlePrefetchCommunity(community.id);
    if (pushHistory) pushCommunityHistory(community, null, mobileViewport ? "channels" : "chat");
    setSelectedCommunity(community);
    saveLocation(community.id, { view: mobileViewport ? "channels" : "chat", lastVisited: Date.now() });
    // On mobile, show channels view; on desktop, go straight to chat
    setView(mobileViewport ? "channels" : "chat");
    if (mobileViewport) setSidebarOpen(false);

    switchTimeoutRef.current = setTimeout(async () => {
      try {
        const fresh = await communityService.fetchCommunityDetails(community.id);
        if (currentCommunityRef.current === fresh?.id) setSelectedCommunity(fresh);
      } catch {}
    }, 80);
  };

  const handleSelectChannel = async (channel) => {
    if (selectedCommunity) pushCommunityHistory(selectedCommunity, channel, "chat");
    setSelectedChannel(channel);
    setView("chat"); // Move to chat when a channel is selected
    if (selectedCommunity?.id && channel?.id) saveLocation(selectedCommunity.id, { channelId: channel.id, view: "chat", lastVisited: Date.now() });
  };

  const rememberChatChannel = (channel) => {
    setSelectedChannel(channel);
    if (!selectedCommunity?.id || !channel?.id) return;

    saveLocation(selectedCommunity.id, { channelId: channel.id, view: "chat", lastVisited: Date.now() });
    const currentState = window.history.state && typeof window.history.state === "object"
      ? window.history.state
      : {};
    const previousEntry = currentState[COMMUNITY_HISTORY_KEY] || {};
    window.history.replaceState({
      ...currentState,
      [COMMUNITY_HISTORY_KEY]: {
        ...previousEntry,
        view: "chat",
        community: selectedCommunity,
        channel,
        depth: Number(previousEntry.depth) || 1,
      },
    }, "", window.location.href);
  };

  const handleCreateCommunity = async (communityData) => {
    const newCommunity = await communityService.createCommunity(communityData, userId);
    await loadCommunities();
    setPostCreateGuide({
      id: newCommunity?.id,
      name: newCommunity?.name || communityData.name,
      description: newCommunity?.description || communityData.description || "",
      icon: newCommunity?.icon || communityData.icon || "🌟",
      banner_gradient: newCommunity?.banner_gradient || communityData.bannerGradient || "linear-gradient(135deg,#667eea,#764ba2)",
    });
    handleSelectCommunity(newCommunity);
    setShowCreateCommunity(false);
  };

  useEffect(() => {
    const handleCommunityDeepLink = async (event) => {
      const communityId = event?.detail?.communityId;
      if (!communityId) return;
      const match = myCommunities.find((item) => item.id === communityId) || allCommunities.find((item) => item.id === communityId);
      let destinationCommunity = match;
      if (match) {
        await handleSelectCommunity(match);
      } else {
        destinationCommunity = await communityService.fetchCommunityDetails(communityId).catch(() => null);
        if (destinationCommunity) await handleSelectCommunity(destinationCommunity);
      }

      const channelId = event?.detail?.channelId;
      if (!destinationCommunity || !channelId) return;
      try {
        const allChannels = await channelService.fetchChannels(communityId, { forceRefresh: true });
        const visibleChannels = await roleService.getVisibleChannels(communityId, userId, allChannels);
        const destinationChannel = visibleChannels.find((channel) => String(channel.id) === String(channelId));
        if (destinationChannel) {
          setSelectedChannel(destinationChannel);
          setView("chat");
          saveLocation(communityId, {
            channelId: destinationChannel.id,
            view: "chat",
            lastVisited: Date.now(),
          });
        }
      } catch (error) {
        console.error("[CommunityNavigation] Could not open notification channel:", error);
      }
    };

    const handleInviteDeepLink = (event) => {
      const inviteCode = event?.detail?.inviteCode;
      if (inviteCode) setPendingInvite(inviteCode);
    };

    window.addEventListener("community:navigate", handleCommunityDeepLink);
    window.addEventListener("community:invite", handleInviteDeepLink);

    return () => {
      window.removeEventListener("community:navigate", handleCommunityDeepLink);
      window.removeEventListener("community:invite", handleInviteDeepLink);
    };
  }, [myCommunities, allCommunities, handleSelectCommunity, userId]);

  const handleJoinCommunity = async (communityId) => {
    const community = allCommunities.find((item) => item.id === communityId);
    if (!community) return;
    if (myCommunities.some((item) => item.id === communityId)) {
      const joined = await communityService.fetchCommunityDetails(communityId).catch(() => null);
      if (joined) handleSelectCommunity(joined);
      return;
    }

    // Update navigation and sidebar state immediately; persistence continues in the background.
    const optimisticCommunity = { ...community, member_count: (community.member_count || 0) + 1 };
    pushCommunityHistory(optimisticCommunity, null, isMobile ? "channels" : "chat");
    setMyCommunities((current) => [...current, optimisticCommunity]);
    setSelectedCommunity(optimisticCommunity);
    currentCommunityRef.current = communityId;
    setSelectedChannel(null);
    setView(isMobile ? "channels" : "chat");
    if (isMobile) setSidebarOpen(false);

    try {
      await communityService.joinCommunity(communityId, userId);
      await loadCommunities();
      const joined = await communityService.fetchCommunityDetails(communityId);
      if (joined) handleSelectCommunity(joined, { pushHistory: false });
    } catch (error) {
      const alreadyJoined = /already\s+(a\s+)?member/i.test(error?.message || "");
      if (alreadyJoined) {
        const joined = await communityService.fetchCommunityDetails(communityId).catch(() => null);
        if (joined) handleSelectCommunity(joined, { pushHistory: false });
        return;
      }

      setMyCommunities((current) => current.filter((item) => item.id !== communityId));
      if (currentCommunityRef.current === communityId) {
        const currentState = window.history.state || {};
        const { [COMMUNITY_HISTORY_KEY]: _removed, ...state } = currentState;
        window.history.replaceState(state, "", window.location.href);
        resetCommunityView();
      }
      console.error("Error joining community:", error);
      alert(error.message || "Failed to join community");
    }
  };

  // Invite success: reload and navigate straight into community
  const handleInviteSuccess = async (communityId) => {
    try {
      await loadCommunities();
      const community = await communityService.fetchCommunityDetails(communityId);
      if (community) handleSelectCommunity(community);
      setPendingInvite(null);
    } catch {
      setPendingInvite(null);
      await loadCommunities();
    }
  };

  const handleInviteError = (error) => {
    console.error("Invite error:", error);
    setPendingInvite(null);
  };

  const handleLeaveCommunity = async (communityId) => {
    try {
      await communityService.leaveCommunity(communityId, userId);
      communityCache.clearCommunity(communityId);
      if (selectedCommunity?.id === communityId) {
        const locations = readLocations();
        delete locations[communityId];
        localStorage.setItem(lastLocationKey, JSON.stringify({ locations }));
        navigateCommunityHome();
      }
      await loadCommunities();
    } catch (error) {
      alert(error.message || "Failed to leave community");
    }
  };

  const handleDeleteCommunity = async (communityId) => {
    if (!communityId || selectedCommunity?.id !== communityId) {
      alert("The selected community is no longer available. Please reopen it and try again.");
      return;
    }

    try {
      await communityService.deleteCommunity(communityId, userId);
      setMyCommunities((current) => current.filter((item) => item.id !== communityId));
      setAllCommunities((current) => current.filter((item) => item.id !== communityId));
      communityCache.clearCommunity(communityId);
      navigateCommunityHome();
      await loadCommunities();
    } catch (error) {
      await loadCommunities();
      alert(error.message || "Failed to delete community");
    }
  };

  const openConfirm = (title, message, action, dangerous = false) => {
    setConfirmAction({ title, message, action, dangerous });
  };

  const handleCommunityUpdate = async (payload) => {
    if (payload?.type === "community" && selectedCommunity) {
      await communityService.updateCommunity(selectedCommunity.id, userId, payload.settings);
    }
    await loadCommunities();
    if (selectedCommunity) {
      const updated = await communityService.fetchCommunityDetails(selectedCommunity.id);
      if (currentCommunityRef.current === updated?.id) setSelectedCommunity(updated);
    }
  };

  const handleOpenInvite = (community) => {
    setInviteCommunity(community || selectedCommunity);
    setShowInviteModal(true);
  };

  // ── Touch swipe ───────────────────────────────────────────────────────────
  const handleTouchStart = (e) => {
    if (!isMobile || (view !== "chat" && view !== "channels")) return;
    const tx = e.touches[0].clientX;
    setTouchStart(tx); setTouchCurrent(tx);
    if (view === "chat" && (tx < 30 || sidebarOpen)) setIsSwiping(true);
  };
  const handleTouchMove = (e) => {
    if (!isSwiping || !isMobile) return;
    setTouchCurrent(e.touches[0].clientX);
  };
  const handleTouchEnd = () => {
    if (!isSwiping || !isMobile) return;
    const diff = touchCurrent - touchStart;
    if (view === "chat" && !sidebarOpen && diff > 70 && touchStart > 30) {
      navigateCommunityBack();
    } else if (sidebarOpen && diff < -50) setSidebarOpen(false);
    else if (!sidebarOpen && diff > 50 && touchStart < 30) setSidebarOpen(true);
    else if (!sidebarOpen && diff > 100) setSidebarOpen(true);
    setIsSwiping(false); setTouchStart(0); setTouchCurrent(0);
  };

  const getSidebarTransform = () => {
    if (!isMobile || view !== "chat") return undefined;
    if (isSwiping) {
      const diff = touchCurrent - touchStart;
      if (sidebarOpen) return `translateX(${Math.min(0, diff)}px)`;
      if (touchStart < 30 || diff > 0) return `translateX(${Math.max(-280, -280 + diff)}px)`;
    }
    return undefined;
  };

  // ── Render — NO loading spinner or gate ───────────────────────────────────
  return (
    <div
      ref={communityViewRef}
      className="community-view"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {isMobile && view === "chat" && sidebarOpen && (
        <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />
      )}

      <div
        ref={sidebarRef}
        className={`sidebar-container${isMobile && view === "chat" ? " mobile-sidebar" : ""}${sidebarOpen ? " open" : ""}`}
        style={isSwiping ? { transform: getSidebarTransform(), transition: "none" } : undefined}
      >
        <CommunitySidebar
          myCommunities={myCommunities}
          selectedCommunity={selectedCommunity}
          onSelectCommunity={handleSelectCommunity}
          onCreateCommunity={() => setShowCreateCommunity(true)}
          onPrefetchCommunity={handlePrefetchCommunity}
          onGoHome={() => {
            navigateCommunityHome();
            setSidebarOpen(false);
          }}
          view={view}
        />
      </div>

      <div className="community-content">
        {trialReminder && trialReminder.communityId === selectedCommunity?.id && (
          <div role="status" style={{ flex: "0 0 auto", padding: "9px 14px", color: "#fef3c7", background: "linear-gradient(90deg, rgba(245,158,11,0.12), rgba(245,158,11,0.04))", borderBottom: "1px solid rgba(245,158,11,0.2)", fontSize: 12, lineHeight: 1.5 }}>
            <strong>Community Premium trial ends in {trialReminder.remainingDays} {trialReminder.remainingDays === 1 ? "day" : "days"}.</strong>{" "}
            When it expires, Free limits will apply. Existing members and community data will remain untouched.
          </div>
        )}
        {view === "discover" && !myCommunities.length && !allCommunities.length && (isCommunitiesLoading || communitiesLoadError) ? (
          <UnifiedLoader
            type="section"
            message="Loading communities..."
            error={communitiesLoadError}
            onRetry={loadCommunities}
          />
        ) : view === "discover" ? (
          <DiscoverTab
            communities={allCommunities}
            myCommunities={myCommunities}
            onJoin={handleJoinCommunity}
            onSelect={handleSelectCommunity}
          />
        ) : view === "channels" && selectedCommunity ? (
          <ChannelsView
            community={selectedCommunity}
            userId={userId}
            currentUser={fullUserProfile || currentUser || { id: userId }}
            onSelectChannel={handleSelectChannel}
            onOpenPreviousChannel={handleSelectChannel}
            onLeave={() => openConfirm("Leave community?", "You can always rejoin later.", () => handleLeaveCommunity(selectedCommunity.id))}
            onUpdate={handleCommunityUpdate}
            onOpenInvite={() => { setInviteCommunity(selectedCommunity); setShowInviteModal(true); }}
            onDeleteCommunity={() => openConfirm("Delete this community?", "This permanently deletes the community and all of its data. This cannot be undone.", () => handleDeleteCommunity(selectedCommunity.id), true)}
            onBack={() => {
              navigateCommunityBack();
            }}
          />
        ) : (
          selectedCommunity && (
            <ChatTab
              key={selectedCommunity.id}
              community={selectedCommunity}
              userId={userId}
              currentUser={fullUserProfile || currentUser || { id: userId }}
              selectedChannel={selectedChannel}
              setSelectedChannel={rememberChatChannel}
              onLeaveCommunity={() => openConfirm("Leave community?", "You can always rejoin later.", () => handleLeaveCommunity(selectedCommunity.id))}
              onCommunityUpdate={handleCommunityUpdate}
              onOpenInvite={handleOpenInvite}
              onDeleteCommunity={() => openConfirm("Delete this community?", "This permanently deletes the community and all of its data. This cannot be undone.", () => handleDeleteCommunity(selectedCommunity.id), true)}
              onBack={isMobile ? navigateCommunityBack : undefined}
              onToggleSidebar={isMobile ? () => setSidebarOpen(!sidebarOpen) : undefined}
              onNavigate={onNavigate}
              onStartCall={onStartCall}
            />
          )
        )}
      </div>

      {showCreateCommunity && (
        <CreateCommunityModal
          onClose={() => setShowCreateCommunity(false)}
          onCreate={handleCreateCommunity}
        />
      )}

      {showInviteModal && inviteCommunity && (
        <InviteModal
          community={inviteCommunity}
          userId={userId}
          onClose={() => { setShowInviteModal(false); setInviteCommunity(null); }}
        />
      )}

      {postCreateGuide && (
        <div className="community-launch-guide-overlay" onClick={() => setPostCreateGuide(null)}>
          <div className="community-launch-guide" onClick={(e) => e.stopPropagation()}>
            <button className="community-launch-close" onClick={() => setPostCreateGuide(null)}>×</button>
            <div className="community-launch-banner" style={{ background: postCreateGuide.banner_gradient || "linear-gradient(135deg,#667eea,#764ba2)" }}>
              <div className="community-launch-icon">{postCreateGuide.icon?.startsWith("http") ? <img src={postCreateGuide.icon} alt="" /> : (postCreateGuide.icon || "🌟")}</div>
            </div>
            <div className="community-launch-content">
              <div className="community-launch-kicker">Community ready</div>
              <h3>{postCreateGuide.name}</h3>
              <p>{postCreateGuide.description || "Your community is live. Here is the fastest path to making it feel complete."}</p>
              <ul>
                <li>Drag channels to categories and re-order them to match your flow.</li>
                <li>Open roles and permissions to lock the Owner role and set member access.</li>
                <li>Invite people and create a verification or welcome channel to make the experience feel premium.</li>
              </ul>
              <div className="community-launch-docs">
                <div className="community-launch-doc"><strong>Settings</strong><span>Appearance, privacy, and ownership</span></div>
                <div className="community-launch-doc"><strong>Channels</strong><span>Organizer, categories, and defaults</span></div>
                <div className="community-launch-doc"><strong>Roles</strong><span>Owner protection and admin access</span></div>
              </div>
              <button className="community-launch-action" onClick={() => setPostCreateGuide(null)}>Start customizing</button>
            </div>
          </div>
        </div>
      )}

      {pendingInvite && (
        <InviteHandler
          inviteCode={pendingInvite}
          userId={userId}
          onSuccess={handleInviteSuccess}
          onError={handleInviteError}
          onClose={() => setPendingInvite(null)}
        />
      )}

      <ConfirmModal
        show={!!confirmAction}
        title={confirmAction?.title || ""}
        message={confirmAction?.message || ""}
        dangerous={confirmAction?.dangerous}
        confirmText={confirmAction?.dangerous ? "Delete" : "Continue"}
        onConfirm={async () => {
          const action = confirmAction?.action;
          setConfirmAction(null);
          if (action) await action();
        }}
        onCancel={() => setConfirmAction(null)}
      />

      <style>{`
        .community-launch-guide-overlay {
          position: fixed;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(2, 4, 7, 0.82);
          backdrop-filter: blur(10px);
          z-index: 12000;
          padding: 18px;
        }
        .community-launch-guide {
          position: relative;
          width: min(540px, calc(100vw - 32px));
          background: rgba(15, 17, 22, 0.98);
          border: 1.5px solid rgba(156,255,0,0.22);
          border-radius: 22px;
          overflow: hidden;
          box-shadow: 0 18px 54px rgba(0,0,0,0.6), 0 0 36px rgba(156,255,0,0.12);
        }
        .community-launch-close {
          position: absolute;
          top: 12px;
          right: 12px;
          z-index: 2;
          width: 32px;
          height: 32px;
          border: 0;
          border-radius: 50%;
          background: rgba(0,0,0,0.35);
          color: #fff;
          font-size: calc((22px) + 1px);
          cursor: pointer;
        }
        .community-launch-banner {
          height: 120px;
          display: flex;
          align-items: center;
          justify-content: center;
          position: relative;
          overflow: hidden;
        }
        .community-launch-icon {
          width: 72px;
          height: 72px;
          border-radius: 18px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(0,0,0,0.24);
          border: 2px solid rgba(255,255,255,0.2);
          box-shadow: 0 8px 26px rgba(0,0,0,0.28);
          font-size: calc((34px) + 1px);
          font-weight: 900;
        }
        .community-launch-icon img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          border-radius: 18px;
        }
        .community-launch-content {
          padding: 18px 18px 20px;
        }
        .community-launch-kicker {
          font-size: calc((10.5px) + 1px);
          letter-spacing: 0.14em;
          text-transform: uppercase;
          color: #9cff00;
          font-weight: 800;
          margin-bottom: 8px;
        }
        .community-launch-content h3 {
          margin: 0 0 8px;
          font-size: calc((24px) + 1px);
          color: #fff;
        }
        .community-launch-content p {
          margin: 0 0 12px;
          color: #d3d3d3;
          line-height: 1.5;
          font-size: calc((13px) + 1px);
        }
        .community-launch-content ul {
          margin: 0 0 14px;
          padding-left: 18px;
          color: #d7d7d7;
          font-size: calc((12.5px) + 1px);
          line-height: 1.6;
        }
        .community-launch-docs {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 8px;
          margin-bottom: 18px;
        }
        .community-launch-doc {
          background: rgba(26, 26, 26, 0.82);
          border: 1px solid rgba(156,255,0,0.18);
          border-radius: 12px;
          padding: 10px 8px;
        }
        .community-launch-doc strong {
          display: block;
          color: #fff;
          font-size: calc((12px) + 1px);
          margin-bottom: 4px;
        }
        .community-launch-doc span {
          color: #a8a8a8;
          font-size: calc((11px) + 1px);
          line-height: 1.4;
        }
        .community-launch-action {
          width: 100%;
          padding: 12px 16px;
          border: 0;
          border-radius: 12px;
          background: linear-gradient(135deg,#9cff00,#667eea);
          color: #07120f;
          font-weight: 900;
          cursor: pointer;
        }
        @media (max-width: 560px) {
          .community-launch-docs { grid-template-columns: 1fr; }
        }
      `}</style>
    </div>
  );
};

export default CommunityView;