// components/Community/tabs/ChatTab.jsx
import React, { useState, useEffect, useRef, useCallback, useLayoutEffect } from "react";
import {
  Menu, ChevronLeft, ChevronRight, Plus, Lock, Palette,
  ChevronDown, ArrowLeft, Settings2, Hash, Megaphone, Volume2,
} from "lucide-react";
import MessageList from "../components/MessageList";
import MessageDeletionControls from "../../Messages/MessageDeletionControls";
import { ReactionBurst } from "../components/ReactionSystem";
import ContextMenu from "../components/ContextMenu";
import ChannelContextMenu from "../components/ChannelContextMenu";
import CommunityMenu from "../components/CommunityMenu";
import CreateChannelModal from "../modals/CreateChannelModal";
import EditChannelModal from "../modals/EditChannelModal";
import ChannelPermissionsModal from "../modals/ChannelPermissionsModal";
import BackgroundDropdown from "../components/BackgroundDropdown";
import CommunityMessageInput from "../components/CommunityMessageInput";
import uploadService from "../../../services/upload/uploadService";
import { validateMessageAttachments } from "../../../services/messages/attachmentPolicy";
import ChannelButton from "../utils/channelStyles";
import CategoryGroup from "../utils/CategoryGroup";
import { groupVisibleChannels } from "../utils/groupVisibleChannels";
import channelService from "../../../services/community/channelService";
import communityMessageService from "../../../services/community/communityMessageService";
import communityState from "../../../services/community/CommunityStateManager";
import backgroundService from "../../../services/community/CommunityBackgroundService";
import permissionService from "../../../services/community/permissionService";
import communityService from "../../../services/community/communityService";
import communityCache from "../../../services/community/communityCache";
import roleService from "../../../services/community/roleService";
import communityUnreadService from "../../../services/community/communityUnreadService";
import communityNotificationService from "../../../services/community/communityNotificationService";
import UserProfileModal from "../../Modals/UserProfileModal";
import CommunityProfileModal from "../components/CommunityProfileModal";
import ForwardMessageModal from "../components/ForwardMessageModal";
import TicketToolPanel from "../tools/TicketToolPanel";
import CommunityToolPanelPosts from "../tools/CommunityToolPanelPosts";
import verificationService from "../../../services/community/verificationService";
import UpdatesChannelPanel from "../updates/UpdatesChannelPanel";
import OfficialLinksPanel from "../links/OfficialLinksPanel";
import { supabase } from "../../../services/config/supabase";
import { useUserBoostTier } from "../../../hooks/useUserBoostTier";
import { getChannelDraft, setChannelDraft } from "./channelDrafts";

