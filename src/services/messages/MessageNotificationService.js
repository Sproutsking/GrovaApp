// ============================================================================
// src/services/messages/MessageNotificationService.js — v8 FULLY WIRED
// ============================================================================
// FIXES vs v7:
//  [M1]  _bridgeCallServiceEvents() correctly bridges callService bus events
//        to IncomingCallToast via callEventBus.
//  [M2]  sendCallInvite() delegates to callService._sendInviteToCallee().
//  [M3]  init() safe to re-call — guards with userId check.
//  [M4]  DM toast dedup uses 60s window keyed by message ID.
//  [M5]  No longer double-subscribes to push events from SW (handled by bridge).
//  [M6]  cleanup() fully tears down call bridge unsub.
//  [M7]  triggerCallPush() now delegates to pushService.sendPushToUser()
//        instead of calling supabase.functions.invoke() directly. The direct
//        invoke was bypassing pushService and double-nesting the data field,
//        producing { data: { data: { type } } } instead of { data: { type } }.
//        The SW saw type=undefined and never showed call notifications.
// ============================================================================

import { supabase } from "../config/supabase";
import callService from "./callService";
import pushService from "../notifications/pushService";
import dmMessageService from "./dmMessageService";
import conversationState from "./ConversationStateManager";
import { getDirectMessagePollPreview } from "./directMessagePoll";
import { getStatusReplyPreview } from "./statusReplyMessage";

const DM_VIBRATION_PATTERN = [120, 70, 120, 70, 280];

// ── Simple event buses ────────────────────────────────────────────────────────
class ToastBus {
  constructor() {
    this._listeners = new Map();
  }
  emit(event, data) {
    this._listeners.get(event)?.forEach((fn) => {
      try {
        fn(data);
      } catch {}
    });
  }
  on(event, fn) {
    if (!this._listeners.has(event)) this._listeners.set(event, new Set());
    this._listeners.get(event).add(fn);
    return () => this._listeners.get(event)?.delete(fn);
  }
}

export const messageToastBus = new ToastBus();
export const callEventBus = new ToastBus();

class MessageNotificationService {
  constructor() {
    this._userId = null;
    this._toastCallback = null;
    this._channels = new Map();
    this._activeConvId = null;
    this._seenMessageIds = new Set();
    this._initialized = false;
    this._callBridgeUnsub = null;
  }

  async init(userId, toastCallback) {
    // [M3] Safe re-init guard
    if (this._initialized && this._userId === userId) {
      this._toastCallback = toastCallback;
      return;
    }
    if (this._initialized) this.cleanup();

    this._userId = userId;
    this._toastCallback = toastCallback;
    this._initialized = true;

    this._subscribeToMessages();
    this._bridgeCallServiceEvents();
    console.log("[MsgNotif] v8 init:", userId);
  }

  setActiveConversation(convId) {
    this._activeConvId = convId;
  }
  clearActiveConversation() {
    this._activeConvId = null;
  }

  // [M1] Bridge callService → callEventBus → IncomingCallToast
  _bridgeCallServiceEvents() {
    if (this._callBridgeUnsub) {
      this._callBridgeUnsub();
      this._callBridgeUnsub = null;
    }

    this._callBridgeUnsub = callService.on("incoming_call", (callInfo) => {
      console.log("[MsgNotif] Bridging incoming_call:", callInfo?.callId);
      callEventBus.emit("incoming_call", callInfo);
      try {
        window.dispatchEvent(
          new CustomEvent("nova:incoming_call", { detail: callInfo }),
        );
      } catch {}
    });
  }

  // [M4] DM toast with 60s dedup window
  triggerDmToast(data) {
    if (this._activeConvId && this._activeConvId === data.conversationId)
      return;

    const notificationId = data.notificationId
      || (data.messageId ? `dm_${data.messageId}` : null);
    const key = notificationId || data.messageId || data.id;
    if (key && this._seenMessageIds.has(key)) return;
    if (key) {
      this._seenMessageIds.add(key);
      setTimeout(() => this._seenMessageIds.delete(key), 60_000);
    }

    if (
      typeof navigator !== "undefined" &&
      typeof navigator.vibrate === "function" &&
      typeof document !== "undefined" &&
      document.visibilityState === "visible" &&
      typeof document.hasFocus === "function" &&
      document.hasFocus()
    ) {
      navigator.vibrate(DM_VIBRATION_PATTERN);
    }

    const message = data.message || data.content || "";
    const toast = {
      id: key || `toast_${Date.now()}`,
      conversationId: data.conversationId,
      senderId: data.senderId,
      currentUserId: this._userId,
      senderName: data.senderName || "Someone",
      senderAvatar: data.senderAvatar || null,
      senderAvatarId: data.senderAvatarId || null,
      message: getStatusReplyPreview(message)
        || getDirectMessagePollPreview(message)
        || message,
      messageType: data.messageType || "text",
      duration: 5000,
    };

    messageToastBus.emit("show_message_toast", toast);
    this._toastCallback?.({
      id: toast.id,
      type: "dm",
      title: data.senderName || "New message",
      message: toast.message,
      currentUserId: this._userId,
      conversationId: data.conversationId,
      senderId: data.senderId,
      senderName: data.senderName,
      senderAvatarId: data.senderAvatarId,
      data: {
        ...data,
        messageId: data.messageId || notificationId || key,
        notificationId,
      },
    });
  }

