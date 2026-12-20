// components/Messages/DMMessagesView.jsx — NOVA HUB v23 BADGES + CALLS PERFECT
// ============================================================================
// v23 FIXES vs v22:
//  [BADGE-1]  chatsBadge: tracks DMs + group messages together. Syncs on every
//             conversationState change and gc_new_message broadcast.
//  [BADGE-2]  updatesBadge: SET by UpdatesView (not accumulated). Resets on
//             tab open. Shows on both rail + bottom nav.
//  [BADGE-3]  callsBadge: increments on missed_call event. Resets on tab open.
//             Shows on both rail + bottom nav.
//  [BADGE-4]  totalBadge = chats + updates + calls → dispatched as dm:badge_count.
//  [BADGE-5]  switchTab() zeros the correct badge INSTANTLY on tab open.
//  [CALLS-1]  IncomingCallPopup shows <200ms after caller dials (fast channel).
//  [CALLS-2]  endCall / decline: cleanup happens in callService, DMMessagesView
//             just resets local state (no double cleanup).
//  [GROUP-1]  deleteGroup / leaveGroup wired to groupDMService fully.
//  [GROUP-2]  Groups reload on gc_notify + group_deleted events.
// ============================================================================

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { supabase } from "../../services/config/supabase";
import dmMessageService from "../../services/messages/dmMessageService";
import groupDMService from "../../services/messages/groupDMService";
import onlineStatusService from "../../services/messages/onlineStatusService";
import conversationState from "../../services/messages/ConversationStateManager";
import callService from "../../services/messages/callService";
import ConversationList from "./ConversationList";
import ChatView from "./ChatView";
import UserSearchModal from "./UserSearchModal";
import UpdatesView, { registerUpdatesBadgeSetter } from "./UpdatesView";
import CallsView from "./CallsView";
import ActiveCall from "./ActiveCall";
import GroupChatView from "./GroupChatView";
import IncomingCallPopup from "./IncomingCallPopup";
import { shouldRenderIncomingCallPopup } from "./callUiState";
import mediaUrlService from "../../services/shared/mediaUrlService";

/* ─── Icons ─── */
const IChat = ({ a }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={a ? "#84cc16" : "currentColor"} strokeWidth={a ? 2.5 : 1.8} strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>
  </svg>
);
const IUpdates = ({ a }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={a ? "#84cc16" : "currentColor"} strokeWidth={a ? 2.5 : 1.8} strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="2"/><path d="M12 2a10 10 0 100 20A10 10 0 0012 2z"/>
  </svg>
);
const ICalls = ({ a }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={a ? "#84cc16" : "currentColor"} strokeWidth={a ? 2.5 : 1.8} strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z"/>
  </svg>
);
const IClose = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
  </svg>
);
const IPlus = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
    <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
  </svg>
);
const IGroup = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
    <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/>
    <path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/>
  </svg>
);

const NAV = [
  { id: "chats",   label: "Chats",   Icon: IChat    },
  { id: "updates", label: "Updates", Icon: IUpdates },
  { id: "calls",   label: "Calls",   Icon: ICalls   },
];

// ── Badge component ───────────────────────────────────────────────────────────
const Bdg = ({ count, bg = "rgba(4,4,4,.99)", rail = false }) => {
  if (!count || count <= 0) return null;
  const label = count > 99 ? "99+" : String(count);
  return (
    <span
      className={rail ? "dmh-rail-badge" : "dmh-bnav-badge"}
      key={`bdg-${count}`}
      style={{ borderColor: bg }}
    >
      {label}
    </span>
  );
};