const ChatTab = ({
  community,
  userId,
  currentUser,
  selectedChannel,
  setSelectedChannel,
  onLeaveCommunity,
  onCommunityUpdate,
  onOpenInvite,
  onDeleteCommunity,
  onBack,
  onToggleSidebar,
  onNavigate,
  onStartCall,
}) => {
  const [channels, setChannels] = useState([]);
  const [verificationRouting, setVerificationRouting] = useState(null);
  const [channelUnreadCounts, setChannelUnreadCounts] = useState({});
  const [channelsError, setChannelsError] = useState("");
  const [personalChannelNotificationModes, setPersonalChannelNotificationModes] = useState({});
  const [channelNotificationPreferencesLoading, setChannelNotificationPreferencesLoading] = useState(true);
  const [channelsReady, setChannelsReady] = useState(false);
  const [channelsRefreshing, setChannelsRefreshing] = useState(false);
  const [messages, setMessages] = useState(() =>
    selectedChannel ? [...(communityState.getMessages(selectedChannel.id) || [])] : []
  );
  const [hasOlderMessages, setHasOlderMessages] = useState(false);
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false);
  const [olderMessagesError, setOlderMessagesError] = useState("");
  const [messageDrafts, setMessageDrafts] = useState({});
  const messageInput = getChannelDraft(messageDrafts, selectedChannel?.id);
  const setMessageInput = useCallback((value) => {
    setMessageDrafts((drafts) => setChannelDraft(drafts, selectedChannel?.id, value));
  }, [selectedChannel?.id]);
  const [showMenu, setShowMenu] = useState(false);
  const [sending, setSending] = useState(false);
  const [contextMenu, setContextMenu] = useState(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState([]);
  const [channelContextMenu, setChannelContextMenu] = useState(null);
  const [showCreateChannel, setShowCreateChannel] = useState(false);
  const [createChannelCategory, setCreateChannelCategory] = useState("");
  const [showEditChannel, setShowEditChannel] = useState(false);
  const [showChannelPerms, setShowChannelPerms] = useState(false);
  const [permsChannel, setPermsChannel] = useState(null);
  const [editingChannel, setEditingChannel] = useState(null);
  const [editingMessage, setEditingMessage] = useState(null);
  const [userPermissions, setUserPermissions] = useState({});
  const [channelPermissions, setChannelPermissions] = useState({});
  const [channelPermissionRefresh, setChannelPermissionRefresh] = useState(0);
  const [reactionError, setReactionError] = useState("");
  const [roles, setRoles] = useState([]);
  const [members, setMembers] = useState([]);
  const [typingUsers, setTypingUsers] = useState([]);
  const [isTyping, setIsTyping] = useState(false);
  const [showBgDropdown, setShowBgDropdown] = useState(false);
  const [showJump, setShowJump] = useState(false);
  const [newMessagesAfter, setNewMessagesAfter] = useState(null);
  const [backgroundId, setBackgroundId] = useState("classic_weave");
  const [isMobile, setIsMobile] = useState(false);
  const [welcomeBrowse, setWelcomeBrowse] = useState({ active: false, viewed: [] });
  const [profileTarget, setProfileTarget] = useState(null);
  const [communityProfileTarget, setCommunityProfileTarget] = useState(null);
  const currentUserBoost = useUserBoostTier(userId);
  const selectedMessages = messages.filter((message) =>
    selectedMessageIds.includes(String(message.id)),
  );
  const toggleMessageSelection = useCallback((message) => {
    const messageId = String(message.id);
    setSelectedMessageIds((current) => current.includes(messageId)
      ? current.filter((id) => id !== messageId)
      : [...current, messageId]);
  }, []);
  const loadingOlderMessagesRef = useRef(false);
  const olderMessagesRequestRef = useRef(0);
  const pendingMessageScrollRestoreRef = useRef(null);
  const currentMemberRoleIds = members
    .find((member) => String(member.user_id) === String(userId))
    ?.roles?.map((role) => String(role.id))
    .filter(Boolean) || [];
  const roleIdsForRealtime = community?.owner_id === userId
    ? [...new Set([...currentMemberRoleIds, ...roles
      .filter((role) => role.name?.trim().toLowerCase() === "owner")
      .map((role) => String(role.id))])].sort()
    : [...new Set(currentMemberRoleIds)].sort();
  const roleIdsForRealtimeKey = roleIdsForRealtime.join(",");

  useEffect(() => {
    const channelIds = channels.map((channel) => channel.id).filter(Boolean);
    if (!userId || !channelIds.length) {
      setChannelUnreadCounts({});
      return undefined;
    }

    let active = true;
    const loadUnreadCounts = async () => {
      const { data } = await supabase
        .from("channel_notification_preferences")
        .select("channel_id, unread_count")
        .eq("user_id", userId)
        .in("channel_id", channelIds);
      if (!active) return;
      setChannelUnreadCounts(Object.fromEntries((data || []).map((row) => [row.channel_id, row.unread_count || 0])));
    };
    loadUnreadCounts();

    const unreadChannel = supabase
      .channel(`community-unread:${community?.id}:${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "community_messages" }, (payload) => {
        const message = payload.new;
        if (!message?.channel_id || String(message.user_id) === String(userId) || !channelIds.includes(message.channel_id)) return;
        if (message.channel_id === selectedChannel?.id) return;
        setChannelUnreadCounts((current) => ({
          ...current,
          [message.channel_id]: (current[message.channel_id] || 0) + 1,
        }));
      })
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(unreadChannel).catch(() => {});
    };
  }, [channels, community?.id, selectedChannel?.id, userId]);

  useEffect(() => {
    let active = true;
    if (!community?.id || !userId) {
      setPersonalChannelNotificationModes({});
      setChannelNotificationPreferencesLoading(false);
      return undefined;
    }

    setChannelNotificationPreferencesLoading(true);
    communityNotificationService.getPreferences(community.id, userId)
      .then(({ channelModes }) => {
        if (active) setPersonalChannelNotificationModes(channelModes);
      })
      .catch((error) => {
        if (!active) return;
        console.error("[CommunityNotifications] Could not load channel overrides:", error);
        setPersonalChannelNotificationModes({});
      })
      .finally(() => {
        if (active) setChannelNotificationPreferencesLoading(false);
      });

    return () => { active = false; };
  }, [community?.id, userId]);

  useEffect(() => {
    if (!userId || currentUserBoost.loading) return;
    setMessages((previousMessages) => previousMessages.map((message) => {
      if (String(message.user_id) !== String(userId)) return message;

      const previousSelections = message.user?.boost_selections || {};
      const nextSelections = {
        ...previousSelections,
        ...(currentUserBoost.themeId ? { themeId: currentUserBoost.themeId } : {}),
        ...(currentUserBoost.fontId ? { fontId: currentUserBoost.fontId } : {}),
        ...(currentUserBoost.colorId ? { colorId: currentUserBoost.colorId } : {}),
        ...(currentUserBoost.backgroundColorId ? { backgroundColorId: currentUserBoost.backgroundColorId } : {}),
      };
      const previousTier = message.user?.subscription_tier || null;
      const nextTier = currentUserBoost.tier || previousTier;
      const selectionsChanged = JSON.stringify(previousSelections) !== JSON.stringify(nextSelections);

      if (previousTier === nextTier && !selectionsChanged) return message;
      return {
        ...message,
        user: {
          ...message.user,
          subscription_tier: nextTier,
          boost_selections: nextSelections,
        },
      };
    }));
  }, [
    userId,
    currentUserBoost.loading,
    currentUserBoost.tier,
    currentUserBoost.themeId,
    currentUserBoost.fontId,
    currentUserBoost.colorId,
    currentUserBoost.backgroundColorId,
  ]);
  const [forwardMessage, setForwardMessage] = useState(null);
  const [mentionedRole, setMentionedRole] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const [channelDeleteConfirm, setChannelDeleteConfirm] = useState(null);
  const [categoryOrder, setCategoryOrder] = useState([]);
  const [draggedCategory, setDraggedCategory] = useState(null);
  const [draggedChannel, setDraggedChannel] = useState(null);
  const [categoryMenu, setCategoryMenu] = useState(null);
  const [postNavigationTarget, setPostNavigationTarget] = useState(null);
  const [contextReactionBurst, setContextReactionBurst] = useState(null);

  const communityBackgroundStyle = backgroundService.getTheme(backgroundId).style;
  const messagesEndRef = useRef(null);
  const containerRef = useRef(null);
  const unsubscribeChannel = useRef(null);
  const unsubscribeTyping = useRef(null);
  const typingTimeout = useRef(null);
  const typingHeartbeat = useRef(null);
  const refreshRoleAccessRef = useRef(null);
  const isAtBottom = useRef(true);
  const channelsRequestRef = useRef(0);
  const loadChannelsRef = useRef(null);
  const messagesRequestRef = useRef(0);
  const readMarkTimer = useRef(null);

  // ── Channel appearance settings (from communities.settings.channel_appearance) ──
  const channelAppearance = community?.settings?.channel_appearance || {};
  const buttonStyle = channelAppearance.buttonStyle || "fill-rounded";
  const dividerStyle = channelAppearance.dividerStyle || "none";
  const folderStyle = channelAppearance.folderStyle || "simple";

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth <= 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => {
    if (community) {
      const bg = backgroundService.getBackground(userId, community.id);
      setBackgroundId(bg);
    }
  }, [community?.id, userId]);

  useEffect(() => {
    const unsub = backgroundService.subscribe(() => {
      if (community) setBackgroundId(backgroundService.getBackground(userId, community.id));
    });
    return unsub;
  }, [community?.id, userId]);

  const scrollToBottom = (behavior = "smooth") => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  };

  useLayoutEffect(() => {
    const restore = pendingMessageScrollRestoreRef.current;
    const container = containerRef.current;
    if (!restore || restore.channelId !== selectedChannel?.id || !container) return;
    container.scrollTop = restore.scrollTop + container.scrollHeight - restore.scrollHeight;
    pendingMessageScrollRestoreRef.current = null;
  }, [messages, selectedChannel?.id]);

  const handleScroll = () => {
    if (!containerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = containerRef.current;
    const atBottom = scrollHeight - scrollTop - clientHeight < 60;
    isAtBottom.current = atBottom;
    setShowJump(!atBottom && messages.length >= 2);
    const divider = containerRef.current.querySelector("[data-new-message-divider]");
    if (divider && divider.getBoundingClientRect().top < containerRef.current.getBoundingClientRect().top - 4) {
      setNewMessagesAfter(null);
    }
  };

  useEffect(() => {
    if (community) {
      loadChannels();
      loadPermissions();
      loadRoles();
      loadMembers();
      loadVerificationRouting();
    }
  }, [community?.id, userId]);

  useEffect(() => {
    if (!community?.id || !userId) return undefined;
    let refreshTimer = null;
    let refreshMembers = false;
    const scheduleRefresh = (reloadMembers = false) => {
      refreshMembers ||= reloadMembers;
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(async () => {
        const shouldReloadMembers = refreshMembers;
        refreshMembers = false;
        await refreshRoleAccessRef.current?.(shouldReloadMembers);
      }, 200);
    };
    const channel = supabase.channel(`community-role-access:${community.id}:${userId}`);
    const roleIds = roleIdsForRealtimeKey ? roleIdsForRealtimeKey.split(",") : [];
    roleIds.forEach((roleId) => {
      channel.on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "community_roles", filter: `id=eq.${roleId}` },
        () => scheduleRefresh(),
      );
    });
    ["INSERT", "UPDATE"].forEach((event) => {
      channel.on(
        "postgres_changes",
        { event, schema: "public", table: "community_member_roles", filter: `user_id=eq.${userId}` },
        (payload) => {
          if (String(payload.new?.community_id) === String(community.id)) scheduleRefresh(true);
        },
      );
    });
    channel.subscribe((status, error) => {
      if (["CHANNEL_ERROR", "TIMED_OUT"].includes(status)) {
        console.error("[CommunityRoles] Role updates subscription failed:", error || status);
      }
    });

    return () => {
      window.clearTimeout(refreshTimer);
      supabase.removeChannel(channel).catch((error) => {
        console.error("[CommunityRoles] Failed to stop role updates:", error);
      });
    };
  }, [community?.id, userId, roleIdsForRealtimeKey]);

  useEffect(() => {
    setReactionError("");
  }, [selectedChannel]);

  useEffect(() => {
    setSelectionMode(false);
    setSelectedMessageIds([]);
  }, [selectedChannel?.id]);

  useEffect(() => {
    let active = true;
    if (!selectedChannel?.id || !community?.id || !userId) {
      setChannelPermissions({});
      return undefined;
    }
    roleService.getChannelPermissions(
      community.id,
      userId,
      selectedChannel,
      ["sendMessages", "addReactions", "attachFiles", "sendVoiceNotes", "mentionEveryone", "manageMessages"],
    )
      .then((permissions) => { if (active) setChannelPermissions(permissions); })
      .catch(() => { if (active) setChannelPermissions({}); });
    return () => { active = false; };
  }, [community?.id, selectedChannel?.id, userId, channelPermissionRefresh]);

  useEffect(() => {
    const handleEditChannel = (event) => {
      if (!event.detail) return;
      setEditingChannel(event.detail);
      setShowEditChannel(true);
    };
    const handleChannelsChanged = (event) => {
      if (event.detail?.communityId && event.detail.communityId !== community?.id) return;
      setChannelPermissionRefresh((current) => current + 1);
      loadChannelsRef.current?.({ preserveSelection: true });
    };
    window.addEventListener("community:edit-channel", handleEditChannel);
    window.addEventListener("community:channels-changed", handleChannelsChanged);
    return () => {
      window.removeEventListener("community:edit-channel", handleEditChannel);
      window.removeEventListener("community:channels-changed", handleChannelsChanged);
    };
  }, [community?.id]);

  const loadChannels = async ({ preserveSelection = false } = {}) => {
    const requestId = ++channelsRequestRef.current;
    const communityId = community?.id;
    if (!communityId) return;
    setChannelsError("");
    const storedLocations = JSON.parse(localStorage.getItem(`xeevia:last-community-location:${userId}`) || "{}");
    const savedLocation = storedLocations.locations?.[communityId] || (storedLocations.communityId === communityId ? storedLocations : null);
    const savedChannelId = savedLocation?.channelId || null;
    if (!isOwner && !preserveSelection) setSelectedChannel(null);
    const categoriesPromise = supabase
      .from("community_channel_categories")
      .select("name,position")
      .eq("community_id", communityId)
      .order("position", { ascending: true });
    const cachedChannels = communityCache.getChannels(communityId) || community?.channels || [];
    const hasCachedChannels = Boolean(communityCache.getChannels(communityId) || community?.channels?.length);
    if (hasCachedChannels && !preserveSelection) {
      const cachedVisiblePromise = isOwner
        ? Promise.resolve(cachedChannels)
        : roleService.getVisibleChannels(communityId, userId, cachedChannels);
      cachedVisiblePromise.then((visibleChannels) => {
        if (requestId !== channelsRequestRef.current || community?.id !== communityId) return;
        setChannels(visibleChannels);
        setChannelsReady(true);
        if (!visibleChannels.some((channel) => channel.id === selectedChannel?.id)) {
          setSelectedChannel(visibleChannels.find((channel) => channel.id === savedChannelId) || visibleChannels[0] || null);
        }
      }).catch(() => {});
      categoriesPromise.then(({ data: categories }) => {
        if (requestId === channelsRequestRef.current && community?.id === communityId) {
          setCategoryOrder((categories || []).map((category) => category.name));
        }
      }).catch(() => {});
    }
    setChannelsRefreshing(hasCachedChannels);
    try {
      const data = await channelService.fetchChannels(communityId, { forceRefresh: true });
      const { data: categories } = await categoriesPromise;
      if (requestId !== channelsRequestRef.current || community?.id !== communityId) return;
      communityCache.setChannels(communityId, data);
      const visibleChannels = isOwner
        ? data
        : await roleService.getVisibleChannels(communityId, userId, data);
      if (requestId !== channelsRequestRef.current || community?.id !== communityId) return;
      setChannels(visibleChannels);
      setCategoryOrder((categories || []).map((category) => category.name));
      setChannelsReady(true);
      if (!visibleChannels.some((channel) => channel.id === selectedChannel?.id)) {
        setSelectedChannel(visibleChannels.find((channel) => channel.id === savedChannelId) || visibleChannels[0] || null);
      }
    } catch (error) {
      console.error("Error loading channels:", error);
      if (requestId === channelsRequestRef.current) {
        setChannelsReady(true);
        setChannelsError("Could not load channels. Check your connection and try again.");
      }
    } finally {
      setChannelsRefreshing(false);
    }
  };
  loadChannelsRef.current = loadChannels;

  const loadVerificationRouting = async () => {
    try {
      const panel = await verificationService.getPanel(community.id, { userId });
      setVerificationRouting(panel.configured ? panel : null);
    } catch (error) {
      console.error("Error loading verification routing:", error);
      setVerificationRouting(null);
    }
  };

  const refreshAfterVerification = async () => {
    setChannelPermissionRefresh((current) => current + 1);
    await Promise.all([loadChannels(), loadMessages(), loadVerificationRouting(), loadPermissions()]);
  };

  const loadPermissions = async () => {
    try {
      const perms = await permissionService.getUserPermissions(community.id, userId);
      setUserPermissions(perms || {});
    } catch (error) {
      console.error("Error loading permissions:", error);
    }
  };

  const loadRoles = async () => {
    try {
      const data = await permissionService.fetchRoles(community.id);
      setRoles(data || []);
    } catch (error) {
      console.error("Error loading roles:", error);
    }
  };

  const loadMembers = async () => {
    try {
      const data = await roleService.fetchMembers(community.id);
      setMembers(data || []);
    } catch (error) {
      console.error("Error loading community members:", error);
    }
  };

  const refreshRoleAccess = async (refreshMembers = false) => {
    const requests = [loadPermissions()];
    if (refreshMembers) requests.push(loadMembers());
    await Promise.all(requests);
    setChannelPermissionRefresh((current) => current + 1);
    await loadChannels({ preserveSelection: true });
  };
  refreshRoleAccessRef.current = refreshRoleAccess;

  const handleCommunityMenuUpdate = async (payload) => {
    if (!payload) return;
    if (payload.type === "ownership_transfer") {
      const { error } = await supabase.rpc("transfer_community_ownership", {
        p_community_id: community.id,
        p_new_owner_id: payload.ownerId,
      });
      if (error) throw error;
      await onCommunityUpdate({ type: "ownership_transfer" });
      return;
    }
    if (payload.type === "community") {
      await onCommunityUpdate(payload);
      return;
    }
    if (payload.type === "role") {
      const updatedRole = await roleService.updateRole(payload.roleId, payload.updates, userId);
      await Promise.all([loadRoles(), loadMembers(), loadPermissions()]);
      setChannelPermissionRefresh((current) => current + 1);
      await loadChannels();
      return updatedRole;
    }
    if (payload.type === "deleteRole") {
      await permissionService.deleteRole(payload.roleId, userId);
      await loadRoles();
      await loadMembers();
      return true;
    }
    if (payload.type === "createRole") {
      const createdRole = await roleService.createRole(payload.roleData, community.id, userId);
      await loadRoles();
      return createdRole;
    }
    if (payload.type === "reorderRoles") {
      await roleService.reorderRoles(payload.roles, community.id, userId);
      await loadRoles();
      return true;
    }
    if (payload.type === "assignRole") {
      await roleService.updateMemberRole(payload.memberId, payload.roleId, userId);
      await loadMembers();
      return true;
    }
    if (payload.type === "removeRole") {
      await roleService.removeMemberRole(community.id, payload.userId, payload.roleId);
      await Promise.all([loadMembers(), loadPermissions(), loadChannels()]);
      return true;
    }
  };

  const ensureChannelCategory = async (channelData) => {
    if (!channelData?.create_category || !channelData.category?.trim()) return channelData;
    const name = channelData.category.trim();
    const { data: category, error } = await supabase.from("community_channel_categories").insert({ community_id: community.id, name, position: categoryOrder.length }).select("id,name").single();
    if (error) throw error;
    setCategoryOrder((current) => [...current, category.name]);
    return { ...channelData, category: category.name, category_id: category.id };
  };

  useEffect(() => {
    if (selectedChannel) {
      olderMessagesRequestRef.current += 1;
      loadingOlderMessagesRef.current = false;
      setLoadingOlderMessages(false);
      setOlderMessagesError("");
      setHasOlderMessages(false);
      pendingMessageScrollRestoreRef.current = null;
      isAtBottom.current = true;
      clearTimeout(readMarkTimer.current);
      const unreadCount = Math.max(
        communityUnreadService.getChannelCount(selectedChannel.id),
        channelUnreadCounts[selectedChannel.id] || 0,
      );
      const lastReadAt = communityUnreadService.getLastReadAt(selectedChannel.id);
      setNewMessagesAfter(unreadCount > 0 ? lastReadAt || "all" : null);
      setMessages([...(communityState.getMessages(selectedChannel.id) || [])]);
      communityState.setActive(selectedChannel.id);
      communityMessageService.init(userId);
      loadMessages().then((loadedCount) => {
        if (loadedCount !== null && (loadedCount > 0 || unreadCount === 0)) {
          communityUnreadService.markRead(selectedChannel.id).then(() => {
            setChannelUnreadCounts((current) => ({ ...current, [selectedChannel.id]: 0 }));
          }).catch((error) => {
            console.error("[CommunityUnread] mark read:", error);
            setChannelUnreadCounts((current) => ({ ...current, [selectedChannel.id]: unreadCount }));
          });
        }
        requestAnimationFrame(() => requestAnimationFrame(() => {
          containerRef.current?.querySelector("[data-new-message-divider]")?.scrollIntoView({ behavior: "instant", block: "start" });
        }));
      });
      subscribeToChannel();
      subscribeToTyping();
    }
    return () => {
      clearTimeout(readMarkTimer.current);
      stopTyping();
      if (unsubscribeChannel.current) unsubscribeChannel.current();
      if (unsubscribeTyping.current) unsubscribeTyping.current();
    };
  }, [selectedChannel?.id]);

  useEffect(() => {
    const unsub = communityState.subscribe(() => {
      if (!selectedChannel?.id || !communityState.isActive(selectedChannel.id)) return;
      const msgs = communityState.getMessages(selectedChannel?.id);
      const typing = communityState.getTyping(selectedChannel?.id);
      setMessages([...msgs]);
      setTypingUsers(typing);
    });
    return unsub;
  }, [selectedChannel?.id]);

  useEffect(() => {
    if (messageInput.length > 0) {
      if (!isTyping) {
        setIsTyping(true);
        communityMessageService.sendTyping(
          selectedChannel?.id, true,
          currentUser?.username || currentUser?.full_name || ""
        );
      }
      clearInterval(typingHeartbeat.current);
      typingHeartbeat.current = setInterval(() => {
        communityMessageService.sendTyping(selectedChannel?.id, true, currentUser?.username || currentUser?.full_name || "");
      }, 1500);
    } else {
      if (isTyping) stopTyping();
    }
    return () => {
      clearInterval(typingHeartbeat.current);
      clearTimeout(typingTimeout.current);
    };
  }, [messageInput, selectedChannel?.id, currentUser?.username, currentUser?.full_name]);

  const loadMessages = async () => {
    if (!selectedChannel?.id) return null;
    const requestId = ++messagesRequestRef.current;
    const channelId = selectedChannel.id;
    try {
      const result = await communityMessageService.loadMessages(channelId);
      if (requestId !== messagesRequestRef.current || selectedChannel?.id !== channelId) return null;
      setHasOlderMessages(result.hasMore);
      return result.messages.length;
    } catch (error) {
      console.error("Error loading messages:", error);
      return null;
    }
  };

  const loadOlderMessages = async () => {
    const channelId = selectedChannel?.id;
    const oldestMessage = messages[0];
    if (!channelId || !oldestMessage || !hasOlderMessages || loadingOlderMessagesRef.current) return;

    const container = containerRef.current;
    if (container) {
      pendingMessageScrollRestoreRef.current = {
        channelId,
        scrollTop: container.scrollTop,
        scrollHeight: container.scrollHeight,
      };
    }

    const requestId = ++olderMessagesRequestRef.current;
    loadingOlderMessagesRef.current = true;
    setLoadingOlderMessages(true);
    setOlderMessagesError("");

    try {
      const result = await communityMessageService.loadOlderMessages(channelId, oldestMessage);
      if (requestId !== olderMessagesRequestRef.current || selectedChannel?.id !== channelId) return;
      setHasOlderMessages(result.hasMore);
    } catch (error) {
      if (requestId !== olderMessagesRequestRef.current || selectedChannel?.id !== channelId) return;
      console.error("Error loading older community messages:", error);
      pendingMessageScrollRestoreRef.current = null;
      setOlderMessagesError("Could not load older messages. Please try again.");
    } finally {
      if (requestId === olderMessagesRequestRef.current) {
        loadingOlderMessagesRef.current = false;
        setLoadingOlderMessages(false);
      }
    }
  };

  const subscribeToChannel = () => {
    if (unsubscribeChannel.current) unsubscribeChannel.current();
    unsubscribeChannel.current = communityMessageService.subscribeToChannel(
      selectedChannel.id,
      (message) => {
        const incoming = String(message?.user_id) !== String(userId) && !message?._optimistic;
        if (isAtBottom.current) {
          setTimeout(scrollToBottom, 10);
          if (incoming) {
            setNewMessagesAfter(null);
            clearTimeout(readMarkTimer.current);
            readMarkTimer.current = setTimeout(() => {
              communityUnreadService.markRead(selectedChannel.id).catch((error) => console.error("[CommunityUnread] mark read:", error));
            }, 300);
          }
        } else if (incoming && message?.created_at) {
          setNewMessagesAfter((current) => current || new Date(new Date(message.created_at).getTime() - 1).toISOString());
        }
      }
    );
  };

  const subscribeToTyping = () => {
    if (unsubscribeTyping.current) unsubscribeTyping.current();
    unsubscribeTyping.current = communityMessageService.subscribeToTyping(
      selectedChannel.id,
      (typing) => { if (typing.length > 0 && isAtBottom.current) setTimeout(scrollToBottom, 100); }
    );
  };

  const stopTyping = () => {
    if (isTyping) {
      setIsTyping(false);
      communityMessageService.sendTyping(selectedChannel?.id, false);
    }
    clearInterval(typingHeartbeat.current);
    clearTimeout(typingTimeout.current);
  };

  const navigateToPost = useCallback((target) => {
    if (!target) return;
    const targetChannel = channels.find((channel) =>
      (target.channelId && channel.id === target.channelId) ||
      channel.name?.toLowerCase() === target.channelName?.toLowerCase()
    );
    if (!targetChannel) return;
    setPostNavigationTarget({ ...target, channelId: targetChannel.id });
    setSelectedChannel(targetChannel);
  }, [channels, setSelectedChannel]);

  useEffect(() => {
    if (!postNavigationTarget || selectedChannel?.id !== postNavigationTarget.channelId) return;
    let settleFrame;
    let element = null;
    let highlightTimeout;
    const frame = requestAnimationFrame(() => {
      settleFrame = requestAnimationFrame(() => {
        element = postNavigationTarget.messageId
          ? document.querySelector(`[data-message-id="${postNavigationTarget.messageId}"]`)
          : null;
        if (!element) return;
        element.classList.add("post-navigation-target");
        element.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
        highlightTimeout = setTimeout(() => element?.classList.remove("post-navigation-target"), 2200);
        setPostNavigationTarget(null);
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      if (settleFrame) cancelAnimationFrame(settleFrame);
      clearTimeout(highlightTimeout);
      element?.classList.remove("post-navigation-target");
    };
  }, [messages, postNavigationTarget, selectedChannel?.id]);

  const handleSendMessage = async (announcement = undefined, selectedFiles = [], sendOptions = {}) => {
    const content = sendOptions.voiceOnly ? "Attachment" : messageInput.trim();
    if ((!content && !selectedFiles?.length) || sending || !selectedChannel?.id) return false;
    if ((sendOptions.voiceOnly || selectedFiles.some((item) => item.voiceNote)) && !canSendVoiceNotes) {
      alert("Your role cannot send voice notes in this channel.");
      return false;
    }
    if (selectedChannel?.is_locked && !userPermissions.administrator && community?.owner_id !== userId) {
      alert("This channel is locked. You can only read messages here.");
      return false;
    }

    if (editingMessage) {
      setSending(true);
      try {
        await communityMessageService.editMessage(editingMessage.id, userId, content);
        setEditingMessage(null);
        if (!sendOptions.voiceOnly) setMessageInput("");
        await loadMessages();
        return true;
      } catch (error) {
        console.error("Error editing message:", error);
        alert(error.message || "Failed to update message. Please try again.");
        return false;
      } finally {
        setSending(false);
      }
    }
    setSending(true);
    stopTyping();

    try {
      const isCrossChannelPostReply = Boolean(
        replyTo?.externalPost ||
        replyTo?.isAnnouncement ||
        (selectedChannel?.type === "announcement" && replyTo)
      );
      const replyChannel = isCrossChannelPostReply
        ? channels.find((channel) => channel.name?.toLowerCase() === "general" && channel.type === "text")
        : selectedChannel;
      if (!replyChannel?.id) throw new Error("A general channel is required to reply to this post.");
      if (sendOptions.voiceOnly || selectedFiles.some((item) => item.voiceNote)) {
        const targetPermissions = await roleService.getChannelPermissions(
          community.id,
          userId,
          replyChannel,
          ["sendVoiceNotes", "manageChannels"],
        );
        if (!targetPermissions.sendVoiceNotes && !targetPermissions.manageChannels) {
          alert("Your role cannot send voice notes in this channel.");
          return false;
        }
      }
      let avatarId = currentUser?.avatar_id;
      if (!avatarId && currentUser?.avatar?.includes("/")) {
        const parts = currentUser.avatar.split("/");
        avatarId = parts[parts.length - 1].split("?")[0];
      }
      const announcementContent = selectedChannel?.type === "announcement" && announcement
        ? `[[announcement:${encodeURIComponent(JSON.stringify({ title: announcement.title.replace(/\]/g, ""), borderStyle: announcement.borderStyle || "solid", borderColor: announcement.borderColor || "#9cff00" }))}]]\n${content}`
        : content;
      const messageContent = isCrossChannelPostReply
        ? `[[post-reply:${encodeURIComponent(JSON.stringify({
          title: String(replyTo.title || (replyTo.externalPost ? "Community update" : "Announcement")),
          body: String(replyTo.content || "").replace(/^\[\[announcement:.*?\]\]\n?/, "").slice(0, 240),
          channelName: replyTo.channelName || selectedChannel.name,
          channelId: replyTo.channelId || null,
          messageId: replyTo.externalPost ? null : (replyTo.id || null),
          postId: replyTo.externalPost ? (replyTo.id || null) : null,
          externalPost: Boolean(replyTo.externalPost),
          borderColor: replyTo.borderColor || replyTo.announcement?.borderColor || "#9cff00",
          borderStyle: replyTo.borderStyle || replyTo.announcement?.borderStyle || "solid",
        }))}]]\n${content}`
        : announcementContent;
      validateMessageAttachments(selectedFiles.map((item) => item.file || item), 10);
      const attachments = await Promise.all(selectedFiles.map((item) => {
        const file = item.file || item;
        const folder = `grova/communities/${community.id}/${replyChannel.id}`;
        return item.duration || item.waveform || item.voiceNote
          ? uploadService.uploadMessageAttachment(file, folder, {
            duration: item.duration,
            waveform: item.waveform,
            voiceNote: item.voiceNote,
          })
          : uploadService.uploadMessageAttachment(file, folder);
      }));
      await communityMessageService.sendMessage(
        replyChannel.id, userId, messageContent,
        {
          user: {
            id: userId,
            username: currentUser?.username,
            full_name: currentUser?.full_name || currentUser?.fullName,
            avatar_id: avatarId,
            avatar_metadata: currentUser?.avatar_metadata,
            verified: currentUser?.verified || false,
            subscription_tier: currentUserBoost.tier || currentUser?.subscription_tier || currentUser?.subscriptionTier || null,
            boost_selections: {
              ...(currentUser?.boost_selections || currentUser?.boostSelections || {}),
              ...(currentUserBoost.themeId ? { themeId: currentUserBoost.themeId } : {}),
              ...(currentUserBoost.fontId ? { fontId: currentUserBoost.fontId } : {}),
              ...(currentUserBoost.colorId ? { colorId: currentUserBoost.colorId } : {}),
              ...(currentUserBoost.backgroundColorId ? { backgroundColorId: currentUserBoost.backgroundColorId } : {}),
            },
          },
          reply_to_id: isCrossChannelPostReply ? null : (replyTo?.id || null),
          attachments,
          communityId: community.id,
          channel: replyChannel,
        }
      );
      if (!sendOptions.voiceOnly) setMessageInput("");
      setReplyTo(null);
      if (isCrossChannelPostReply) setSelectedChannel(replyChannel);
      setTimeout(scrollToBottom, 10);
      return true;
    } catch (error) {
      console.error("Error sending message:", error);
      if (!sendOptions.voiceOnly) setMessageInput(content);
      if (!sendOptions.voiceOnly) alert("Failed to send message. Please try again.");
      return false;
    } finally {
      setSending(false);
    }
  };

  const handleBackgroundChange = (bgId) => {
    backgroundService.setBackground(userId, community.id, bgId);
  };

  const handleCustomBackgroundUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file || !canManageBackground) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result) return;
      handleBackgroundChange(`custom:${result}`);
      setShowBgDropdown(false);
      event.target.value = "";
    };
    reader.readAsDataURL(file);
  };

  const newMessageId = newMessagesAfter
    ? messages.find((message) => String(message.user_id) !== String(userId)
      && (newMessagesAfter === "all" || new Date(message.created_at).getTime() > new Date(newMessagesAfter).getTime()))?.id || null
    : null;
  const currentChannelIndex = channels.findIndex((ch) => ch.id === selectedChannel?.id);

  const browseChannels = channels.filter((channel) => channel.type !== "voice" && !channel.deleted_at);
  const browseNextWelcomeChannel = () => {
    const viewed = new Set(welcomeBrowse.viewed.length ? welcomeBrowse.viewed : [selectedChannel?.id]);
    const nextChannel = browseChannels.find((channel) => !viewed.has(channel.id));
    if (!nextChannel) return;
    viewed.add(nextChannel.id);
    setWelcomeBrowse({ active: true, viewed: [...viewed] });
    setSelectedChannel(nextChannel);
  };
  const startWelcomeBrowse = () => {
    setWelcomeBrowse({ active: true, viewed: selectedChannel?.id ? [selectedChannel.id] : [] });
    browseNextWelcomeChannel();
  };
  const cancelWelcomeBrowse = () => setWelcomeBrowse({ active: false, viewed: [] });
  const openWelcomeIntroduction = (channelId) => {
    const target = channels.find((channel) => channel.id === channelId);
    if (target) {
      cancelWelcomeBrowse();
      setSelectedChannel(target);
    }
  };
  const isOwner = community?.owner_id === userId;
  const isOfficialLinksChannel = selectedChannel?.name?.trim().toLowerCase() === "official-links";
  const hasAdminOverride = Boolean(userPermissions.administrator);
  const canManageChannels = userPermissions.manageChannels || hasAdminOverride || isOwner;
  const hasChannelManageMessages = Object.prototype.hasOwnProperty.call(channelPermissions, "manageMessages");
  const canManageMessages = Boolean(
    hasAdminOverride || isOwner || (
      hasChannelManageMessages
        ? channelPermissions.manageMessages === true
        : userPermissions.manageMessages === true
    ),
  );
  const canManageRoles = userPermissions.manageRoles || hasAdminOverride || isOwner;
  const canManageCommunity = userPermissions.manageCommunity || hasAdminOverride || isOwner;
  const canManageBackground = canManageCommunity || canManageChannels || hasAdminOverride;
  const isChannelLocked = Boolean(selectedChannel?.is_locked && !hasAdminOverride && !isOwner);
  const canSendMessages = isOwner || hasAdminOverride || (
    Object.prototype.hasOwnProperty.call(channelPermissions, "sendMessages")
      ? channelPermissions.sendMessages === true
      : userPermissions.sendMessages === true
  );
  const canAttachFiles = isOwner || hasAdminOverride || userPermissions.manageChannels === true || (
    Object.prototype.hasOwnProperty.call(channelPermissions, "attachFiles")
      ? channelPermissions.attachFiles === true
      : userPermissions.attachFiles === true
  );
  const canSendVoiceNotes = isOwner || hasAdminOverride || userPermissions.manageChannels === true || (
    Object.prototype.hasOwnProperty.call(channelPermissions, "sendVoiceNotes")
      ? channelPermissions.sendVoiceNotes === true
      : userPermissions.sendVoiceNotes === true
  );
  const canAddReactions = isOwner || (
    Object.prototype.hasOwnProperty.call(channelPermissions, "addReactions")
      ? channelPermissions.addReactions === true
      : userPermissions.addReactions === true
  );

  const rulesChannelId = verificationRouting?.rulesGate?.rulesChannelId;
  const verificationChannelId = verificationRouting?.rulesGate?.verificationChannelId;
  const standaloneRulesChannelId = verificationRouting?.rulesPanelEnabled
    ? verificationRouting.rulesPanelChannelId
    : null;
  const isVerificationChannel = Boolean(
    selectedChannel
    && (
      selectedChannel.tool_type === "verification"
      || selectedChannel.tool_type === "rules"
      || verificationRouting?.channelIds?.some((channelId) => String(channelId) === String(selectedChannel.id))
      || (rulesChannelId && selectedChannel.id === rulesChannelId)
      || (verificationChannelId && selectedChannel.id === verificationChannelId)
      || (standaloneRulesChannelId && String(selectedChannel.id) === String(standaloneRulesChannelId))
    ),
  );
  const fallbackPanelType = selectedChannel?.tool_type === "rules"
    || (rulesChannelId && String(selectedChannel?.id) === String(rulesChannelId))
    || (standaloneRulesChannelId && String(selectedChannel?.id) === String(standaloneRulesChannelId))
    ? "rules"
    : isVerificationChannel ? "verification" : null;
  const showSkeleton = !channelsReady && channels.length === 0;

  const orderedGroups = groupVisibleChannels(channels, categoryOrder);
  const reorderCategory = async (target) => {
    if (!draggedCategory || draggedCategory === target || !isOwner) return;
    const next = [...(categoryOrder.length ? categoryOrder : orderedGroups.map(([name]) => name))];
    const from = next.indexOf(draggedCategory);
    const to = next.indexOf(target);
    if (from < 0 || to < 0) return;
    next.splice(from, 1); next.splice(to, 0, draggedCategory);
    setCategoryOrder(next); setDraggedCategory(null);
    await Promise.all(next.map((name, position) => supabase.from("community_channel_categories").update({ position, updated_at: new Date().toISOString() }).eq("community_id", community.id).eq("name", name)));
  };

  const persistChannelOrder = async (nextChannels) => {
    if (!community?.id || !Array.isArray(nextChannels)) return;
    const grouped = nextChannels.reduce((acc, channel) => {
      const category = channel.category || "Channels";
      acc[category] = [...(acc[category] || []), channel];
      return acc;
    }, {});

    await Promise.all(
      Object.entries(grouped).flatMap(([category, list]) =>
        list.map((channel, index) =>
          supabase.from("community_channels")
            .update({ category, position: index, updated_at: new Date().toISOString() })
            .eq("id", channel.id)
        )
      )
    );
  };

  const reorderChannelsForDrop = (sourceId, targetCategory, targetChannelId = null) => {
    if (!sourceId || !Array.isArray(channels) || channels.length === 0) return null;

    const copies = channels.map((channel) => ({ ...channel }));
    const sourceChannel = copies.find((channel) => channel.id === sourceId);
    if (!sourceChannel) return null;

    const sourceCategory = sourceChannel.category || "Channels";
    const groups = copies.reduce((acc, channel) => {
      const category = channel.category || "Channels";
      acc[category] = [...(acc[category] || []), channel];
      return acc;
    }, {});

    const sourceList = (groups[sourceCategory] || []).filter((channel) => channel.id !== sourceId);
    const targetList = (groups[targetCategory] || []).filter((channel) => channel.id !== sourceId);
    const movedChannel = { ...sourceChannel, category: targetCategory };

    if (sourceCategory === targetCategory) {
      const insertIndex = targetChannelId
        ? sourceList.findIndex((channel) => channel.id === targetChannelId)
        : sourceList.length;
      sourceList.splice(insertIndex < 0 ? sourceList.length : insertIndex, 0, movedChannel);
      groups[sourceCategory] = sourceList;
    } else {
      const insertIndex = targetChannelId
        ? targetList.findIndex((channel) => channel.id === targetChannelId)
        : targetList.length;
      targetList.splice(insertIndex < 0 ? targetList.length : insertIndex, 0, movedChannel);
      groups[targetCategory] = targetList;
      groups[sourceCategory] = sourceList;
    }

    const next = [];
    Object.entries(groups).forEach(([category, list]) => {
      list.forEach((channel, index) => {
        next.push({ ...channel, category, position: index });
      });
    });

    return next;
  };
  const renameCategory = async () => {
    if (!categoryMenu || !isOwner) return;
    const nextName = window.prompt("Category name", categoryMenu.name)?.trim();
    if (!nextName || nextName === categoryMenu.name) return;
    const { error } = await supabase.from("community_channel_categories").update({ name: nextName, updated_at: new Date().toISOString() }).eq("community_id", community.id).eq("name", categoryMenu.name);
    if (!error) {
      await supabase.from("community_channels").update({ category: nextName, updated_at: new Date().toISOString() }).eq("community_id", community.id).eq("category", categoryMenu.name);
      setCategoryOrder((current) => current.map((name) => name === categoryMenu.name ? nextName : name));
      await loadChannels();
    }
    setCategoryMenu(null);
  };
  const removeCategory = async () => {
    if (!categoryMenu || !isOwner || categoryMenu.name === "Welcome") return;
    const { data: welcomeCategory } = await supabase.from("community_channel_categories").select("id,name").eq("community_id", community.id).eq("name", "Welcome").maybeSingle();
    await supabase.from("community_channels").update({ category: welcomeCategory?.name || "Welcome", category_id: welcomeCategory?.id || null, updated_at: new Date().toISOString() }).eq("community_id", community.id).eq("category", categoryMenu.name);
    await supabase.from("community_channel_categories").delete().eq("community_id", community.id).eq("name", categoryMenu.name);
    setCategoryMenu(null);
    await loadChannels();
  };
  const moveChannelToCategory = async (category, targetChannelId = null) => {
    if (!draggedChannel || !isOwner) return;
    const next = reorderChannelsForDrop(draggedChannel.id, category, targetChannelId);
    if (!next) return;

    const sourceCategory = draggedChannel.category || "Channels";
    const sameCategory = sourceCategory === category && (!targetChannelId || draggedChannel.id !== targetChannelId);
    if (sameCategory && (!targetChannelId || draggedChannel.id === targetChannelId)) return;

    setChannels(next);
    communityCache.setChannels(community.id, next);
    await persistChannelOrder(next);
    setDraggedChannel(null);
  };

  const applyChannelUpdate = async (channelId, channelData, openPermissions = false) => {
    const updated = await channelService.updateChannel(channelId, channelData);
    const nextChannels = channels.map((channel) => channel.id === channelId ? { ...channel, ...updated, ...channelData } : channel);
    setChannels(nextChannels);
    communityCache.setChannels(community.id, nextChannels);
    if (selectedChannel?.id === channelId) setSelectedChannel((current) => ({ ...current, ...updated, ...channelData }));
    setShowEditChannel(false);
    setEditingChannel(null);
    if (openPermissions) {
      setPermsChannel({ ...editingChannel, ...updated, ...channelData });
      setShowChannelPerms(true);
    }
    return updated;
  };

  useEffect(() => {
    if (!categoryMenu) return;

    const handlePointerDown = (event) => {
      const menu = document.querySelector(".category-context-menu");
      if (menu && !menu.contains(event.target)) {
        setCategoryMenu(null);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [categoryMenu]);

  return (
    <div className="chat-tab" onClick={() => { setContextMenu(null); setChannelContextMenu(null); }}>
      <div className="channels-container">
        <div className={`channels-header${canManageChannels ? " has-manage" : " no-manage"}`}>
          {canManageChannels && (
            <button className="channels-plus-btn" onClick={() => setShowCreateChannel(true)} title="Create channel" aria-label="Create channel">
              <Plus size={16} />
            </button>
          )}
          <button className="channels-menu-btn" onClick={() => setShowMenu(true)} title="Community menu" aria-label="Community menu">
            <Menu size={16} />
            <span className="menu-label">Menu</span>
          </button>
        </div>

        <div className="channels-list">
          <div className="channels-eyebrow">
            <span>Channels</span>
            {channelsRefreshing && <span className="channels-refresh-dot" aria-hidden="true" />}
          </div>

          {showSkeleton ? (
            <div className="channels-skeleton" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="skel-item" style={{ animationDelay: `${i * 70}ms` }} />
              ))}
            </div>
          ) : (
            orderedGroups.map(([category, categoryChannels]) => (
              <CategoryGroup key={category} name={category} folderStyle={folderStyle} draggable={isOwner} onDragStart={() => setDraggedCategory(category)} onDragOver={(event) => { event.preventDefault(); if (draggedChannel) event.dataTransfer.dropEffect = "move"; }} onDrop={(event) => { event.preventDefault(); if (draggedChannel) { moveChannelToCategory(category); } else { reorderCategory(category); } }} onContextMenu={(event) => { if (!isOwner) return; event.preventDefault(); setCategoryMenu({ name: category, x: event.clientX, y: event.clientY }); }}>
                {categoryChannels.map((channel) => (
                  <ChannelButton
                    key={channel.id}
                    channel={channel}
                    unreadCount={channelUnreadCounts[channel.id] || 0}
                    active={selectedChannel?.id === channel.id}
                    buttonStyle={buttonStyle}
                    dividerStyle={dividerStyle}
                    onClick={() => {
                      setChannelUnreadCounts((current) => ({ ...current, [channel.id]: 0 }));
                      setSelectedChannel(channel);
                      if (channel.type === "voice" && onStartCall) {
                        const participantIds = [...new Set(members
                          .map((member) => member?.user_id || member?.id)
                          .filter((memberId) => memberId && String(memberId) !== String(userId)))];
                        onStartCall({
                          callId: `call_${community.id}_${channel.id}_${Date.now()}`,
                          name: channel.name || "Community voice",
                          groupName: channel.name || "Community voice",
                          communityId: community.id,
                          communityChannelId: channel.id,
                          isCommunity: true,
                          isGroup: true,
                          type: "community",
                          outgoing: true,
                          participants: [
                            ...participantIds.map((memberId) => ({
                              id: memberId,
                              full_name: "Community member",
                            })),
                          ],
                        });
                      }
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setCategoryMenu(null);
                      if (canManageChannels || canManageRoles) {
                        setChannelContextMenu({ x: e.clientX, y: e.clientY, channel });
                      }
                    }}
                    draggable={isOwner}
                    onDragStart={(event) => { event.stopPropagation(); setDraggedChannel(channel); }}
                    onDragOver={(event) => { event.preventDefault(); if (draggedChannel) event.dataTransfer.dropEffect = "move"; }}
                    onDrop={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      if (!draggedChannel || draggedChannel.id === channel.id) return;
                      moveChannelToCategory(channel.category || "Channels", channel.id);
                    }}
                    onDragEnd={() => setDraggedChannel(null)}
                  />
                ))}
              </CategoryGroup>
            ))
          )}
        </div>
      </div>

      {categoryMenu && <div className="category-context-menu" style={{ left: Math.min(categoryMenu.x, window.innerWidth - 220), top: Math.min(categoryMenu.y, window.innerHeight - 130) }} onClick={(event) => event.stopPropagation()}>
        <div className="category-menu-title">{categoryMenu.name}</div>
        <button type="button" className="category-menu-create" onClick={() => { setCreateChannelCategory(categoryMenu.name); setShowCreateChannel(true); setCategoryMenu(null); }}>+ Create channel</button>
        <button type="button" onClick={renameCategory}>Rename category</button>
      </div>}

      <div className="chat-main">
        {isMobile && (
          <div className="mobile-chat-header">
            <button className="mobile-back-btn" onClick={onBack || (() => setSelectedChannel(null))} aria-label="Back">
              <ArrowLeft size={18} />
            </button>
            <div className="mobile-chat-title">
              {selectedChannel?.name
                ? `#${selectedChannel.name}`
                : channelsReady
                  ? "No channel selected"
                  : "Loading channels…"}
            </div>
            <button className="mobile-menu-btn" onClick={() => setShowMenu(true)} aria-label="Open menu">
              <Menu size={18} />
            </button>
          </div>
        )}

        <div className="chat-msgs" ref={containerRef} onScroll={handleScroll} style={communityBackgroundStyle}>
          {!selectedChannel?.id
            ? <div className="community-channel-empty-state" role="status">
              {channelsRefreshing || !channelsReady
                ? "Loading available channels…"
                : channelsError || "No channel is selected. If this persists, refresh or contact a community manager."}
            </div>
            : selectedChannel?.integrations?.ticket
            ? <TicketToolPanel communityId={community.id} userId={userId} channelId={selectedChannel.id} isPrivateTicket onTicketDeleted={async (channelId) => { const remaining = channels.filter((channel) => channel.id !== channelId); setChannels(remaining); communityCache.setChannels(community.id, remaining); setSelectedChannel(remaining[0] || null); await loadChannels(); }} />
            : isOfficialLinksChannel
              ? <OfficialLinksPanel
                channel={selectedChannel}
                canManage={canManageChannels}
                onSave={(officialLinks) => applyChannelUpdate(selectedChannel.id, {
                  integrations: { ...(selectedChannel.integrations || {}), officialLinks },
                })}
              />
              : selectedChannel?.tool_type === "social_updates"
              ? <UpdatesChannelPanel channelId={selectedChannel.id} userId={userId} canAddReactions={canAddReactions} focusPostId={postNavigationTarget?.externalPost && postNavigationTarget.channelId === selectedChannel.id ? postNavigationTarget.postId : null} onReply={(post) => { setReplyTo({ ...post, channelId: selectedChannel.id }); const general = channels.find((channel) => channel.name?.toLowerCase() === "general" && channel.type === "text"); if (general) setSelectedChannel(general); }} />
              : <>
          <CommunityToolPanelPosts
            key={`${community.id}:${selectedChannel?.id}`}
            communityId={community.id}
            userId={userId}
            channelId={selectedChannel?.id}
            legacyTicketPanel={selectedChannel?.tool_type === "tickets"}
            legacyVerificationPanel={isVerificationChannel}
            fallbackPanelType={fallbackPanelType}
            canManage={canManageChannels || canManageCommunity}
            onVerified={refreshAfterVerification}
            onTicketCreated={(channel) => { setChannels((current) => [...current, channel]); setSelectedChannel(channel); }}
            onTicketDeleted={async (channelId) => { const remaining = channels.filter((channel) => channel.id !== channelId); setChannels(remaining); communityCache.setChannels(community.id, remaining); setSelectedChannel(remaining[0] || null); await loadChannels(); }}
          />
          <MessageList
            messages={messages}
            hasOlderMessages={hasOlderMessages}
            loadingOlderMessages={loadingOlderMessages}
            olderMessagesError={olderMessagesError}
            onLoadOlderMessages={loadOlderMessages}
            pendingMessages={[]}
            loading={false}
            userId={userId}
            currentUser={currentUser}
            messagesEndRef={messagesEndRef}
            onContextMenu={(e, msg) => {
              e.preventDefault();
              setContextMenu({ x: e.clientX, y: e.clientY, message: msg });
            }}
            onMessageLongPress={(event, msg) => {
              const touch = event.changedTouches?.[0] || event.touches?.[0];
              setContextMenu({
                x: touch?.clientX || 24,
                y: touch?.clientY || window.innerHeight * 0.5,
                message: msg,
              });
            }}
            selectionMode={selectionMode}
            selectedMessageIds={selectedMessageIds}
            onToggleMessageSelection={toggleMessageSelection}
            onProfileClick={(user) => user?.id && setCommunityProfileTarget(user)}
            onChannelMention={(name) => {
              const channel = channels.find((item) => item.name.toLowerCase() === name.toLowerCase());
              if (channel) setSelectedChannel(channel);
            }}
            onRoleMention={(name) => {
              if (name.toLowerCase() === "everyone" || name.toLowerCase() === "here") return;
              const role = roles.find((item) => item.name?.toLowerCase() === name.toLowerCase());
              if (role) { setMentionedRole(role); return; }
              const member = members.find((item) => item.user?.username?.toLowerCase() === name.toLowerCase());
              if (member?.user) setCommunityProfileTarget(member.user);
            }}
            onReply={(message) => {
              setReplyTo({ ...message, channelId: selectedChannel?.id, isAnnouncement: message.isAnnouncement || selectedChannel?.type === "announcement" });
              setContextMenu(null);
            }}
            onNavigate={onNavigate}
            onPostNavigate={navigateToPost}
            onReplyNavigate={(_, messageId) => {
              const target = containerRef.current?.querySelector(`[data-message-id="${messageId}"]`);
              if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
              target?.classList.add("reply-navigation-target");
              window.setTimeout(() => target?.classList.remove("reply-navigation-target"), 1500);
            }}
              communityId={community.id}
              community={community}
              communityMembers={members}
              communityRoles={roles}
              communityChannels={channels}
              canAddReactions={canAddReactions}
              onWelcomeProfileClick={(member) => member?.id && setCommunityProfileTarget(member)}
              onWelcomeIntroduce={openWelcomeIntroduction}
              onWelcomeBrowse={startWelcomeBrowse}
              channelType={selectedChannel?.type}
              newMessageId={newMessageId}
            onReactionClick={async (msgId, emoji) => {
              const msg = messages.find((m) => m.id === msgId);
              if (!msg) return;
              setReactionError("");
              const previousReactions = msg?.reactions || {};
              const hasReacted = previousReactions?.[emoji]?.users?.includes(userId);
              const nextReactions = JSON.parse(JSON.stringify(previousReactions));
              const entry = nextReactions[emoji] || { count: 0, users: [] };
              entry.users = Array.isArray(entry.users) ? entry.users : [];
              if (hasReacted) {
                entry.users = entry.users.filter((id) => id !== userId);
                entry.count = Math.max(0, (entry.count || 0) - 1);
                if (!entry.count) delete nextReactions[emoji];
              } else {
                entry.users = [...entry.users, userId];
                entry.count = (entry.count || 0) + 1;
                nextReactions[emoji] = entry;
              }
              setMessages((current) => current.map((item) => item.id === msgId ? { ...item, reactions: nextReactions } : item));
              communityState.updateMessage(selectedChannel?.id, msgId, { reactions: nextReactions });
              try {
                let savedReactions;
                if (hasReacted) {
                  savedReactions = await communityMessageService.removeReaction(msgId, userId, emoji);
                } else {
                  savedReactions = await communityMessageService.addReaction(msgId, userId, emoji);
                }
                setMessages((current) => current.map((item) => item.id === msgId ? { ...item, reactions: savedReactions } : item));
                communityState.updateMessage(selectedChannel?.id, msgId, { reactions: savedReactions });
              } catch (error) {
                setMessages((current) => current.map((item) => item.id === msgId ? { ...item, reactions: previousReactions } : item));
                communityState.updateMessage(selectedChannel?.id, msgId, { reactions: previousReactions });
                setReactionError(error.message || "Could not save your reaction. Check the role's Add Reactions permission.");
                console.error("Error toggling reaction:", error);
              }
            }}
          />
          </>}
          {showJump && (
            <button className="jump-btn" onClick={() => scrollToBottom()}>
              <ChevronDown size={18} />
            </button>
          )}
          {welcomeBrowse.active && <div className="welcome-browse-footer"><span>Browsing community channels</span><button type="button" onClick={browseNextWelcomeChannel} disabled={welcomeBrowse.viewed.length >= browseChannels.length}>Next channel</button><button type="button" onClick={cancelWelcomeBrowse}>Cancel</button></div>}
        </div>

        {!selectedChannel?.integrations?.ticket
          && selectedChannel?.id
          && !isOfficialLinksChannel
          && selectedChannel?.tool_type !== "social_updates"
          && <MessageDeletionControls
            kind="community"
            conversationId={selectedChannel?.id}
            userId={userId}
            canDeleteOthers={canManageMessages}
            selectionMode={selectionMode}
            selectedMessages={selectedMessages}
            onCancelSelection={() => { setSelectionMode(false); setSelectedMessageIds([]); }}
            onMessagesRemoved={(removedIds) => {
              const removed = new Set(removedIds.map(String));
              removed.forEach((messageId) => communityState.removeMessage(selectedChannel?.id, messageId));
              setMessages((items) => items.filter((message) => !removed.has(String(message.id))));
            }}
          />}

        {reactionError && (
          <div className="chat-reaction-error" role="alert">
            <span>{reactionError}</span>
            <button type="button" onClick={() => setReactionError("")} aria-label="Dismiss reaction error">×</button>
          </div>
        )}

        {selectedChannel?.id && !isOfficialLinksChannel && !selectionMode && <div className="chat-input-area">
          <BackgroundDropdown
            currentTheme={backgroundId}
            onThemeChange={handleBackgroundChange}
            show={showBgDropdown}
            onClose={() => setShowBgDropdown(false)}
            canManageBackground={canManageBackground}
            onCustomUpload={handleCustomBackgroundUpload}
          />
          <CommunityMessageInput
            value={messageInput}
            onChange={setMessageInput}
            onSend={handleSendMessage}
            disabled={sending || isChannelLocked || !canSendMessages}
            placeholder={`Message #${selectedChannel?.name || "channel"}`}
            title={isChannelLocked ? "This channel is locked - read only" : !canSendMessages ? "Your role cannot send messages in this channel" : undefined}
            editingMessage={editingMessage}
            onCancelEdit={() => { setEditingMessage(null); setMessageInput(""); }}
            typingUsers={typingUsers}
            replyTo={replyTo}
            onCancelReply={() => setReplyTo(null)}
            members={members}
            roles={roles}
            channels={channels}
            channelType={selectedChannel?.type}
            canManageAnnouncement={canManageChannels}
            canAttachFiles={canAttachFiles}
            canSendVoiceNotes={canSendVoiceNotes}
          />
        </div>}
      </div>

      <CommunityMenu
        show={showMenu}
        onClose={() => setShowMenu(false)}
        community={community}
        userId={userId}
        onLeave={onLeaveCommunity}
        onUpdate={handleCommunityMenuUpdate}
        onCreateChannel={() => setShowCreateChannel(true)}
        onOpenInvite={onOpenInvite}
        onDeleteCommunity={() => { setShowMenu(false); onDeleteCommunity(); }}
        onOpenBackgroundSwitcher={() => { setShowMenu(false); setShowBgDropdown(true); }}
        roles={roles}
        members={members}
        channels={channels}
      />

      {contextMenu && (
        <ContextMenu
          position={contextMenu}
          message={contextMenu.message}
          userId={userId}
          permissions={{ ...userPermissions, manageMessages: canManageMessages }}
          isOwner={isOwner}
          onClose={() => setContextMenu(null)}
          onReactionBurst={(emoji, anchor) => {
            const x = anchor?.left !== undefined ? anchor.left + (anchor.width || 0) / 2 : anchor?.x || window.innerWidth / 2;
            const y = anchor?.top !== undefined ? anchor.top : anchor?.y || window.innerHeight / 2;
            const burst = { emoji, x, y, id: Date.now() + Math.random() };
            setContextReactionBurst(burst);
            window.setTimeout(() => setContextReactionBurst((current) => current?.id === burst.id ? null : current), 800);
          }}
          onEdit={() => {
            setEditingMessage(contextMenu.message);
            setMessageInput(contextMenu.message.content);
            setContextMenu(null);
          }}
          onDelete={async () => {
            const target = contextMenu.message;
            const channelId = selectedChannel?.id;
            setContextMenu(null);

            // Optimistic removal — instant, no round-trip wait
            communityState.removeMessage(channelId, target.id);
            setMessages((items) => items.filter((item) => item.id !== target.id));

            try {
              await communityMessageService.deleteMessage(target.id, userId, community.id);
            } catch (error) {
              console.error("Error deleting message:", error);
              communityState.addMessage(channelId, target);
              setMessages((items) =>
                [...items, target].sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
              );
              alert(error.message || "Failed to delete message");
            }
          }}
          onBeginDeleteSelection={() => {
            setSelectionMode(true);
            setSelectedMessageIds([String(contextMenu.message.id)]);
            setContextMenu(null);
          }}
          onReaction={async (emoji) => {
            const msg = contextMenu.message;
            const previousReactions = msg?.reactions || {};
            const hasReacted = previousReactions?.[emoji]?.users?.includes(userId);
            const nextReactions = JSON.parse(JSON.stringify(previousReactions));
            const entry = nextReactions[emoji] || { count: 0, users: [] };
            entry.users = Array.isArray(entry.users) ? entry.users : [];
            if (hasReacted) {
              entry.users = entry.users.filter((id) => id !== userId);
              entry.count = Math.max(0, (entry.count || 0) - 1);
              if (!entry.count) delete nextReactions[emoji];
            } else {
              entry.users = [...entry.users, userId];
              entry.count = (entry.count || 0) + 1;
              nextReactions[emoji] = entry;
            }
            setMessages((current) => current.map((item) => item.id === msg.id ? { ...item, reactions: nextReactions } : item));
            communityState.updateMessage(selectedChannel?.id, msg.id, { reactions: nextReactions });
            try {
              if (hasReacted) {
                await communityMessageService.removeReaction(msg.id, userId, emoji);
              } else {
                await communityMessageService.addReaction(msg.id, userId, emoji);
              }
              await loadMessages();
            } catch (error) {
              setMessages((current) => current.map((item) => item.id === msg.id ? { ...item, reactions: previousReactions } : item));
              communityState.updateMessage(selectedChannel?.id, msg.id, { reactions: previousReactions });
              console.error("Error toggling reaction:", error);
            }
            setContextMenu(null);
          }}
          onReply={() => {
            setReplyTo(contextMenu.message);
            setContextMenu(null);
          }}
          onCopy={() => { navigator.clipboard.writeText(contextMenu.message.content); setContextMenu(null); }}
          onForward={() => { setForwardMessage(contextMenu.message); setContextMenu(null); }}
          onReport={() => { alert("Message reported to community moderators."); setContextMenu(null); }}
        />
      )}
      {contextReactionBurst && <ReactionBurst key={contextReactionBurst.id} emoji={contextReactionBurst.emoji} x={contextReactionBurst.x} y={contextReactionBurst.y} />}

      {profileTarget && (
        <UserProfileModal user={profileTarget} currentUser={currentUser} onClose={() => setProfileTarget(null)} />
      )}

      {forwardMessage && (
        <ForwardMessageModal
          message={forwardMessage}
          userId={userId}
          onOpenDm={(recipientId) => window.dispatchEvent(new CustomEvent("community:open-dm", { detail: { userId: recipientId } }))}
          onClose={() => setForwardMessage(null)}
        />
      )}

      {mentionedRole && (
        <div className="mentioned-role-overlay" onClick={() => setMentionedRole(null)}>
          <section className="mentioned-role-card" onClick={(event) => event.stopPropagation()}>
            <button onClick={() => setMentionedRole(null)} aria-label="Close role members">×</button>
            <div className="mentioned-role-title" style={{ color: mentionedRole.color || "#9cff00" }}>
              <span>{mentionedRole.icon || "♟"}</span><strong>@{mentionedRole.name}</strong>
            </div>
            <p>Members with this role</p>
            <div className="mentioned-role-list">
              {members.filter((member) => member.roles?.some((role) => role.id === mentionedRole.id)
                || member.role_id === mentionedRole.id
                || member.role?.name?.toLowerCase() === mentionedRole.name?.toLowerCase()).map((member) => (
                <button key={member.id} onClick={() => { setCommunityProfileTarget(member.user); setMentionedRole(null); }}>
                  <span>{member.user?.full_name?.charAt(0)?.toUpperCase() || "?"}</span><b>{member.user?.full_name || member.user?.username || "Unknown"}</b><small>@{member.user?.username || "user"}</small>
                </button>
              ))}
            </div>
          </section>
          <style>{`.mentioned-role-overlay{position:fixed;inset:0;z-index:100002;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.38);backdrop-filter:blur(2px)}.mentioned-role-card{position:relative;width:min(320px,calc(100vw - 28px));max-height:min(430px,calc(100vh - 32px));overflow:hidden;padding:18px;background:#0b130d;border:1px solid color-mix(in srgb,${mentionedRole.color || "#9cff00"} 40%,transparent);border-radius:15px;box-shadow:0 22px 60px rgba(0,0,0,.7)}.mentioned-role-card>button{position:absolute;right:10px;top:9px;border:0;background:transparent;color:#78917b;font-size:calc((22px) + 1px);cursor:pointer}.mentioned-role-title{display:flex;align-items:center;gap:8px;font-size:calc((16px) + 1px)}.mentioned-role-title span{font-size:calc((20px) + 1px)}.mentioned-role-card p{margin:5px 0 12px;color:#718774;font-size:calc((11px) + 1px)}.mentioned-role-list{overflow-y:auto;max-height:320px}.mentioned-role-list button{width:100%;display:flex;align-items:center;gap:8px;padding:8px;border:0;border-radius:8px;background:transparent;color:#d9eadb;text-align:left;cursor:pointer}.mentioned-role-list button:hover{background:rgba(156,255,0,.1)}.mentioned-role-list button>span{width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(156,255,0,.13);color:#baff82;font-weight:800}.mentioned-role-list b{font-size:calc((11px) + 1px)}.mentioned-role-list small{margin-left:auto;color:#69816d;font-size:calc((9px) + 1px)}`}</style>
        </div>
      )}

      {communityProfileTarget && (
        <CommunityProfileModal
          user={communityProfileTarget}
          community={community}
          member={members.find((item) => item.user_id === communityProfileTarget.id)}
          roles={roles}
          canManageRoles={canManageRoles}
          currentUserId={userId}
          onAssignRole={async (memberId, roleId) => {
            await roleService.updateMemberRole(memberId, roleId);
            await Promise.all([loadMembers(), loadRoles()]);
          }}
          onRemoveRoleAssignment={async (targetUserId, roleId) => {
            await roleService.removeMemberRole(community.id, targetUserId, roleId);
            await Promise.all([loadMembers(), loadRoles(), loadPermissions()]);
          }}
          onOpenProfile={(user) => { setProfileTarget(user); setCommunityProfileTarget(null); }}
          onOpenDm={(user) => {
            window.dispatchEvent(new CustomEvent("community:open-dm", { detail: { userId: user.id } }));
            setCommunityProfileTarget(null);
          }}
          onClose={() => setCommunityProfileTarget(null)}
        />
      )}

      {channelContextMenu && (
        <ChannelContextMenu
          position={channelContextMenu}
          channel={channelContextMenu.channel}
          mutedForMe={personalChannelNotificationModes[channelContextMenu.channel.id] === "none"}
          notificationPreferencesLoading={channelNotificationPreferencesLoading}
          isOwner={isOwner}
          hasManagePermission={canManageChannels}
          isAdministrator={userPermissions.administrator || isOwner}
          onClose={() => setChannelContextMenu(null)}
          onEdit={() => {
            setEditingChannel(channelContextMenu.channel);
            setShowEditChannel(true);
            setChannelContextMenu(null);
          }}
          onPermissions={() => {
            setPermsChannel(channelContextMenu.channel);
            setShowChannelPerms(true);
            setChannelContextMenu(null);
          }}
          onDelete={async () => {
            setChannelDeleteConfirm(channelContextMenu.channel);
          }}
          onToggleMuteForMe={async () => {
            const channelId = channelContextMenu.channel.id;
            const nextMode = personalChannelNotificationModes[channelId] === "none" ? "all" : "none";
            try {
              await communityNotificationService.setChannelMode(community.id, channelId, nextMode);
              setPersonalChannelNotificationModes((current) => ({ ...current, [channelId]: nextMode }));
              setChannelContextMenu(null);
            } catch (error) {
              console.error("Error updating personal channel notifications:", error);
              alert(error.message || "Could not update your channel notification preference.");
            }
          }}
          onTogglePrivacy={async () => {
            try {
              await channelService.updateChannel(channelContextMenu.channel.id, {
                is_private: !channelContextMenu.channel.is_private,
              });
              communityCache.clearCommunity(community.id);
              await loadChannels();
              setChannelContextMenu(null);
            } catch (error) {
              console.error("Error updating channel:", error);
            }
          }}
          onToggleMute={async () => {
            try {
              const updated = await channelService.updateChannel(channelContextMenu.channel.id, { notifications_muted: !channelContextMenu.channel.notifications_muted });
              const nextChannels = channels.map((channel) => channel.id === updated.id ? { ...channel, ...updated } : channel);
              setChannels(nextChannels);
              communityCache.setChannels(community.id, nextChannels);
              setChannelContextMenu(null);
            } catch (error) {
              console.error("Error updating channel notifications:", error);
            }
          }}
          onWipeChannel={async (channel) => {
            try {
              await communityMessageService.wipeChannel(channel.id);
              if (selectedChannel?.id === channel.id) {
                communityState.initMessages(channel.id, []);
                setMessages([]);
                await loadMessages();
              }
            } catch (error) {
              console.error("Error wiping channel messages:", error);
              alert(error.message || "Failed to wipe channel messages");
            }
          }}
          suspended={Boolean(channelDeleteConfirm)}
        />
      )}

      {channelDeleteConfirm && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", backdropFilter: "blur(4px)", zIndex: 100000, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }} onClick={(event) => { event.stopPropagation(); setChannelDeleteConfirm(null); }}>
          <div style={{ width: "min(380px, calc(100vw - 32px))", background: "#111", border: "1px solid rgba(239,68,68,0.24)", borderRadius: 18, padding: 20, boxShadow: "0 18px 50px rgba(0,0,0,0.7)" }} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: 23, marginBottom: 10, textAlign: "center" }}>🗑️</div>
            <div style={{ fontSize: 19, fontWeight: 800, color: "#fff", textAlign: "center", marginBottom: 8 }}>Delete #{channelDeleteConfirm.name}?</div>
            <div style={{ color: "#9ca3af", fontSize: 14, lineHeight: 1.65, textAlign: "center", marginBottom: 18 }}>This channel and its posts will be removed for the community. This action cannot be undone.</div>
            <div style={{ display: "flex", gap: 10 }}>
              <button onClick={() => setChannelDeleteConfirm(null)} style={{ flex: 1, borderRadius: 10, padding: "11px 12px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", color: "#e5e7eb", fontWeight: 700, cursor: "pointer" }}>Keep</button>
              <button onClick={async () => {
                try {
                  await channelService.deleteChannel(channelDeleteConfirm.id);
                  communityCache.clearCommunity(community.id);
                  await loadChannels();
                  if (selectedChannel?.id === channelDeleteConfirm.id) {
                    const remaining = channels.filter((ch) => ch.id !== channelDeleteConfirm.id);
                    if (remaining.length > 0) setSelectedChannel(remaining[0]);
                  }
                } catch (error) {
                  console.error("Error deleting channel:", error);
                  alert(error.message || "Failed to delete channel");
                } finally {
                  setChannelDeleteConfirm(null);
                  setChannelContextMenu(null);
                }
              }} style={{ flex: 1, borderRadius: 10, padding: "11px 12px", background: "linear-gradient(135deg, #ef4444, #dc2626)", border: "1px solid rgba(239,68,68,0.3)", color: "#fff", fontWeight: 800, cursor: "pointer" }}>Delete</button>
            </div>
          </div>
        </div>
      )}

      {showCreateChannel && (
        <CreateChannelModal
          initialCategory={createChannelCategory}
          onClose={() => setShowCreateChannel(false)}
          onCreate={async (channelData) => {
            try {
              const preparedChannel = await ensureChannelCategory(channelData);
              const created = await channelService.createChannel(preparedChannel, community.id);
              communityCache.clearCommunity(community.id);
              await loadChannels();
              setShowCreateChannel(false);
              if (channelData.is_private && created) {
                setPermsChannel(created);
                setShowChannelPerms(true);
              }
            } catch (error) {
              throw error;
            }
          }}
          communityId={community.id}
        />
      )}

      {showEditChannel && editingChannel && (
        <EditChannelModal
          channel={editingChannel}
          onClose={() => { setShowEditChannel(false); setEditingChannel(null); }}
          onRequestPermissions={(nextData) => applyChannelUpdate(editingChannel.id, nextData, true)}
          onManageAccess={() => { setShowEditChannel(false); setEditingChannel(null); setPermsChannel(editingChannel); setShowChannelPerms(true); }}
          onUpdate={async (channelData) => {
            try {
              await applyChannelUpdate(editingChannel.id, channelData, false);
              communityCache.clearCommunity(community.id);
              await loadChannels();
              setShowEditChannel(false);
              setEditingChannel(null);
            } catch (error) {
              throw error;
            }
          }}
        />
      )}

      {showChannelPerms && permsChannel && (
        <ChannelPermissionsModal
          channel={permsChannel}
          communityId={community.id}
          roles={roles}
          onClose={() => { setShowChannelPerms(false); setPermsChannel(null); }}
          onSave={loadChannels}
        />
      )}

      <style>{`
        .chat-tab { display: flex; flex-direction: row; height: 100%; width: 100%; position: relative; background: var(--bg); color: var(--text); overflow: hidden; }
        .chat-main { flex: 1; min-width: 0; height: 100%; display: flex; flex-direction: column; overflow: hidden; }
        .mobile-chat-header { display: none; }

        .channels-container {
          width: 232px; min-width: 232px; max-width: 232px; height: 100%; position: relative;
          background-color: #000;
          background-image: linear-gradient(rgba(156,255,0,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(156,255,0,0.035) 1px, transparent 1px), radial-gradient(ellipse at 50% 0%, rgba(156,255,0,0.045), transparent 62%);
          background-size: 32px 32px, 32px 32px, auto;
          border-right: 1px solid #2f3336; display: flex; flex-direction: column; flex-shrink: 0; overflow: hidden;
          box-shadow: inset -1px 0 0 rgba(255,255,255,0.03), 22px 0 40px -30px rgba(0,0,0,0.7);
        }

        .channels-header { display: flex; align-items: center; gap: 8px; padding: 14px 12px 12px; border-bottom: 1px solid #2f3336; background: #000; flex-shrink: 0; }
        .channels-header.has-manage { justify-content: space-between; }
        .channels-header.no-manage { justify-content: center; }

        .channels-plus-btn { width: 34px; height: 34px; border-radius: 12px; border: 1px solid rgba(156,255,0,0.22); background: linear-gradient(180deg, rgba(156,255,0,0.12), rgba(156,255,0,0.04)); color: var(--accent); display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; transition: all 0.2s ease; box-shadow: inset 0 1px 0 rgba(255,255,255,0.08), 0 8px 18px -12px rgba(156,255,0,0.5); }
        .channels-plus-btn:hover { background: linear-gradient(180deg, rgba(156,255,0,0.2), rgba(156,255,0,0.08)); border-color: rgba(156,255,0,0.38); transform: translateY(-1px); box-shadow: 0 10px 24px rgba(156,255,0,0.18); }
        .channels-plus-btn:active { transform: translateY(0) scale(0.96); }

        .channels-menu-btn { display: flex; align-items: center; gap: 6px; padding: 0 12px; height: 34px; border-radius: 12px; border: 1px solid rgba(156,255,0,0.18); background: linear-gradient(180deg, rgba(156,255,0,0.1), rgba(156,255,0,0.04)); color: var(--accent); font-size: calc((10px) + 1px); font-weight: 800; cursor: pointer; transition: all 0.2s ease; letter-spacing: 0.5px; text-transform: uppercase; box-shadow: inset 0 1px 0 rgba(255,255,255,0.08); }
        .channels-header.has-manage .channels-menu-btn { flex-shrink: 0; }
        .channels-menu-btn:hover { background: linear-gradient(180deg, rgba(156,255,0,0.18), rgba(156,255,0,0.1)); border-color: rgba(156,255,0,0.35); transform: translateY(-1px); box-shadow: 0 10px 24px rgba(156,255,0,0.18); }
        .channels-menu-btn:active { transform: translateY(0) scale(0.97); }

        .channels-list { flex: 1; min-width: 0; overflow-y: auto; overflow-x: hidden; padding: 12px 8px 12px; display: flex; flex-direction: column; gap: 4px; background: transparent; }
        .channels-list::-webkit-scrollbar { width: 4px; }
        .channels-list::-webkit-scrollbar-track { background: transparent; }
        .channels-list::-webkit-scrollbar-thumb { background: rgba(156,255,0,0.22); border-radius: 2px; }
        .channels-container .chb.active {
          background: #050805;
          border-color: rgba(156,255,0,.68);
          color: #f3ffe8;
          box-shadow: inset 3px 0 0 #9cff00, inset 0 1px 0 rgba(255,255,255,.07), 0 0 0 1px rgba(156,255,0,.12), 0 5px 14px rgba(0,0,0,.3);
          transform: none;
        }
        .channels-container .chb.active .chb-icon { color: #baff75; opacity: 1; }

        .channels-eyebrow { display: flex; align-items: center; gap: 6px; padding: 2px 8px 10px; font-size: calc((10px) + 1px); font-weight: 800; color: rgba(255,255,255,0.38); text-transform: uppercase; letter-spacing: 0.8px; }
        .channels-refresh-dot { width: 5px; height: 5px; border-radius: 50%; background: var(--accent); box-shadow: 0 0 8px var(--accent); animation: chRefreshPulse 1.1s ease-in-out infinite; }
        @keyframes chRefreshPulse { 0%,100%{opacity:.35} 50%{opacity:1} }

        .channels-skeleton { display: flex; flex-direction: column; gap: 8px; padding: 2px 4px; }
        .skel-item { height: 40px; border-radius: 11px; background: linear-gradient(90deg, rgba(255,255,255,0.03) 0%, rgba(255,255,255,0.07) 50%, rgba(255,255,255,0.03) 100%); background-size: 200% 100%; animation: skelShimmer 1.3s ease-in-out infinite; }
        @keyframes skelShimmer { 0%{background-position:200% 0} 100%{background-position:-200% 0} }

        .chat-msgs { flex: 1; min-width: 0; overflow-y: auto; overflow-x: hidden; position: relative; padding: 0 2px; box-sizing: border-box; background: #000; background-image: none; }
        .community-channel-empty-state { display: grid; min-height: 100%; place-items: center; padding: 24px; box-sizing: border-box; color: #a7b0a7; text-align: center; font-size: 13px; line-height: 1.6; }
        .chat-msgs > section { box-sizing: border-box; width: 100%; }
        .chat-msgs > .vp,
        .chat-msgs > .community-ticket-tool,
        .chat-msgs > .updates-panel,
        .chat-msgs > .official-links-panel,
        .chat-msgs > .community-tool-panel-post {
          box-sizing: border-box;
          width: min(calc(100% - 24px), 760px) !important;
          max-width: min(calc(100% - 24px), 760px) !important;
          margin: 12px auto !important;
        }
        .chat-msgs > .community-tool-panel-post .vp { padding: 16px; }
        .chat-msgs::-webkit-scrollbar { width: 5px; }
        .chat-msgs::-webkit-scrollbar-track { background: rgba(255,255,255,0.02); }
        .chat-msgs::-webkit-scrollbar-thumb { background: rgba(156,255,0,0.25); border-radius: 3px; }

        .chat-reaction-error{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 12px;background:rgba(127,29,29,.35);border-top:1px solid rgba(248,113,113,.25);color:#fecaca;font-size:calc((11px) + 1px)}
        .chat-reaction-error button{border:0;background:transparent;color:inherit;font-size:calc((16px) + 1px);cursor:pointer}
        .chat-input-area { position: relative; flex-shrink: 0; }

        .jump-btn { position: fixed; bottom: 80px; right: 18px; z-index: 5; width: 38px; height: 38px; border-radius: 50%; background: var(--panel-strong); border: 1.5px solid var(--accent-border-strong); color: var(--accent); cursor: pointer; display: flex; align-items: center; justify-content: center; box-shadow: 0 6px 16px rgba(0,0,0,0.4); transition: all 0.2s cubic-bezier(0.34, 1.56, 0.64, 1); }
        .jump-btn:hover { transform: scale(1.1) translateY(-2px); box-shadow: 0 8px 24px var(--accent-shadow); }
        .welcome-browse-footer { position: sticky; bottom: 8px; z-index: 6; display: flex; align-items: center; justify-content: center; gap: 8px; width: fit-content; max-width: calc(100% - 24px); margin: 12px auto 4px; padding: 7px 8px 7px 11px; border: 1px solid var(--accent-border); border-radius: 10px; background: color-mix(in srgb, var(--panel-strong) 92%, transparent); box-shadow: 0 8px 22px rgba(0,0,0,.25); backdrop-filter: blur(8px); }
        .welcome-browse-footer span { color: var(--text-secondary); font-size: calc((10px) + 1px); }
        .welcome-browse-footer button { padding: 6px 9px; border: 1px solid var(--accent-border); border-radius: 7px; background: var(--accent-bg); color: var(--accent); font: 700 10px inherit; cursor: pointer; }
        .welcome-browse-footer button:last-child { border-color: var(--surface-border); background: transparent; color: var(--text-secondary); }
        .welcome-browse-footer button:disabled { cursor: default; opacity: .45; }

        @media (max-width: 768px) {
          .chat-tab { flex-direction: column; height: 100%; min-height: 0; }
          .chat-main { width: 100%; height: 100%; flex: 1; }
          .mobile-chat-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; height: 52px; padding: 0 6px; border-bottom: 1px solid rgba(156,255,0,0.12); background: rgba(10, 12, 16, 0.96); z-index: 11; flex-shrink: 0; }
          .mobile-back-btn, .mobile-menu-btn { width: 36px; height: 36px; border-radius: 10px; border: 1px solid rgba(156,255,0,0.14); background: rgba(156,255,0,0.06); color: var(--accent); display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; transition: all 0.2s cubic-bezier(0.34, 1.56, 0.64, 1); }
          .mobile-back-btn:hover, .mobile-menu-btn:hover { background: rgba(156,255,0,0.12); border-color: rgba(156,255,0,0.2); transform: translateY(-1px); }
          .mobile-chat-title { flex: 1; text-align: center; font-size: calc((13px) + 1px); font-weight: 800; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; letter-spacing: 0.3px; }
          .channels-container { display: none; }
          .chat-msgs { padding-left: 2px; padding-right: 2px; }
          .chat-msgs > .msg-list-wrapper { padding-left: 4px; padding-right: 4px; }
          .chat-msgs > .vp,
          .chat-msgs > .community-ticket-tool,
          .chat-msgs > .updates-panel,
          .chat-msgs > .official-links-panel,
          .chat-msgs > .community-tool-panel-post {
            width: calc(100% - 16px) !important;
            max-width: calc(100% - 16px) !important;
            margin: 8px auto !important;
          }
          .chat-msgs > .community-tool-panel-post .vp { padding: 12px; }
          .jump-btn { bottom: 72px; right: 12px; width: 36px; height: 36px; }
        }
        .category-context-menu { position: fixed; z-index: 10001; width: 220px; padding: 7px; border: 1px solid rgba(156,255,0,.3); border-radius: 13px; background: linear-gradient(145deg,rgba(17,27,19,.99),rgba(8,13,11,.99)); box-shadow: 0 18px 50px rgba(0,0,0,.68),0 0 20px rgba(156,255,0,.08); }
        .category-menu-title{padding:7px 9px 8px;color:#789879;font-size:calc((9px) + 1px);font-weight:900;letter-spacing:.12em;text-transform:uppercase;border-bottom:1px solid rgba(255,255,255,.08)}
        .category-context-menu button { display:block; width:100%; margin-top:4px; padding:10px 9px; border:1px solid transparent; border-radius:8px; background:rgba(255,255,255,.035); color:#d8e7d8; text-align:left; font:700 11px inherit; cursor:pointer; }
        .category-context-menu button:hover { background:rgba(156,255,0,.12); border-color:rgba(156,255,0,.22); color:#cfff80; transform:translateX(2px) }
        .category-context-menu .category-menu-create{background:rgba(156,255,0,.1);color:#cfff80;border-color:rgba(156,255,0,.24)}
        .category-context-menu button:disabled { opacity:.4; cursor:not-allowed; }
      `}</style>
    </div>
  );
};

export default ChatTab;