  handleDmPush(payload) {
    const data = payload?.data || {};
    const conversationId = data.conversation_id || data.entity_id;
    const senderId = data.actor_user_id || data.sender_id;
    if (!conversationId || !senderId) return;

    this.triggerDmToast({
      notificationId: data.notification_id
        || (data.message_id ? `dm_${data.message_id}` : null),
      messageId: data.message_id || null,
      conversationId,
      senderId,
      senderName: data.sender_name || data.senderName || payload.title || "Someone",
      senderAvatarId: data.sender_avatar_id || data.caller_avatar_id || null,
      message: payload.body || data.message || "",
      messageType: data.media_type || "text",
    });
  }

  // [M2] Delegate call invite to callService
  async sendCallInvite({
    callId,
    calleeId,
    callerName,
    callerAvatarId,
    callType,
    groupName,
    participantCount,
  }) {
    if (!calleeId) return false;
    try {
      await callService._sendInviteToCallee({
        callId,
        calleeId,
        callType: callType || "audio",
        groupName: groupName || null,
        participantCount: participantCount || 0,
      });
      return true;
    } catch (e) {
      console.warn("[MsgNotif] sendCallInvite failed:", e?.message || e);
      return false;
    }
  }

  _subscribeToMessages() {
    if (!this._userId) return;

    const ch = supabase
      .channel(`mns_msgs:${this._userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
        },
        async (payload) => {
          const msg = payload.new;
          if (!msg || msg.sender_id === this._userId) return;
          const convId = msg.conversation_id;
          if (!convId) return;

          dmMessageService.acknowledgeDelivered(msg.id).catch((error) => {
            console.error("[MsgNotif] Could not acknowledge delivered message:", error);
          });

          if (this._activeConvId === convId) return;

          try {
            const [convRes, profRes] = await Promise.all([
              supabase
                .from("conversations")
                .select("user1_id,user2_id")
                .eq("id", convId)
                .single(),
              supabase
                .from("profiles")
                .select("id,full_name,avatar_id")
                .eq("id", msg.sender_id)
                .single(),
            ]);

            const conv = convRes.data;
            const sender = profRes.data;
            if (!conv) return;
            if (
              conv.user1_id !== this._userId &&
              conv.user2_id !== this._userId
            )
              return;

            const knownConversation = conversationState.getConversation(convId);
            if (knownConversation && !conversationState.isActive(convId)) {
              const alreadyReceived = conversationState
                .getMessages(convId)
                .some((message) => message.id === msg.id);
              if (!alreadyReceived) {
                conversationState.addMessage(convId, { ...msg, _realtime: true });
                conversationState.incrementUnread(convId, msg.sender_id);
              }
            }

            this.triggerDmToast({
              messageId: msg.id,
              conversationId: convId,
              senderId: msg.sender_id,
              senderName: sender?.full_name || "Someone",
              senderAvatarId: sender?.avatar_id || null,
              message: msg.content,
              messageType: msg.media_type || "text",
            });
          } catch (e) {
            console.warn("[MsgNotif] toast error:", e);
          }
        },
      )
      .subscribe();

    this._channels.set("messages", ch);
  }

  // [M7] FIXED: delegates to pushService.sendPushToUser() instead of
  // calling supabase.functions.invoke() directly.
  // The old direct invoke sent { data: { type, call_id } } at the top level
  // AND inside metadata, causing the edge fn to double-nest it into
  // payload.data.data.type — the SW always saw type=undefined.
  async triggerCallPush({
    calleeId,
    callerName,
    callType = "audio",
    groupName = null,
    callId,
  }) {
    if (!calleeId || !this._userId) return;
    try {
      await pushService.sendPushToUser({
        recipientUserId: calleeId,
        actorUserId: this._userId,
        type: "incoming_call",
        entityId: callId || null,
        title: `${callerName || "Someone"} is calling`,
        message: groupName
          ? `Group ${callType === "video" ? "video" : "voice"} call`
          : `Incoming ${callType === "video" ? "video" : "voice"} call`,
        metadata: {
          url: "/messages",
          call_id: callId,
          caller_name: callerName,
          call_type: callType,
          group_name: groupName || null,
          notification_id: `call_${callId}`,
        },
      });
    } catch (e) {
      console.warn("[MsgNotif] call push:", e?.message || e);
    }
  }

  // [M6] Full teardown
  cleanup() {
    this._channels.forEach((ch) => {
      try {
        supabase.removeChannel(ch);
      } catch {}
    });
    this._channels.clear();

    if (this._callBridgeUnsub) {
      this._callBridgeUnsub();
      this._callBridgeUnsub = null;
    }

    this._userId = null;
    this._initialized = false;
    this._toastCallback = null;
    this._activeConvId = null;
    this._seenMessageIds.clear();
  }
}

export default new MessageNotificationService();