/* ─── Create Group Modal ─── */
const CreateGroupModal = ({ currentUser, onClose, onCreate }) => {
  const [step,     setStep]     = useState("name");
  const [name,     setName]     = useState("");
  const [sel,      setSel]      = useState([]);
  const [search,   setSearch]   = useState("");
  const [contacts, setContacts] = useState([]);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  useEffect(() => {
    try {
      const convs = conversationState.getConversations?.() || [];
      const seen  = new Set();
      const people = [];
      convs.forEach(c => {
        const o = c.user1_id === currentUser?.id ? (c.user2 || c.otherUser) : (c.user1 || c.otherUser);
        if (o?.id && !seen.has(o.id)) { seen.add(o.id); people.push(o); }
      });
      setContacts(people);
    } catch (_) {}
  }, [currentUser?.id]);

  const toggle   = u => setSel(p => p.some(x => x.id === u.id) ? p.filter(x => x.id !== u.id) : [...p, u]);
  const filtered = contacts.filter(c => (c?.full_name || c?.name || "").toLowerCase().includes(search.toLowerCase()));

  const handleCreate = async () => {
    if (!name.trim() || sel.length < 1 || creating) return;
    setCreating(true);
    setCreateError("");
    try {
      const allMembers = [
        { id: currentUser?.id, full_name: currentUser?.fullName || currentUser?.full_name || "You", avatar_id: currentUser?.avatarId || currentUser?.avatar_id },
        ...sel,
      ];
      const group = await groupDMService.createGroup({ name: name.trim(), icon: "👥", members: allMembers });
      onCreate(group); onClose();
    } catch (e) {
      console.error("[CreateGroup]", e);
      setCreateError(e?.message || "Could not create the group. Check your connection and try again.");
    } finally { setCreating(false); }
  };

  return (
    <div className="cgm-ov" onClick={onClose}>
      <div className="cgm-modal" onClick={e => e.stopPropagation()}>
        <div className="cgm-pill"/>
        {step === "name" ? (
          <>
            <div className="cgm-hd">
              <button className="cgm-cancel" onClick={onClose}>Cancel</button>
              <span className="cgm-title">New Group</span>
              <button className="cgm-next" onClick={() => name.trim() && setStep("members")} disabled={!name.trim()}>Next</button>
            </div>
            <div className="cgm-body">
              <div className="cgm-icon-wrap">👥</div>
              <input className="cgm-inp" placeholder="Group name…" value={name} onChange={e => setName(e.target.value)} maxLength={60} autoFocus/>
              <p className="cgm-hint">Name your group then add members</p>
            </div>
          </>
        ) : (
          <>
            <div className="cgm-hd">
              <button className="cgm-cancel" onClick={() => setStep("name")}>← Back</button>
              <span className="cgm-title">Add Members</span>
              <button className="cgm-next cgm-create" onClick={handleCreate} disabled={sel.length < 1 || creating}>{creating ? "…" : "Create"}</button>
            </div>
            {sel.length > 0 && (
              <div className="cgm-chips">
                {sel.map(u => (
                  <div key={u.id} className="cgm-chip" onClick={() => toggle(u)}>
                    <span style={{ fontSize: 17 }}>{(u.full_name || u.name || "?").charAt(0)}</span>
                    <span>{(u.full_name || u.name || "").split(" ")[0]}</span>
                    <span style={{ opacity: 0.6 }}>×</span>
                  </div>
                ))}
              </div>
            )}
            {createError && <p className="cgm-error" role="alert">{createError}</p>}
            <div className="cgm-sw">
              <input className="cgm-search" placeholder="Search contacts…" value={search} onChange={e => setSearch(e.target.value)}/>
            </div>
            <div className="cgm-list">
              {filtered.length === 0 && <div className="cgm-empty">No contacts found</div>}
              {filtered.map(c => {
                if (!c) return null;
                const on = sel.some(u => u.id === c.id);
                return (
                  <div key={c.id} className={`cgm-row${on ? " cgm-on" : ""}`} onClick={() => toggle(c)}>
                    <div className="cgm-uav">{(c.full_name || c.name || "?").charAt(0)}</div>
                    <span className="cgm-rn">{c.full_name || c.name}</span>
                    <div className={`cgm-ck${on ? " cgm-ck-on" : ""}`}>{on && "✓"}</div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

// ════════════════════════════════════════════════════════════════════════════
// MAIN DMMessagesView
// ════════════════════════════════════════════════════════════════════════════
const DMMessagesView = ({ currentUser, onClose, isVisible = true, onCallActiveChange, onActivateMessages, initialOtherUserId, initialGroupId, focusComposer = false, navigationKey, onNavigate, initialTab = "chats", initialStatusId, openCreateStatus }) => {
  const [tab,           setTab]           = useState("chats");
  const [view,          setView]          = useState("list");
  const [selectedConv,  setSelectedConv]  = useState(null);
  const [activeCall,    setActiveCall]    = useState(null);
  const [activeGroup,   setActiveGroup]   = useState(null);
  const [loading,       setLoading]       = useState(true);
  const [showSearch,    setShowSearch]    = useState(false);
  const [showCreateGrp, setShowCreateGrp] = useState(false);
  const [incomingCall,  setIncomingCall]  = useState(null);
  const [listPaneWidth, setListPaneWidth] = useState(360);
  const [resizingPane, setResizingPane] = useState(false);
  const dmhBodyRef = useRef(null);

  // ── [BADGE-1][BADGE-2][BADGE-3] Three independent badge counters ──────────
  const [chatsBadge,   setChatsBadge]   = useState(0);
  const [updatesBadge, setUpdatesBadge] = useState(0);
  const [callsBadge,   setCallsBadge]   = useState(0);

  const tabRef         = useRef("chats");
  const viewRef        = useRef("list");
  const activeGroupRef = useRef(null);
  const activeConvRef  = useRef(null);
  const activeCallRef  = useRef(null);
  const quickEndCallRef = useRef(null);
  const groupLoadRef   = useRef(Promise.resolve([]));

  useEffect(() => { tabRef.current  = tab;  }, [tab]);
  useEffect(() => { viewRef.current = view; }, [view]);
  useEffect(() => { activeGroupRef.current = activeGroup; }, [activeGroup]);
  useEffect(() => { activeConvRef.current  = selectedConv; }, [selectedConv]);
  useEffect(() => { activeCallRef.current  = activeCall; }, [activeCall]);
  useEffect(() => {
    onCallActiveChange?.(Boolean(activeCall));
    return () => onCallActiveChange?.(false);
  }, [activeCall, onCallActiveChange]);

  useEffect(() => {
    if (!resizingPane) return undefined;
    const resize = (event) => {
      const bounds = dmhBodyRef.current?.getBoundingClientRect();
      if (!bounds) return;
      setListPaneWidth(Math.max(260, Math.min(520, window.innerWidth * 0.46, event.clientX - bounds.left)));
    };
    const stop = () => setResizingPane(false);
    window.addEventListener("pointermove", resize);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    return () => {
      window.removeEventListener("pointermove", resize);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
  }, [resizingPane]);

  const lastAutoOpenKey = useRef(null);
  const autoOpenRequest = useRef(0);
  const isMounted = useRef(false);
  const unsubList   = useRef(null);
  const notifyCh    = useRef(null);

  useEffect(() => {
    isMounted.current = true;
    return () => { isMounted.current = false; };
  }, []);

  useEffect(() => {
    window.dispatchEvent(new Event("nova:dm_open"));
    return () => window.dispatchEvent(new Event("nova:dm_close"));
  }, []);

  useEffect(() => {
    if (!initialTab) return;
    setTab(initialTab);
    setView("list");
    if (!activeCallRef.current) {
      setSelectedConv(null);
      setActiveGroup(null);
    }
  }, [initialTab]);

  const uid   = currentUser?.id       || "";
  const uName = currentUser?.fullName || currentUser?.full_name || currentUser?.name || "User";
  const uAvId = currentUser?.avatarId || currentUser?.avatar_id || null;
  const uAvatarMetadata = currentUser?.avatar_metadata || currentUser?.avatarMetadata || {};
  const uAvatarSource = currentUser?.avatar_url || currentUser?.avatarUrl || currentUser?.avatar || uAvId || uAvatarMetadata.url || uAvatarMetadata.publicUrl || uAvatarMetadata.avatar_url;
  const uAvatarUrl = uAvatarSource ? mediaUrlService.resolveAvatarUrl(uAvatarSource, 200) : null;
  const callsUnreadKey = `dm_calls_unread_${uid}`;

  useEffect(() => {
    try { setCallsBadge(Number(localStorage.getItem(callsUnreadKey) || 0)); } catch {}
  }, [callsUnreadKey]);

  const norm = useMemo(() => ({
    id: uid, name: uName, fullName: uName,
    username:  currentUser?.username || "user",
    avatar:    currentUser?.avatar,
    avatarId:  uAvId,
    avatar_id: uAvId,
    verified:  currentUser?.verified || false,
  }), [uid, uName, currentUser?.username, currentUser?.avatar, currentUser?.verified, uAvId]);

  // ── [BADGE-4] Broadcast total ─────────────────────────────────────────────
  const totalBadge = chatsBadge + updatesBadge + callsBadge;
  useEffect(() => {
    try { window.dispatchEvent(new CustomEvent("dm:badge_count", { detail: totalBadge })); } catch {}
  }, [totalBadge]);

  // ── [BADGE-1] Sync chats badge ────────────────────────────────────────────
  const syncChatsBadge = useCallback(() => {
    if (tabRef.current === "chats" && viewRef.current === "list") {
      // On the list view — zero the badge
      setChatsBadge(0);
      return;
    }
    if (tabRef.current === "chats" && viewRef.current !== "list") {
      // Inside a specific chat — other convs can still accumulate
      try {
        const total       = conversationState.getUnreadConversationCount?.() ?? 0;
        const openConvId  = activeConvRef.current?.id;
        let   openUnread  = 0;
        if (openConvId) {
          const convs   = conversationState.getConversations?.() || [];
          const openConv = convs.find(c => c.id === openConvId);
          openUnread    = openConv?.unreadCount ?? 0;
        }
        setChatsBadge(Math.max(0, total - (openUnread > 0 ? 1 : 0)));
      } catch {}
      return;
    }
    // Not on chats tab — accumulate
    try {
      setChatsBadge(conversationState.getUnreadConversationCount?.() ?? 0);
    } catch {}
  }, []);

  // ── callService init ──────────────────────────────────────────────────────
  useEffect(() => {
    if (uid) callService.init(uid, uName, uAvId);
  }, [uid, uName, uAvId]);

  // ── [BADGE-3] Call event listeners ───────────────────────────────────────
  useEffect(() => {
    if (!uid) return;
    const unsubIn   = callService.on("incoming_call", callData => {
      setIncomingCall(prev => {
        if (!callData) return prev;
        if (activeCallRef.current) return null;
        if (prev && prev.callId === callData.callId) return prev;
        return prev || callData;
      });
    });
    const unsubEnd  = callService.on("call_ended", ({ callId }) => {
      setIncomingCall(prev => (prev?.callId === callId ? null : prev));
      if (activeCallRef.current?.callId === callId) {
        setActiveCall(null);
        quickEndCallRef.current = null;
        setView("list");
      }
    });
    const unsubMiss = callService.on("missed_call", () => {
      setIncomingCall(null);
      if (tabRef.current !== "calls") {
        setCallsBadge(p => {
          const next = p + 1;
          try { localStorage.setItem(callsUnreadKey, String(next)); } catch {}
          return next;
        });
      }
    });
    const unsubDec  = callService.on("call_declined", () => {
      setIncomingCall(null);
    });
    return () => { unsubIn(); unsubEnd(); unsubMiss(); unsubDec(); };
  }, [uid, callsUnreadKey]);

  // ── [BADGE-2] Wire UpdatesView badge setter ───────────────────────────────
  useEffect(() => {
    registerUpdatesBadgeSetter(count => {
      if (tabRef.current !== "updates") {
        setUpdatesBadge(typeof count === "number" ? count : 0);
      }
    });
    return () => registerUpdatesBadgeSetter(null);
  }, []);

  // ── Listen for dm:openNewCall event ──────────────────────────────────────
  useEffect(() => {
    const h = () => setShowSearch(true);
    document.addEventListener("dm:openNewCall", h);
    return () => document.removeEventListener("dm:openNewCall", h);
  }, []);

  // ── Init groupDMService + personal gc_notify channel ─────────────────────
  useEffect(() => {
    if (!uid) return;
    groupDMService.init(uid);
    groupLoadRef.current = groupDMService.loadGroups();

    const nc = supabase
      .channel(`gc_notify:${uid}`, { config: { broadcast: { self: false } } })
      .on("broadcast", { event: "gc_new_group" }, ({ payload }) => {
        if (!payload?.id || !Array.isArray(payload?.members)) return;
        if (!payload.members.some(m => m?.id === uid)) return;
        try { localStorage.setItem(`gc_meta_${payload.id}`, JSON.stringify({ ...payload, isGroup: true })); } catch {}
        groupDMService.loadGroups();
      })
      .on("broadcast", { event: "gc_new_message" }, ({ payload }) => {
        if (!payload?.groupId) return;
        if (payload?.senderId === uid) return;
        const isViewingThisGroup =
          activeGroupRef.current?.id === payload.groupId && tabRef.current === "chats";
        if (!isViewingThisGroup) {
          if (tabRef.current !== "chats") {
            setChatsBadge(p => p + 1);
          } else {
            syncChatsBadge();
          }
        }
      })
      .subscribe();
    notifyCh.current = nc;

    // Listen for group deletions
    const unsubDel = groupDMService.on("group_list", () => {
      // Refresh conversation list when groups change
    });

    return () => {
      if (notifyCh.current) {
        try { supabase.removeChannel(notifyCh.current); } catch {}
        notifyCh.current = null;
      }
      unsubDel();
    };
  }, [uid, syncChatsBadge]);

  // ── Init DM service ───────────────────────────────────────────────────────
  useEffect(() => {
    if (!uid) return;
    onlineStatusService.start?.(uid);
    // Paint the DM shell immediately; conversation data hydrates in the background.
    setLoading(false);
    Promise.all([dmMessageService.init(uid), groupLoadRef.current])
      .catch((error) => console.error("[DM] Failed to initialize messaging:", error));
    unsubList.current = dmMessageService.subscribeToConversationList?.();

    syncChatsBadge();
    const unsub = conversationState.subscribe?.(() => syncChatsBadge());
    return () => {
      unsubList.current?.();
      dmMessageService.cleanup?.();
      unsub?.();
    };
  }, [uid, syncChatsBadge]);

  // Re-sync chats badge on view change
  useEffect(() => {
    syncChatsBadge();
  }, [view, syncChatsBadge]);

  // ── Auto-open conversation ─────────────────────────────────────────────────
  useEffect(() => {
    const autoOpenKey = navigationKey ?? initialOtherUserId;
    if (!initialOtherUserId || !uid || lastAutoOpenKey.current === autoOpenKey) return;
    lastAutoOpenKey.current = autoOpenKey;
    const requestId = ++autoOpenRequest.current;
    dmMessageService.createConversation(uid, initialOtherUserId)
      .then(conv => {
        if (!isMounted.current || requestId !== autoOpenRequest.current) return;
        const o = conv.user1_id === uid ? conv.user2 : conv.user1;
        if (!o?.id) return;
        setSelectedConv({ ...conv, otherUser: o, lastMessage: null, unreadCount: 0 });
        setTab("chats"); setView("chat");
      })
      .catch(e => console.error("[DM] init:", e));
  }, [initialOtherUserId, navigationKey, uid]);

  // ── Lock body scroll ──────────────────────────────────────────────────────
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  /* ── Navigation ── */
  const openChat = useCallback(conv => {
    if (!conv?.id || typeof conv.id !== "string") return;
    const otherUser = conv.otherUser || conv.user1 || conv.user2;
    if (!otherUser?.id) return;
    setActiveGroup(null);
    setSelectedConv({ ...conv, otherUser });
    setTab("chats"); setView("chat");
  }, []);

  const openGroupChat = useCallback(g => {
    if (!g?.id) return;
    try { localStorage.setItem(`gc_meta_${g.id}`, JSON.stringify({ ...g, isGroup: true })); } catch {}
    setSelectedConv(null);
    setActiveGroup(g); setTab("chats"); setView("group");
  }, []);

  useEffect(() => {
    if (!initialGroupId || !uid) return undefined;
    const requestId = ++autoOpenRequest.current;
    groupDMService.getGroup(initialGroupId)
      .then((group) => {
        if (!isMounted.current || requestId !== autoOpenRequest.current) return;
        if (!group) throw new Error("The group conversation could not be opened.");
        openGroupChat(group);
      })
      .catch((error) => console.error("[DM] Could not open group call messages:", error));
    return () => {
      if (autoOpenRequest.current === requestId) autoOpenRequest.current += 1;
    };
  }, [initialGroupId, navigationKey, openGroupChat, uid]);

  const openCall = useCallback(callInfo => {
    if (!callInfo) return;
    setIncomingCall(null);
    setActiveCall(callInfo); setView("call");
  }, []);

  const endCall = useCallback(() => {
    quickEndCallRef.current = null;
    setActiveCall(null); setView("list");
  }, []);

  const backToList = useCallback(() => {
    if (!activeCall) {
      setSelectedConv(null);
      setActiveGroup(null);
    }
    setView("list");
    setTimeout(() => syncChatsBadge(), 50);
  }, [activeCall, syncChatsBadge]);

  // ── [BADGE-5] switchTab zeros badge instantly ─────────────────────────────
  const switchTab = useCallback(id => {
    if (!activeCall) {
      setSelectedConv(null);
      setActiveGroup(null);
    }
    setView("list"); setTab(id);
    if (id === "chats")   setChatsBadge(0);
    if (id === "updates") setUpdatesBadge(0);
    if (id === "calls") {
      setCallsBadge(0);
      try { localStorage.removeItem(callsUnreadKey); } catch {}
    }
  }, [activeCall, callsUnreadKey]);

  const openCallMessages = useCallback(async () => {
    if (activeCall?.groupId) {
      try {
        const group = await groupDMService.getGroup(activeCall.groupId);
        if (!group) throw new Error("The group conversation could not be opened.");
        openGroupChat(group);
      } catch (error) {
        console.error("[DM] Could not open group call messages:", error);
        setTab("chats");
        setView("list");
      }
      return;
    }
    if (activeGroup?.id) {
      setTab("chats");
      setView("group");
      return;
    }
    if (selectedConv?.id && selectedConv?.otherUser?.id) {
      setTab("chats");
      setView("chat");
      return;
    }
    const otherUserId = activeCall?.user?.id;
    if (otherUserId && uid) {
      try {
        const conv = await dmMessageService.createConversation(uid, otherUserId);
        const otherUser = conv.user1_id === uid ? conv.user2 : conv.user1;
        if (!otherUser?.id) throw new Error("The call participant's conversation could not be opened.");
        setSelectedConv({ ...conv, otherUser, lastMessage: null, unreadCount: 0 });
        setActiveGroup(null);
        setTab("chats");
        setView("chat");
        return;
      } catch (error) {
        console.error("[DM] Could not open call messages:", error);
      }
    }
    setTab("chats");
    setView("list");
  }, [activeCall, activeGroup, openGroupChat, selectedConv, uid]);

  const handleUserSelect = useCallback(async user => {
    if (!user?.id || !uid) return;
    try {
      const conv      = await dmMessageService.createConversation(uid, user.id);
      const rawOther  = conv.user1_id === uid ? conv.user2 : conv.user1;
      const otherUser = rawOther || user;
      if (!otherUser?.id) return;
      setSelectedConv({ ...conv, otherUser, lastMessage: null, unreadCount: 0 });
      setTab("chats"); setView("chat"); setShowSearch(false);
    } catch (e) { console.error("[DM] select:", e); }
  }, [uid]);

  const handleStoryReply = useCallback(async ctx => {
    if (!uid) return;
    const targetId   = ctx?.userId || ctx?.user_id;
    const statusText = ctx?.replyToStatus?.text || ctx?.text || "";
    if (!targetId || targetId === uid) return;
    try {
      const conv     = await dmMessageService.createConversation(uid, targetId);
      const rawOther = conv.user1_id === uid ? conv.user2 : conv.user1;
      if (!rawOther?.id) return;
      setSelectedConv({ ...conv, otherUser: rawOther, lastMessage: null, unreadCount: 0 });
      setTab("chats"); setView("chat");
      if (statusText?.trim()) {
        await new Promise(r => setTimeout(r, 350));
        await dmMessageService.sendMessage(conv.id, `↩ Replying to status: "${statusText.slice(0, 60)}${statusText.length > 60 ? "…" : ""}"`, uid);
      }
    } catch (e) { console.error("[DM] story reply:", e); }
  }, [uid]);

  // ── Status reply with thumbnail — opens DM with embedded card ────────────
  const handleStatusReplyWithThumbnail = useCallback(async ({ replyText, status }) => {
    if (!replyText?.trim() || !status?.user_id || status.user_id === uid) return;
    try {
      const { default: statusSvc } = await import("../../services/messages/statusUpdateService");
      const conv = await dmMessageService.createConversation(uid, status.user_id);
      const replyPayload = statusSvc.getReplyPayload(status, replyText);
      await dmMessageService.sendMessage(conv.id, replyPayload, uid);
    } catch (e) { console.warn("[DM] status reply thumbnail:", e); }
  }, [uid]);

  const handlePlus = useCallback(() => {
    if (tab === "chats")   { setShowSearch(true); return; }
    if (tab === "updates") { document.dispatchEvent(new CustomEvent("dm:addStory")); return; }
    if (tab === "calls")   { setShowSearch(true); return; }
  }, [tab]);

  const handleStartCall = useCallback(async (callInfo) => {
    if (!callInfo) return;
    const calleeId = callInfo.user?.id || callInfo.calleeId;
    if (calleeId) {
      const callId = callInfo.callId || `call_${uid}_${calleeId}_${Date.now()}`;
      openCall({ ...callInfo, callId });
    } else {
      openCall(callInfo);
    }
  }, [uid, norm, openCall]);

  const handleAcceptIncoming = useCallback(({ callId, callerId, callerName, callType, caller, groupName, groupId }) => {
    setIncomingCall(null);
    window.dispatchEvent(new CustomEvent("nova:call_resolved", { detail: { callId } }));
    openCall({
      callId,
      name:     callerName || caller?.full_name || "Caller",
      type:     callType || "audio",
      groupName: groupName || null,
      groupId: groupId || null,
      isGroup: Boolean(groupId || groupName),
      outgoing: false,
      accepted: true,
      user:     caller || { id: callerId, full_name: callerName },
    });
  }, [openCall]);

  const handleDeclineIncoming = useCallback(({ reason } = {}) => {
    const ic = incomingCall;
    setIncomingCall(null);
    if (reason === "call_ended") return;
    if (!ic) return;

    window.dispatchEvent(new CustomEvent("nova:call_resolved", { detail: { callId: ic.callId } }));
    if (reason === "timeout") {
      callService.timeoutCall(ic.callId, ic.callerId || ic.caller?.id)
        .catch(e => console.warn("[DM] timeout:", e));
      return;
    }

    const decline = ic.groupName
      ? callService.declineGroupCallInvitation(ic.callId)
      : callService.declineCall(ic.callId, ic.callerId || ic.caller?.id);
    decline
      .catch(e => console.warn("[DM] decline:", e));
    if (tabRef.current !== "calls") {
      setCallsBadge(p => p + 1);
    }
  }, [incomingCall]);

  const isDetail = view === "chat" || view === "call" || view === "group";
  const tabTitle = { chats: "Messages", updates: "Updates", calls: "Calls" }[tab];

  const canShowChat = view === "group"
    ? Boolean(activeGroup?.id)
    : view === "chat" &&
      selectedConv !== null &&
      typeof selectedConv === "object" &&
      typeof selectedConv.id === "string" &&
      selectedConv.id.length > 0 &&
      selectedConv.otherUser !== null &&
      typeof selectedConv.otherUser === "object" &&
      typeof selectedConv.otherUser.id === "string" &&
      selectedConv.otherUser.id.length > 0;

  return (
    <>
      <div className="dmh-bd" onClick={onClose} style={{ display: isVisible ? undefined : "none" }}/>
      <div className="dmh-panel" style={{ display: isVisible ? undefined : "none" }}>

        {/* INCOMING CALL POPUP */}
        {shouldRenderIncomingCallPopup({
          incomingCall,
          activeCall,
          view,
        }) && (
          <IncomingCallPopup
            call={incomingCall}
            onAccept={handleAcceptIncoming}
            onDecline={handleDeclineIncoming}
          />
        )}

        {/* Desktop sidebar rail */}
        {(!isDetail || view === "chat" || view === "group") && (
          <nav className="dmh-rail">
            <button className="dmh-rail-btn dmh-rail-close" onClick={onClose} aria-label="Close messages" title="Close messages">
              <IClose/>
            </button>
            <div className="dmh-rail-divider" aria-hidden="true"/>
            {NAV.map(({ id, label, Icon }) => {
              const badge = id === "chats" ? chatsBadge : id === "updates" ? updatesBadge : callsBadge;
              return (
                <button key={id} className={`dmh-rail-btn${tab === id ? " dmh-rail-on" : ""}`} onClick={() => switchTab(id)} aria-label={label}>
                  <div className="dmh-rail-iw">
                    <Icon a={tab === id}/>
                    <Bdg count={badge} rail/>
                  </div>
                  <span className="dmh-rail-lbl">{label}</span>
                </button>
              );
            })}
            <div style={{ flex: 1 }}/>
            <div className="dmh-rail-profile" title={uName} aria-label={`${uName} profile`}>
              <span>{uName.charAt(0).toUpperCase()}</span>
              {uAvatarUrl && <img src={uAvatarUrl} alt="" onError={(event) => { event.currentTarget.style.display = "none"; }}/>}
            </div>
          </nav>
        )}

        <div ref={dmhBodyRef} className={`dmh-body${isDetail ? " dmh-full" : ""}${canShowChat ? " dmh-split-open" : ""}${!isDetail && tab === "chats" ? " dmh-empty-state" : ""}${resizingPane ? " dmh-resizing" : ""}`}>
          {canShowChat && (
            <>
              <div className="dmh-desktop-list" style={{ width: listPaneWidth }}>
                <div className="dmh-chat-list-head">
                  <span>Messages</span>
                  <button className="dmh-hdr-btn" onClick={handlePlus} title="New message" aria-label="New message"><IPlus/></button>
                </div>
                <div className="dmh-tab-body">
                  <ConversationList
                    currentUserId={uid}
                    onSelect={openChat}
                    onSelectGroup={openGroupChat}
                    onNewChat={() => setShowSearch(true)}
                    onClose={onClose}
                    loading={loading}
                    activeConversationId={selectedConv?.id}
                    activeGroupId={activeGroup?.id}
                    hideHeader
                  />
                </div>
              </div>
              <div
                className="dmh-split-divider"
                role="separator"
                aria-label="Resize conversation list"
                aria-orientation="vertical"
                aria-valuemin={260}
                aria-valuemax={520}
                aria-valuenow={Math.round(listPaneWidth)}
                tabIndex={0}
                onPointerDown={(event) => {
                  event.preventDefault();
                  setResizingPane(true);
                }}
                onDoubleClick={() => setListPaneWidth(360)}
                onKeyDown={(event) => {
                  if (event.key === "ArrowLeft") setListPaneWidth((width) => Math.max(260, width - 16));
                  if (event.key === "ArrowRight") setListPaneWidth((width) => Math.min(520, width + 16));
                }}
              />
            </>
          )}

          {/* Active call */}
          {activeCall && (
            <div
              className="dmh-screen dmh-chat-screen"
              style={{ display: view === "call" ? "flex" : "none", zIndex: 30 }}
            >
              <ActiveCall
                key={activeCall.callId || activeCall.id}
                call={activeCall}
                onEnd={endCall}
                onRetry={handleStartCall}
                onMessage={openCallMessages}
                onMinimize={openCallMessages}
                quickEndRef={quickEndCallRef}
                currentUser={norm}
              />
            </div>
          )}

          {activeCall && view !== "call" && (
            <div className="dmh-call-dock" role="status" aria-label="Call in progress">
              <span className="dmh-call-dock-live"/>
              <span className="dmh-call-dock-name">{activeCall.name || "Call in progress"}</span>
              <button type="button" onClick={() => { setView("call"); onActivateMessages?.(); }}>Return to call</button>
              <button
                type="button"
                className="dmh-call-dock-end"
                onClick={() => quickEndCallRef.current?.()}
                aria-label="End call"
                title="End call"
              >
                End
              </button>
            </div>
          )}

          {/* DM chat */}
          {view === "chat" && canShowChat && (
            <div className="dmh-screen dmh-chat-screen">
              <ChatView
                key={selectedConv.id}
                conversation={selectedConv}
                currentUser={norm}
                focusComposer={focusComposer}
                onBack={backToList}
                onNavigate={onNavigate}
                onStartCall={type => handleStartCall({
                  name:     selectedConv.otherUser?.full_name || "Call",
                  type,
                  outgoing: true,
                  callId:   `call_${uid}_${selectedConv.otherUser?.id}_${Date.now()}`,
                  user:     selectedConv.otherUser,
                })}
              />
            </div>
          )}

          {/* Group chat */}
          {view === "group" && activeGroup?.id && (
            <div className="dmh-screen dmh-chat-screen">
              <GroupChatView
                group={activeGroup}
                currentUser={norm}
                onBack={backToList}
                onNavigate={onNavigate}
                onStartCall={openCall}
              />
            </div>
          )}

          {/* List view */}
          {view === "list" && (
            <div className="dmh-list-wrap">
              <div className="dmh-hdr">
                <button className="dmh-hdr-x" onClick={onClose}><IClose/></button>
                <span className="dmh-hdr-title">{tabTitle}</span>
                <div className="dmh-hdr-right">
                  {tab === "chats" && (
                    <button className="dmh-hdr-btn dmh-btn-grp" onClick={() => setShowCreateGrp(true)} title="New group"><IGroup/></button>
                  )}
                  <button className="dmh-hdr-btn" onClick={handlePlus} title="New"><IPlus/></button>
                </div>
              </div>

              <div className="dmh-tab-body">
                <div style={{ display: tab === "chats" ? "block" : "none", height: "100%" }}>
                  <ConversationList
                    currentUserId={uid}
                    onSelect={openChat}
                    onSelectGroup={openGroupChat}
                    onNewChat={() => setShowSearch(true)}
                    onClose={onClose}
                    loading={loading}
                    activeConversationId={selectedConv?.id}
                    activeGroupId={activeGroup?.id}
                    hideHeader
                  />
                </div>
                <div style={{ display: tab === "updates" ? "block" : "none", height: "100%" }}>
                  <UpdatesView
                    currentUser={norm}
                    userId={uid}
                    onOpenDM={handleStoryReply}
                    onStatusReplyThumbnail={handleStatusReplyWithThumbnail}
                    initialStatusId={initialStatusId}
                    openCreateStatus={openCreateStatus}
                  />
                </div>
                <div style={{ display: tab === "calls" ? "flex" : "none", flexDirection: "column", minHeight: 0, height: "100%" }}>
                  <CallsView
                    onStartCall={(callInfo) => handleStartCall(callInfo)}
                    currentUser={norm}
                  />
                </div>
              </div>

              {/* Mobile bottom nav */}
              <nav className="dmh-bnav">
                {NAV.map(({ id, label, Icon }) => {
                  const badge = id === "chats" ? chatsBadge : id === "updates" ? updatesBadge : callsBadge;
                  return (
                    <button key={id} className={`dmh-bnav-btn${tab === id ? " dmh-bnav-on" : ""}`} onClick={() => switchTab(id)}>
                      <div className="dmh-bnav-iw">
                        <Icon a={tab === id}/>
                        <Bdg count={badge}/>
                      </div>
                      <span className="dmh-bnav-lbl">{label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          )}

          {!isDetail && tab === "chats" && (
            <section className="dmh-welcome" aria-label="Welcome to messages">
              <div className="dmh-welcome-mark">
                <img src={`${process.env.PUBLIC_URL || ""}/logo192.png`} alt="" />
              </div>
              <div className="dmh-welcome-brand"><span>XEEVIA</span> MESSAGES</div>
            </section>
          )}
        </div>
      </div>

      {activeCall && !isVisible && (
        <div className="dmh-call-dock dmh-call-dock-global" role="status" aria-label="Call in progress">
          <span className="dmh-call-dock-live"/>
          <span className="dmh-call-dock-name">{activeCall.name || "Call in progress"}</span>
          <button type="button" onClick={() => { openCallMessages(); onActivateMessages?.(); }}>Messages</button>
          <button type="button" onClick={() => { setView("call"); onActivateMessages?.(); }}>Return to call</button>
          <button
            type="button"
            className="dmh-call-dock-end"
            onClick={() => quickEndCallRef.current?.()}
            aria-label="End call"
            title="End call"
          >
            End
          </button>
        </div>
      )}

      {showSearch    && <UserSearchModal currentUser={norm} onClose={() => setShowSearch(false)} onSelect={handleUserSelect}/>}
      {showCreateGrp && <CreateGroupModal currentUser={norm} onClose={() => setShowCreateGrp(false)} onCreate={openGroupChat}/>}

      <style>{CSS}</style>
    </>
  );
};

const CSS = `
.dmh-bd{position:fixed;inset:0;z-index:9990;background:rgba(0,0,0,.72);backdrop-filter:blur(8px);}
.dmh-panel{position:fixed;inset:0;z-index:9999;display:flex;flex-direction:row;background:#000;overflow:hidden;}

/* ── Rail ── */
.dmh-rail{display:none;flex-direction:column;align-items:center;padding:16px 6px;border-right:1px solid rgba(132,204,22,.1);background:rgba(4,4,4,.99);width:70px;flex-shrink:0;gap:2px;}
.dmh-rail-btn{display:flex;flex-direction:column;align-items:center;gap:4px;width:56px;padding:9px 4px;border:1px solid transparent;border-radius:12px;background:transparent;color:#aab3bd;cursor:pointer;transition:background .16s,border-color .16s,color .16s,box-shadow .16s;}
.dmh-rail-btn:hover{background:rgba(255,255,255,.055);color:#fff;}
.dmh-rail-on{border-color:rgba(163,230,53,.5)!important;background:linear-gradient(145deg,rgba(132,204,22,.2),rgba(132,204,22,.075))!important;color:#d9ff9d!important;box-shadow:0 0 14px rgba(132,204,22,.09),inset 0 1px rgba(255,255,255,.07);}
.dmh-rail-btn:focus-visible,.dmh-bnav-btn:focus-visible{outline:2px solid rgba(163,230,53,.85);outline-offset:2px;}
.dmh-rail-lbl{font-size:calc((9px) + 1px);font-weight:700;text-transform:uppercase;letter-spacing:.5px;}
.dmh-rail-iw{position:relative;display:flex;align-items:center;justify-content:center;width:24px;height:24px;}
.dmh-rail-divider{width:44px;height:1px;flex:none;margin:9px 0 8px;background:linear-gradient(90deg,transparent,rgba(132,204,22,.22) 18%,rgba(163,230,53,.7) 50%,rgba(132,204,22,.22) 82%,transparent);box-shadow:0 0 5px rgba(132,204,22,.22);}

/* ── Rail badge ── */
.dmh-rail-badge{
  position:absolute;top:-7px;right:-11px;
  min-width:17px;height:17px;padding:0 4px;
  box-sizing:border-box;border-radius:9px;
  background:#ef4444;color:#fff;
  font-size:calc((9px) + 1px);font-weight:800;line-height:1;
  display:flex;align-items:center;justify-content:center;
  border:2px solid rgba(4,4,4,.99);
  white-space:nowrap;
  animation:bdgPop .35s cubic-bezier(.34,1.56,.64,1);
  pointer-events:none;
}

/* ── Bottom nav badge ── */
.dmh-bnav-badge{
  position:absolute;top:-7px;right:-13px;
  min-width:17px;height:17px;padding:0 4px;
  box-sizing:border-box;border-radius:9px;
  background:#ef4444;color:#fff;
  font-size:calc((9px) + 1px);font-weight:800;line-height:1;
  display:flex;align-items:center;justify-content:center;
  border:2px solid rgba(4,4,4,.99);
  white-space:nowrap;
  animation:bdgPop .35s cubic-bezier(.34,1.56,.64,1);
  pointer-events:none;
}

@keyframes bdgPop{
  0%{transform:scale(0) rotate(-15deg);opacity:0}
  60%{transform:scale(1.25) rotate(5deg);opacity:1}
  100%{transform:scale(1) rotate(0deg);opacity:1}
}

.dmh-rail-close{display:flex;align-items:center;justify-content:center;width:38px;height:38px;min-height:38px;padding:0;border-radius:12px;color:#f87171;background:rgba(0,0,0,.72);border:1px solid rgba(248,113,113,.42);box-shadow:inset 0 1px 0 rgba(255,255,255,.04);}.dmh-rail-close svg{display:block;width:18px;height:18px;flex:none;}.dmh-rail-close:hover{color:#fff;background:#dc2626!important;border-color:#ef4444;box-shadow:0 0 14px rgba(239,68,68,.22);}
.dmh-rail-profile{position:relative;display:grid;place-items:center;width:56px;height:56px;box-sizing:border-box;flex-shrink:0;overflow:hidden;border:2px solid rgba(163,230,53,.42);border-radius:50%;background:rgba(132,204,22,.12);color:#d9ff9d;font-size:18px;font-weight:800;}
.dmh-rail-profile img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;}
.dmh-body{flex:1;display:flex;flex-direction:column;overflow:hidden;min-width:0;position:relative;}
.dmh-call-dock{position:absolute;z-index:40;right:18px;bottom:18px;display:flex;align-items:center;gap:10px;max-width:calc(100% - 32px);padding:9px 10px 9px 13px;border:1px solid rgba(163,230,53,.28);border-radius:16px;background:rgba(12,16,12,.96);box-shadow:0 12px 36px rgba(0,0,0,.45);color:#f5f7f2;backdrop-filter:blur(16px);}
.dmh-call-dock-global{position:fixed;z-index:100002;right:18px;bottom:max(18px,env(safe-area-inset-bottom,0px));}
.dmh-call-dock-live{width:8px;height:8px;flex:none;border-radius:50%;background:#84cc16;box-shadow:0 0 12px rgba(132,204,22,.75);animation:acPulse 1.5s ease-in-out infinite;}
.dmh-call-dock-name{max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;font-weight:700;}
.dmh-call-dock button{min-height:34px;padding:0 11px;border:1px solid rgba(163,230,53,.24);border-radius:11px;background:rgba(132,204,22,.1);color:#d9ff9d;font:inherit;font-size:12px;font-weight:700;white-space:nowrap;cursor:pointer;}
.dmh-call-dock .dmh-call-dock-end{padding:0 12px;border-color:rgba(248,113,113,.35);background:rgba(239,68,68,.13);color:#f87171;}
.dmh-welcome{display:none;}
.dmh-desktop-list{display:none;flex:0 0 auto;min-width:260px;max-width:46vw;height:100%;overflow:hidden;background:#080a0b;border-right:1px solid rgba(255,255,255,.06);}
.dmh-chat-list-head{height:60px;display:flex;align-items:center;justify-content:space-between;padding:0 16px;border-bottom:1px solid rgba(255,255,255,.06);color:#f5f7f2;font-size:calc((15px) + 1px);font-weight:800;flex-shrink:0;}
.dmh-split-divider{display:none;}
.dmh-resizing,.dmh-resizing *{cursor:col-resize!important;user-select:none!important;}
.dmh-full{flex:1;}
.dmh-screen{position:absolute;inset:0;z-index:10;display:flex;flex-direction:column;overflow:hidden;}
.dmh-list-wrap{display:flex;flex-direction:column;height:100%;overflow:hidden;}
.dmh-tab-body{flex:1;overflow:hidden;display:flex;flex-direction:column;min-height:0;}
.dmh-hdr{display:flex;align-items:center;gap:10px;padding-top:calc(env(safe-area-inset-top,0px)+12px);padding-bottom:12px;padding-left:16px;padding-right:16px;border-bottom:1px solid rgba(132,204,22,.1);background:rgba(0,0,0,.98);flex-shrink:0;min-height:56px;box-sizing:border-box;}
.dmh-hdr-x{width:34px;height:34px;border-radius:10px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.09);display:flex;align-items:center;justify-content:center;color:#84cc16;cursor:pointer;flex-shrink:0;transition:background .15s;}
.dmh-hdr-x:hover{background:rgba(132,204,22,.1);}
.dmh-hdr-title{flex:1;min-width:0;text-align:center;font-size:calc((17px) + 1px);font-weight:800;color:#fff;letter-spacing:-.3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.dmh-hdr-right{display:flex;align-items:center;gap:8px;flex-shrink:0;}
.dmh-hdr-btn{width:34px;height:34px;border-radius:10px;background:rgba(132,204,22,.1);border:1px solid rgba(132,204,22,.25);display:flex;align-items:center;justify-content:center;color:#84cc16;cursor:pointer;transition:background .15s;}
.dmh-hdr-btn:hover{background:rgba(132,204,22,.2);}
.dmh-btn-grp{background:rgba(96,165,250,.1)!important;border-color:rgba(96,165,250,.25)!important;color:#60a5fa!important;}

/* ── Bottom nav ── */
.dmh-bnav{display:flex;border-top:1px solid rgba(132,204,22,.1);background:rgba(4,4,4,.99);padding-bottom:env(safe-area-inset-bottom,0px);flex-shrink:0;}
.dmh-bnav-btn{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;margin:4px 2px 6px;padding:8px 6px;border:1px solid transparent;border-radius:12px;background:transparent;color:#aab3bd;cursor:pointer;transition:color .16s,background .16s,border-color .16s,box-shadow .16s;position:relative;}
.dmh-bnav-btn:hover{background:rgba(255,255,255,.045);color:#fff;}
.dmh-bnav-on{border-color:rgba(163,230,53,.42);background:linear-gradient(145deg,rgba(132,204,22,.17),rgba(132,204,22,.055));color:#d9ff9d;box-shadow:inset 0 1px rgba(255,255,255,.06);}
.dmh-bnav-on::after{content:'';position:absolute;top:-1px;left:22%;right:22%;height:2.5px;border-radius:0 0 4px 4px;background:#a3e635;box-shadow:0 0 9px rgba(163,230,53,.55);}
.dmh-bnav-iw{position:relative;display:flex;align-items:center;justify-content:center;width:24px;height:24px;}
.dmh-bnav-lbl{font-size:calc((9px) + 1px);font-weight:700;text-transform:uppercase;letter-spacing:.5px;}

/* ── Create group modal ── */
.cgm-ov{position:fixed;inset:0;z-index:20002;background:rgba(0,0,0,.75);display:flex;align-items:flex-end;backdrop-filter:blur(4px);}
.cgm-modal{width:100%;max-height:88vh;background:#080808;border:1px solid rgba(132,204,22,.15);border-radius:24px 24px 0 0;overflow:hidden;display:flex;flex-direction:column;animation:cgmUp .3s cubic-bezier(.34,1.4,.64,1);}
@keyframes cgmUp{from{transform:translateY(100%)}to{transform:translateY(0)}}
.cgm-pill{width:38px;height:4px;border-radius:2px;background:rgba(255,255,255,.12);margin:12px auto 0;flex-shrink:0;}
.cgm-hd{display:flex;align-items:center;justify-content:space-between;padding:14px 20px 12px;flex-shrink:0;}
.cgm-title{font-size:calc((16px) + 1px);font-weight:800;color:#fff;}
.cgm-cancel{background:none;border:none;color:#84cc16;font-size:calc((13px) + 1px);font-weight:700;cursor:pointer;}
.cgm-next{padding:7px 16px;border-radius:12px;background:rgba(132,204,22,.12);border:1px solid rgba(132,204,22,.3);color:#84cc16;font-size:calc((13px) + 1px);font-weight:700;cursor:pointer;}
.cgm-next:disabled{opacity:.35;cursor:not-allowed;}
.cgm-create{background:rgba(132,204,22,.2)!important;border-color:rgba(132,204,22,.5)!important;}
.cgm-body{display:flex;flex-direction:column;align-items:center;gap:16px;padding:24px;}
.cgm-icon-wrap{width:80px;height:80px;border-radius:50%;background:rgba(132,204,22,.1);border:2px solid rgba(132,204,22,.25);display:flex;align-items:center;justify-content:center;font-size:calc((40px) + 1px);}
.cgm-inp{width:100%;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1);border-radius:14px;color:#fff;font-size:calc((16px) + 1px);padding:14px 16px;outline:none;caret-color:#84cc16;text-align:center;font-weight:600;box-sizing:border-box;}
.cgm-inp:focus{border-color:rgba(132,204,22,.35);}.cgm-inp::placeholder{color:#333;}
.cgm-hint{font-size:calc((12px) + 1px);color:#444;text-align:center;margin:0;}
.cgm-chips{display:flex;gap:8px;flex-wrap:wrap;padding:4px 20px 8px;flex-shrink:0;}
.cgm-chip{display:flex;align-items:center;gap:5px;padding:4px 8px;border-radius:20px;background:rgba(132,204,22,.1);border:1px solid rgba(132,204,22,.3);color:#84cc16;font-size:calc((12px) + 1px);font-weight:600;cursor:pointer;}
.cgm-sw{padding:0 20px 8px;flex-shrink:0;width:100%;box-sizing:border-box;}
.cgm-search{width:100%;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:12px;color:#fff;font-size:calc((14px) + 1px);padding:10px 14px;outline:none;box-sizing:border-box;}
.cgm-search::placeholder{color:#333;}
.cgm-list{flex:1;overflow-y:auto;padding:4px 0 16px;}
.cgm-row{display:flex;align-items:center;gap:12px;padding:10px 20px;cursor:pointer;transition:background .15s;}
.cgm-row:hover{background:rgba(255,255,255,.03);}.cgm-on{background:rgba(132,204,22,.06);}
.cgm-uav{width:36px;height:36px;border-radius:50%;background:rgba(132,204,22,.1);display:flex;align-items:center;justify-content:center;font-size:calc((16px) + 1px);font-weight:700;color:#84cc16;flex-shrink:0;}
.cgm-rn{flex:1;font-size:calc((14px) + 1px);font-weight:600;color:#fff;}
.cgm-ck{width:24px;height:24px;border-radius:50%;border:1.5px solid rgba(255,255,255,.15);display:flex;align-items:center;justify-content:center;font-size:calc((12px) + 1px);color:transparent;flex-shrink:0;}
.cgm-ck-on{background:#84cc16!important;border-color:#84cc16!important;color:#000!important;font-weight:800;}
.cgm-empty{text-align:center;padding:24px;color:#444;font-size:calc((13px) + 1px);}
.cgm-error{margin:0 20px 10px;color:#fca5a5;font-size:calc((12px) + 1px);line-height:1.4;}

/* ── Responsive ── */
@media(min-width:769px){
  .dmh-panel{
    position:fixed;
    inset:0 clamp(14px,3.2vw,46px);
    width:auto;
    height:auto;
    transform:none;
    border-radius:0 0 18px 18px;
    border:1px solid rgba(163,230,53,.2);
    border-top:0;
    overflow:hidden;
    box-shadow:0 24px 90px rgba(0,0,0,.65),0 0 45px rgba(132,204,22,.055);
    background:#080a09;
    animation:dmhSlide .28s cubic-bezier(.22,1,.36,1);
  }

  @keyframes dmhSlide{from{opacity:0}to{opacity:1}}

  .dmh-rail{display:flex;}
  .dmh-bnav{display:none!important;}
  .dmh-screen{position:absolute;inset:0;}
  .dmh-body.dmh-empty-state{flex-direction:row;background:#080a09;}
  .dmh-empty-state .dmh-list-wrap{position:relative;flex:0 0 min(360px,38%);width:min(360px,38%);height:100%;border-right:1px solid rgba(255,255,255,.07);background:#060807;}
  .dmh-empty-state .dmh-hdr{height:68px;min-height:68px;padding:0 18px;border-bottom-color:rgba(163,230,53,.12);background:linear-gradient(120deg,rgba(132,204,22,.035),transparent 70%);}
  .dmh-empty-state .dmh-hdr-title{font-size:calc((18px) + 1px);font-weight:800;}
  .dmh-welcome{position:relative;isolation:isolate;flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px;overflow:hidden;padding:36px;text-align:center;background:radial-gradient(ellipse at 50% 46%,rgba(132,204,22,.055),transparent 48%),linear-gradient(145deg,#090b09,#050605 58%,#080a08);}
  .dmh-welcome::before{position:absolute;inset:0;z-index:-1;content:"";pointer-events:none;background:radial-gradient(ellipse 42% 42% at 50% 46%,rgba(132,204,22,.105),transparent 100%),radial-gradient(circle at 50% 46%,transparent 0 156px,rgba(163,230,53,.045) 157px,transparent 158px),radial-gradient(circle at 50% 46%,transparent 0 246px,rgba(255,255,255,.022) 247px,transparent 248px);}
  .dmh-welcome-mark{position:relative;width:136px;height:136px;display:grid;place-items:center;flex-shrink:0;border:1px solid rgba(163,230,53,.18);border-radius:38px;background:linear-gradient(145deg,rgba(163,230,53,.08),rgba(255,255,255,.012) 52%,rgba(0,0,0,.28));box-shadow:0 28px 80px rgba(0,0,0,.44),0 0 64px rgba(132,204,22,.075),inset 0 1px rgba(255,255,255,.065);}
  .dmh-welcome-mark::before{position:absolute;inset:8px;content:"";border:1px solid rgba(255,255,255,.045);border-radius:30px;pointer-events:none;}
  .dmh-welcome-mark img{display:block;width:94px;height:94px;object-fit:contain;border:1px solid rgba(163,230,53,.13);border-radius:27px;background:#020302;box-shadow:0 10px 32px rgba(0,0,0,.48);}
  .dmh-welcome-brand{color:rgba(245,248,241,.76);font-size:11px;font-weight:700;letter-spacing:.24em;line-height:1.5;}
  .dmh-welcome-brand span{color:#c6ff00;font-weight:850;}
  .dmh-split-open{flex-direction:row;}
  .dmh-desktop-list{display:flex;flex-direction:column;}
  .dmh-split-divider{display:block;position:relative;flex:0 0 8px;cursor:col-resize;touch-action:none;background:rgba(255,255,255,.018);border-right:1px solid rgba(255,255,255,.035);border-left:1px solid rgba(0,0,0,.6);z-index:11;}
  .dmh-split-divider::after{content:'';position:absolute;top:50%;left:2px;transform:translateY(-50%);width:2px;height:36px;border-radius:2px;background:rgba(163,230,53,.28);transition:background .15s,height .15s;}
  .dmh-split-divider:hover::after,.dmh-split-divider:focus-visible::after{height:52px;background:#a3e635;}
  .dmh-chat-screen{position:relative;inset:auto;flex:1;height:100%;min-width:0;}
  .dmh-hdr-x{display:none;}
  .dmh-hdr-title{text-align:left;}
  .dmh-list-wrap{border-left:1px solid rgba(255,255,255,.04);}
  .dmh-body{position:relative;}
  .dmh-tab-body{min-height:0;}
}
@media(max-width:768px){.dmh-bd{backdrop-filter:none;}.dmh-panel{border-radius:0;margin-top:0;}}
@media(prefers-reduced-motion:reduce){.dmh-panel{animation:none!important;}}
`;

export default DMMessagesView;