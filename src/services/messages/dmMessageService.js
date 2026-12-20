// ============================================================================
// src/services/messages/dmMessageService.js — v9 WITH PUSH FIXED
// ============================================================================
// CHANGES vs v8:
//   [PUSH-1] _triggerDmPush() now passes actorUserId: senderId correctly.
//            Without this, the edge function's self-notification guard could
//            misfire — recipient_user_id matched actor_user_id=null for social
//            types, and some pushes were silently blocked.
//   [PUSH-2] _triggerDmPush() passes metadata flat (no nested `data` key).
//            pushService.sendPushToUser() handles the correct shape.
//   All v8 realtime fixes preserved exactly.
// ============================================================================

import { supabase } from "../config/supabase";
import conversationState from "./ConversationStateManager";
import pushService from "../notifications/pushService";
import uploadService from "../upload/uploadService";
import { validateMessageAttachments } from "./attachmentPolicy";
import messageDeletionService from "./messageDeletionService";
import { getDirectMessagePollPreview } from "./directMessagePoll";

class DMMessageService {
  constructor() {
    this.conversationChannels = new Map();
    this.channelReady = new Map();
    this.listChannel = null;
    this.conversationCallbacks = new Map();
    this.userId = null;
    this.pendingMessages = new Map();
    this.pendingBroadcasts = new Map();
    this._seenBroadcastIds = new Set();
  }

  async init(userId) {
    if (this.userId && this.userId !== userId) conversationState.reset();
    this.userId = userId;
    await this.loadConversations();
  }

  // ── Safe broadcast helper ─────────────────────────────────────────────────
  _sendBroadcast(channel, event, payload) {
    const conversationId = payload?.conversation_id || payload?.conversationId;
    const channelKey =
      channel?.topic || (conversationId ? `conversation:${conversationId}` : null);
    if (!channelKey) return;

    const activeChannel =
      channel || this.conversationChannels.get(channelKey);
    if (!activeChannel || !this.channelReady.get(channelKey)) {
      const queue = this.pendingBroadcasts.get(channelKey) || [];
      const now = Date.now();
      const recent = queue.filter((item) => item.expiresAt > now);
      recent.push({ event, payload, expiresAt: now + 30_000 });
      this.pendingBroadcasts.set(channelKey, recent.slice(-100));
      return;
    }

    activeChannel.send({ type: "broadcast", event, payload }).catch((err) => {
      console.warn("[DM] broadcast warn:", err?.message || err);
    });
  }

  _flushPendingBroadcasts(channelKey) {
    const channel = this.conversationChannels.get(channelKey);
    if (!channel || !this.channelReady.get(channelKey)) return;

    const pending = this.pendingBroadcasts.get(channelKey) || [];
    this.pendingBroadcasts.delete(channelKey);
    const now = Date.now();
    pending
      .filter((item) => item.expiresAt > now)
      .forEach(({ event, payload }) => this._sendBroadcast(channel, event, payload));
  }

  // =========================================================================
  // CONVERSATIONS
  // =========================================================================

  async loadConversations() {
    try {
      let hiddenSince = new Map();
      const { data: hiddenRows, error: hiddenError } = await supabase
        .from("hidden_conversations")
        .select("conversation_id, hidden_at")
        .eq("user_id", this.userId);
      if (!hiddenError) hiddenSince = new Map((hiddenRows || []).map((row) => [row.conversation_id, row.hidden_at]));

      const { data, error } = await supabase
        .from("conversations")
        .select(
          `
          *,
          user1:profiles!conversations_user1_id_fkey(id, full_name, username, avatar_id, verified, subscription_tier, boost_selections),
          user2:profiles!conversations_user2_id_fkey(id, full_name, username, avatar_id, verified, subscription_tier, boost_selections)
        `,
        )
        .or(`user1_id.eq.${this.userId},user2_id.eq.${this.userId}`)
        .order("last_message_at", { ascending: false });

      if (error) throw error;

      const enriched = await Promise.all(
        (data || []).map(async (conv) => {
          const otherUser =
            conv.user1_id === this.userId ? conv.user2 : conv.user1;
          const hiddenAt = hiddenSince.get(conv.id);
          let messagesQuery = supabase
            .from("messages")
            .select("*")
            .eq("conversation_id", conv.id)
            .order("created_at", { ascending: false })
            .limit(1);
          if (hiddenAt) messagesQuery = messagesQuery.gt("created_at", hiddenAt);
          const [{ data: lastMsg }, { data: unreadData }] = await Promise.all([
            messagesQuery.maybeSingle(),
            supabase.rpc("get_conversation_unread_count", {
              p_conversation_id: conv.id,
              p_user_id: this.userId,
            }),
          ]);
          if (hiddenAt && !lastMsg) return null;
          return {
            ...conv,
            otherUser,
            lastMessage: lastMsg,
            unreadCount: unreadData || 0,
            hiddenAt: hiddenAt || null,
          };
        }),
      );

      const visible = enriched.filter(Boolean);
      const visibleIds = new Set(visible.map((conversation) => conversation.id));
      const createdDuringLoad = conversationState.getConversations()
        .filter((conversation) => !visibleIds.has(conversation.id));
      conversationState.initConversations([...visible, ...createdDuringLoad]);
      return visible;
    } catch (error) {
      console.error("❌ [DM] Load conversations error:", error);
      return [];
    }
  }

  async createConversation(user1Id, user2Id) {
    try {
      const cached = conversationState.getConversations().find((conversation) => (
        (conversation.user1_id === user1Id && conversation.user2_id === user2Id)
        || (conversation.user1_id === user2Id && conversation.user2_id === user1Id)
      ));
      if (cached) return cached;

      const findConversation = () => supabase
        .from("conversations")
        .select(
          `
          *,
          user1:profiles!conversations_user1_id_fkey(*),
          user2:profiles!conversations_user2_id_fkey(*)
        `,
        )
        .or(
          `and(user1_id.eq.${user1Id},user2_id.eq.${user2Id}),` +
            `and(user1_id.eq.${user2Id},user2_id.eq.${user1Id})`,
        )
        .maybeSingle();
      const { data: existing, error: lookupError } = await findConversation();
      if (lookupError) throw lookupError;

      if (existing) return this._cacheConversation(existing, user1Id);

      const { data: newConv, error } = await supabase
        .from("conversations")
        .insert({ user1_id: user1Id, user2_id: user2Id })
        .select(
          `
          *,
          user1:profiles!conversations_user1_id_fkey(*),
          user2:profiles!conversations_user2_id_fkey(*)
        `,
        )
        .single();

      if (error?.code === "23505") {
        const { data: racedConversation, error: racedLookupError } = await findConversation();
        if (racedLookupError) throw racedLookupError;
        if (racedConversation) return this._cacheConversation(racedConversation, user1Id);
      }
      if (error) throw error;
      if (!newConv?.id) throw new Error("The conversation was not created. Please try again.");
      return this._cacheConversation(newConv, user1Id);
    } catch (error) {
      console.error("❌ [DM] Create conversation error:", error);
      throw error;
    }
  }

  _cacheConversation(conversation, userId) {
    const otherUser = conversation.user1_id === userId ? conversation.user2 : conversation.user1;
    return conversationState.upsertConversation({
      ...conversation,
      otherUser: otherUser || conversation.otherUser || null,
      lastMessage: conversation.lastMessage || null,
      unreadCount: conversation.unreadCount || 0,
    });
  }

  async isUserBlocked(userId, otherUserId) {
    const { data, error } = await supabase.from("user_blocks")
      .select("blocked_id").eq("blocker_id", userId).eq("blocked_id", otherUserId).maybeSingle();
    if (error) throw error;
    return Boolean(data);
  }

  async blockUser(userId, otherUserId) {
    const { error } = await supabase.from("user_blocks").upsert(
      { blocker_id: userId, blocked_id: otherUserId }, { onConflict: "blocker_id,blocked_id" },
    );
    if (error) throw error;
  }

  async unblockUser(userId, otherUserId) {
    const { error } = await supabase.from("user_blocks").delete()
      .eq("blocker_id", userId).eq("blocked_id", otherUserId);
    if (error) throw error;
  }

  async reportUser({ reporterId, reportedUserId, conversationId, messageId = null, reason = "other", details = null }) {
    const { error } = await supabase.from("message_reports").insert({
      reporter_id: reporterId, reported_user_id: reportedUserId, conversation_id: conversationId,
      message_id: messageId, reason, details,
    });
    if (error) throw error;
  }

  async getMessagingPreferences(userId) {
    const { data, error } = await supabase.from("messaging_preferences").select("*")
      .eq("user_id", userId).maybeSingle();
    if (error) throw error;
    return data || { read_receipts: true, typing_indicators: true, message_notifications: true, media_auto_download: true };
  }

  async updateMessagingPreferences(userId, preferences) {
    const { data, error } = await supabase.from("messaging_preferences")
      .upsert({ user_id: userId, ...preferences, updated_at: new Date().toISOString() }, { onConflict: "user_id" })
      .select().single();
    if (error) throw error;
    return data;
  }

  // =========================================================================
  // MESSAGES
  // =========================================================================

  async loadMessages(conversationId) {
    const messageIdsAtLoadStart = new Set(
      conversationState.getMessages(conversationId).map((message) => String(message.id)),
    );
    const { data, error } = await supabase
      .from("messages")
      .select("*, reply_to_id")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });
    if (error) throw error;
    const hiddenMessageIds = new Set(await messageDeletionService.getHiddenMessageIds("direct", conversationId));
    const messages = (data || []).filter((message) => !hiddenMessageIds.has(String(message.id)));
    const ids = messages.map((message) => message.id).filter(Boolean);
    if (ids.length) {
      const { data: reactionRows, error: reactionError } = await supabase
        .from("message_reactions")
        .select("message_id, user_id, emoji")
        .in("message_id", ids);
      if (!reactionError) {
        const byMessage = new Map();
        (reactionRows || []).forEach(({ message_id, user_id, emoji }) => {
          const reactions = byMessage.get(message_id) || {};
          const entry = reactions[emoji] || { count: 0, users: [] };
          entry.count += 1;
          entry.users.push(user_id);
          reactions[emoji] = entry;
          byMessage.set(message_id, reactions);
        });
        messages.forEach((message) => { message.reactions = byMessage.get(message.id) || {}; });
      }
    }
    const realtimeIdsReceivedDuringLoad = conversationState.getMessages(conversationId)
      .filter((message) => message._realtime && !messageIdsAtLoadStart.has(String(message.id)))
      .map((message) => String(message.id));
    conversationState.initMessages(conversationId, messages, {
      preserveRealtimeIds: realtimeIdsReceivedDuringLoad,
    });
    const reconciledMessages = conversationState.getMessages(conversationId);
    const lastMessage = reconciledMessages[reconciledMessages.length - 1] || null;
    conversationState.updateConversation(conversationId, { lastMessage });
    return reconciledMessages;
  }

  async deleteMessage(messageId, userId, conversationId) {
    if (!messageId || !userId || !conversationId) {
      throw new Error("Message, user, and conversation are required to delete a message.");
    }
    const { data, error } = await supabase.rpc("delete_direct_message", {
      p_message_id: messageId,
    });
    if (error) throw error;
    if (data !== true) throw new Error("You can only delete your own direct messages.");
    conversationState.deleteMessage(messageId);
    this.broadcastMessageDeletion(conversationId, [messageId]);
    return true;
  }

  broadcastMessageDeletion(conversationId, messageIds) {
    if (!conversationId || !Array.isArray(messageIds)) {
      throw new Error("A conversation and message IDs are required.");
    }
    const ids = [...new Set(messageIds.filter(Boolean).map(String))];
    if (!ids.length) return;
    this._sendBroadcast(
      this.conversationChannels.get(`conversation:${conversationId}`),
      "message_deleted",
      { conversation_id: conversationId, message_ids: ids },
    );
  }

  async hideConversationForUser(conversationId, userId = this.userId) {
    if (!conversationId || !userId) throw new Error("Conversation and user are required");
    const hiddenAt = new Date().toISOString();
    const { error } = await supabase.from("hidden_conversations").upsert(
      { conversation_id: conversationId, user_id: userId, hidden_at: hiddenAt },
      { onConflict: "user_id,conversation_id" },
    );
    if (error) throw error;
    conversationState.removeConversation(conversationId);
    return hiddenAt;
  }

  async addReaction(messageId, userId, emoji) {
    const { error } = await supabase.from("message_reactions").upsert(
      { message_id: messageId, user_id: userId, emoji },
      { onConflict: "message_id,user_id,emoji" },
    );
    if (error) throw error;
  }

  async removeReaction(messageId, userId, emoji) {
    const { error } = await supabase
      .from("message_reactions")
      .delete()
      .eq("message_id", messageId)
      .eq("user_id", userId)
      .eq("emoji", emoji);
    if (error) throw error;
  }

  async sendMessage(conversationId, content, senderId, replyToId = null, files = []) {
    if ((!content?.trim() && !files.length) || !conversationId || !senderId) return null;
    const attachmentDrafts = files
      .map((item) => ({ file: item?.file || item, duration: item?.duration, waveform: item?.waveform, voiceNote: item?.voiceNote }))
      .filter((item) => item.file);
    const selected = validateMessageAttachments(attachmentDrafts.map((item) => item.file), 10)
      .map((attachment, index) => ({ ...attachment, draft: attachmentDrafts[index] }));
    const messageContent = content?.trim() || "Attachment";
    const stagesText = selected.length > 0;
    const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const previewAttachments = selected.map(({ file, type }, index) => ({
      id: `${tempId}_${index}`,
      url: typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
        ? URL.createObjectURL(file)
        : null,
      type,
      name: file.name || "Attachment",
      mimeType: file.type || null,
      bytes: file.size,
      ...(selected[index].draft.waveform ? { waveform: selected[index].draft.waveform } : {}),
      ...(selected[index].draft.duration ? { duration: selected[index].draft.duration } : {}),
      ...(selected[index].draft.voiceNote ? { voiceNote: true } : {}),
    }));
    const previewUrls = previewAttachments.map(({ url }) => url).filter(Boolean);
    const pendingRecipientAttachments = previewAttachments.map(({ id, type, name, mimeType, bytes, waveform, duration, voiceNote }) => ({
      id,
      type,
      name,
      mimeType,
      bytes,
      ...(waveform ? { waveform } : {}),
      ...(duration ? { duration } : {}),
      ...(voiceNote ? { voiceNote: true } : {}),
      pending: true,
    }));
    let previewsRevoked = false;
    let attachments = [];
    let savedMessage = null;
    const persistMessage = async (messageAttachments) => {
      const primary = messageAttachments[0] || null;
      const insertData = {
        conversation_id: conversationId,
        sender_id: senderId,
        content: messageContent,
        media_url: primary?.url || null,
        media_type: primary?.type || null,
        attachments: messageAttachments,
        delivered: false,
        read: false,
      };
      if (replyToId) insertData.reply_to_id = replyToId;

      let { data, error } = await supabase.rpc("send_direct_message", {
        p_conversation_id: conversationId,
        p_sender_id: senderId,
        p_content: messageContent,
        p_reply_to_id: replyToId || null,
        p_media_url: insertData.media_url,
        p_media_type: insertData.media_type,
        p_attachments: messageAttachments,
      });

      if (error && /could not find the function|schema cache/i.test(error.message || "")) {
        let fallback = await supabase.from("messages").insert(insertData).select().single();
        if (fallback.error && /attachments|column/i.test(fallback.error.message || "")) {
          const { attachments: _attachments, ...legacyInsertData } = insertData;
          fallback = await supabase.from("messages").insert(legacyInsertData).select().single();
        }
        data = fallback.data;
        error = fallback.error;
        if (!error && data?.created_at) {
          const { error: conversationError } = await supabase
            .from("conversations")
            .update({ last_message_at: data.created_at })
            .eq("id", conversationId);
          if (conversationError) throw conversationError;
        }
      }

      if (error) throw error;
      const persisted = Array.isArray(data) ? data[0] : data;
      if (!persisted?.id) throw new Error("The message was not saved. Please try again.");
      return persisted;
    };

    // Show text and local media immediately while uploads run.
    const optimisticMessage = {
      id: tempId,
      _tempId: tempId,
      _optimistic: true,
      conversation_id: conversationId,
      sender_id: senderId,
      content: messageContent,
      media_url: previewAttachments[0]?.url || null,
      media_type: previewAttachments[0]?.type || null,
      attachments: previewAttachments,
      reply_to_id: replyToId || null,
      created_at: new Date().toISOString(),
      read: false,
      delivered: false,
    };
    conversationState.addMessage(conversationId, optimisticMessage);
    this.pendingMessages.set(tempId, optimisticMessage);
    this._seenBroadcastIds.add(tempId);
    setTimeout(() => this._seenBroadcastIds.delete(tempId), 30_000);

    const channel = this.conversationChannels.get(
      `conversation:${conversationId}`,
    );

    try {
      if (stagesText) {
        savedMessage = await persistMessage([]);
        const stagedMessage = {
          ...optimisticMessage,
          ...savedMessage,
          _tempId: tempId,
          _optimistic: true,
          attachments: previewAttachments,
          media_url: previewAttachments[0]?.url || null,
          media_type: previewAttachments[0]?.type || null,
        };
        const current = conversationState.getMessages(conversationId);
        conversationState.state.messagesByConversation.set(
          conversationId,
          current.map((message) => message._tempId === tempId ? stagedMessage : message),
        );
        conversationState.state.messageStatusById.set(savedMessage.id, "sent");
        conversationState.emit();

        this._sendBroadcast(channel, "new_message", {
          message_id: savedMessage.id,
          tempId,
          conversation_id: conversationId,
          sender_id: senderId,
          content: messageContent,
          media_url: null,
          media_type: previewAttachments[0]?.type || null,
          attachments: pendingRecipientAttachments,
          reply_to_id: replyToId || null,
          created_at: savedMessage.created_at || optimisticMessage.created_at,
        });
        this._sendBroadcast(channel, "message_confirmed", {
          conversation_id: conversationId,
          tempId,
          realId: savedMessage.id,
          created_at: savedMessage.created_at,
          sender_id: senderId,
        });
        this._triggerDmPush(conversationId, senderId, messageContent, savedMessage.id);
      }

      if (selected.length) {
        attachments = await Promise.all(
          selected.map(({ file, draft }) => draft.duration || draft.waveform || draft.voiceNote
            ? uploadService.uploadMessageAttachment(file, "grova/messages", {
              duration: draft.duration,
              waveform: draft.waveform,
              voiceNote: draft.voiceNote,
            })
            : uploadService.uploadMessageAttachment(file)),
        );
      }
      const primary = attachments[0] || null;
      conversationState.updateMessage(savedMessage?.id || tempId, {
        media_url: primary?.url || null,
        media_type: primary?.type || null,
        attachments,
      });
      previewUrls.forEach((url) => URL.revokeObjectURL(url));
      previewsRevoked = true;

      if (stagesText) {
        const { data, error } = await supabase.rpc("complete_direct_message_attachments", {
          p_message_id: savedMessage.id,
          p_sender_id: senderId,
          p_media_url: primary.url,
          p_media_type: primary.type,
          p_attachments: attachments,
        });
        if (error && /could not find the function|schema cache/i.test(error.message || "")) {
          throw new Error("Apply migration 154 to enable completing media uploads after text delivery.");
        }
        if (error) throw error;
        savedMessage = Array.isArray(data) ? data[0] : data;
        if (!savedMessage?.id) throw new Error("The attachment was not saved. Your text was sent.");
      } else {
        this._sendBroadcast(channel, "new_message", {
          tempId,
          conversation_id: conversationId,
          sender_id: senderId,
          content: messageContent,
          media_url: primary?.url || null,
          media_type: primary?.type || null,
          attachments,
          reply_to_id: replyToId || null,
          created_at: optimisticMessage.created_at,
        });
        savedMessage = await persistMessage(attachments);
        this._triggerDmPush(conversationId, senderId, messageContent, savedMessage.id);
      }

      // Replace optimistic with real message
      conversationState.confirmMessage(conversationId, tempId, savedMessage);
      conversationState.state.messageStatusById.set(savedMessage.id, "sent");
      this.pendingMessages.delete(tempId);

      if (stagesText) {
        this._sendBroadcast(channel, "message_media_updated", {
          conversation_id: conversationId,
          messageId: savedMessage.id,
          media_url: savedMessage.media_url,
          media_type: savedMessage.media_type,
          attachments: savedMessage.attachments || attachments,
        });
      } else {
        this._sendBroadcast(channel, "message_confirmed", {
          conversation_id: conversationId,
          tempId,
          realId: savedMessage.id,
          created_at: savedMessage.created_at,
          sender_id: senderId,
        });
      }

      return savedMessage;
    } catch (error) {
      if (!previewsRevoked) {
        previewUrls.forEach((url) => URL.revokeObjectURL(url));
        previewsRevoked = true;
      }
      const current = conversationState.getMessages(conversationId);
      const updated = current.map((message) => {
        if (message._tempId !== tempId && message.id !== savedMessage?.id) return message;
        return savedMessage
          ? {
              ...message,
              _optimistic: false,
              _attachmentFailed: true,
              media_url: null,
              media_type: null,
              attachments: [],
            }
          : {
              ...message,
              _optimistic: false,
              _failed: true,
              media_url: attachments[0]?.url || null,
              media_type: attachments[0]?.type || null,
              attachments,
            };
      });
      conversationState.state.messagesByConversation.set(
        conversationId,
        updated,
      );
      conversationState.emit();
      this.pendingMessages.delete(tempId);
      if (savedMessage) {
        this._sendBroadcast(channel, "message_media_failed", {
          conversation_id: conversationId,
          messageId: savedMessage.id,
        });
        const partialError = new Error(`Message sent, but its attachment could not be uploaded: ${error.message}`);
        partialError.messageSent = true;
        throw partialError;
      }
      this._sendBroadcast(channel, "message_failed", {
        conversation_id: conversationId,
        tempId,
      });
      console.error("❌ [DM] Message send failed:", error);
      throw error;
    }
  }

  async acknowledgeDelivered(messageId) {
    if (!messageId) return false;
    try {
      const { error } = await supabase.rpc("mark_direct_message_delivered", {
        p_message_id: messageId,
      });
      if (error) throw error;
      return true;
    } catch (error) {
      console.error("[DM] Could not acknowledge delivered message:", error);
      return false;
    }
  }

  async markRead(conversationId, userId) {
    try {
      conversationState.clearUnread(conversationId);
      const { error } = await supabase.rpc("mark_conversation_read", {
        p_conversation_id: conversationId,
        p_user_id: userId,
      });
      if (error) throw error;

      const channel = this.conversationChannels.get(
        `conversation:${conversationId}`,
      );
      this._sendBroadcast(channel, "message_read", {
        conversation_id: conversationId,
        user_id: userId,
        read_at: new Date().toISOString(),
      });
    } catch (error) {
      console.error("❌ [DM] Mark read error:", error);
    }
  }

  // =========================================================================
  // PUSH — [PUSH-1][PUSH-2] actorUserId added, metadata flat
  // =========================================================================
  async _triggerDmPush(conversationId, senderId, content, messageId = null) {
    try {
      let conv = conversationState.getConversation(conversationId);
      if (!conv) {
        const { data, error } = await supabase
          .from("conversations")
          .select("user1_id,user2_id")
          .eq("id", conversationId)
          .maybeSingle();
        if (error) throw error;
        conv = data;
      }
      if (!conv) return;

      const recipientId =
        conv.user1_id === senderId ? conv.user2_id : conv.user1_id;
      if (!recipientId || recipientId === senderId) return;

      // Resolve sender display name from conversation data
      const senderProfile =
        conv.user1_id === senderId ? conv.user1 : conv.user2;
      let senderName = senderProfile?.full_name || senderProfile?.username;
      if (!senderName) {
        const { data: profile, error } = await supabase
          .from("profiles")
          .select("full_name,username")
          .eq("id", senderId)
          .maybeSingle();
        if (error) throw error;
        senderName = profile?.full_name || profile?.username || "Someone";
      }
      const notifId = messageId
        ? `dm_${messageId}`
        : `dm_${conversationId}_${Date.now()}`;
      const messagePreview = getDirectMessagePollPreview(content) || content;

      await pushService.sendPushToUser({
        recipientUserId: recipientId,
        actorUserId: senderId, // [PUSH-1] was missing — caused self-notif misfires
        type: "dm",
        title: senderName,
        message: messagePreview.slice(0, 200),
        entityId: conversationId,
        metadata: {
          // [PUSH-2] flat — no nested data key
          url: `/messages?openUser=${encodeURIComponent(senderId)}`,
          conversation_id: conversationId,
          message_id: messageId,
          notification_id: notifId,
          senderName,
        },
      });
    } catch (err) {
      // Never throw — push failure must not break message sending
      console.warn(
        "[DM] Push trigger failed (non-fatal):",
        err?.message || err,
      );
    }
  }

  // =========================================================================
  // REALTIME
  // =========================================================================

  subscribeToConversation(conversationId, callbacks = {}) {
    const channelKey = `conversation:${conversationId}`;
    if (this.conversationChannels.has(channelKey)) {
      const listeners = this.conversationCallbacks.get(channelKey) || new Set();
      listeners.add(callbacks);
      this.conversationCallbacks.set(channelKey, listeners);
      return () => listeners.delete(callbacks);
    }

    const listeners = new Set([callbacks]);
    this.conversationCallbacks.set(channelKey, listeners);
    const notify = (name, ...args) => {
      listeners.forEach((listener) => listener?.[name]?.(...args));
    };

    const channel = supabase
      .channel(channelKey, {
        config: { broadcast: { self: false, ack: false } },
      })
      .on("broadcast", { event: "new_message" }, ({ payload }) => {
        if (this._seenBroadcastIds.has(payload.tempId)) return;
        this._seenBroadcastIds.add(payload.tempId);
        setTimeout(() => this._seenBroadcastIds.delete(payload.tempId), 30_000);

        const message = {
          id: payload.message_id || payload.tempId || `temp_${Date.now()}`,
          _tempId: payload.tempId || undefined,
          _realtime: true,
          conversation_id: payload.conversation_id,
          sender_id: payload.sender_id,
          content: payload.content,
          media_url: payload.media_url || null,
          media_type: payload.media_type || null,
          attachments: Array.isArray(payload.attachments) ? payload.attachments : [],
          reply_to_id: payload.reply_to_id || null,
          created_at: payload.created_at,
          delivered: false,
          read: false,
        };

        const alreadyReceived = conversationState
          .getMessages(conversationId)
          .some((existing) => existing.id === message.id);
        conversationState.addMessage(conversationId, message);

        if (!alreadyReceived &&
          !conversationState.isActive(conversationId) &&
          payload.sender_id !== this.userId
        ) {
          conversationState.incrementUnread(conversationId, payload.sender_id);
        }

        if (!alreadyReceived && payload.sender_id !== this.userId && payload.tempId) {
          this._sendBroadcast(channel, "message_delivered", {
            tempId: payload.tempId,
            conversation_id: conversationId,
            recipient_id: this.userId,
          });
        }

        if (!alreadyReceived) notify("onMessage", message);
      })
      .on("broadcast", { event: "message_confirmed" }, ({ payload }) => {
        conversationState.confirmMessage(conversationId, payload.tempId, {
          id: payload.realId,
          created_at: payload.created_at,
        });
        const confirmedMessage = conversationState.getMessages(conversationId)
          .find((message) => message.id === payload.realId);
        const senderId = payload.sender_id || confirmedMessage?.sender_id;
        if (payload.realId && senderId && senderId !== this.userId) {
          this.acknowledgeDelivered(payload.realId);
          this._sendBroadcast(channel, "message_delivered", {
            tempId: payload.tempId,
            message_id: payload.realId,
            conversation_id: conversationId,
            recipient_id: this.userId,
          });
        }
      })
      .on("broadcast", { event: "message_media_updated" }, ({ payload }) => {
        if (!payload?.messageId) return;
        conversationState.updateMessage(payload.messageId, {
          media_url: payload.media_url || null,
          media_type: payload.media_type || null,
          attachments: Array.isArray(payload.attachments) ? payload.attachments : [],
          _attachmentFailed: false,
        });
      })
      .on("broadcast", { event: "message_media_failed" }, ({ payload }) => {
        if (!payload?.messageId) return;
        conversationState.updateMessage(payload.messageId, {
          media_url: null,
          media_type: null,
          attachments: [],
          _attachmentFailed: true,
        });
      })
      .on("broadcast", { event: "message_failed" }, ({ payload }) => {
        if (payload?.tempId) conversationState.deleteMessage(payload.tempId);
      })
      .on("broadcast", { event: "message_deleted" }, ({ payload }) => {
        if (String(payload?.conversation_id) !== String(conversationId)) return;
        if (!Array.isArray(payload?.message_ids)) return;
        payload.message_ids.forEach((messageId) => conversationState.deleteMessage(String(messageId)));
      })
      .on("broadcast", { event: "message_delivered" }, ({ payload }) => {
        if (payload.recipient_id === this.userId) return;
        const msgs = conversationState.getMessages(conversationId);
        const msg = msgs.find(
          (m) =>
            (payload.message_id && m.id === payload.message_id)
            || m.id === payload.tempId
            || m._tempId === payload.tempId,
        );
        if (msg?.id) {
          conversationState.updateMessage(msg.id, { delivered: true });
        }
        notify("onDelivered", payload.message_id || payload.tempId);
      })
      .on("broadcast", { event: "message_read" }, ({ payload }) => {
        if (payload.user_id !== this.userId) {
          conversationState.markAllRead(conversationId);
          notify("onRead", payload.user_id);
        }
      })
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        if (payload.userId !== this.userId) {
          notify("onTyping",
            payload.userId,
            payload.isTyping,
            payload.userName,
          );
        }
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` }, ({ new: message }) => {
        if (!message?.id) return;
        conversationState.updateMessage(message.id, {
          delivered: Boolean(message.delivered),
          read: Boolean(message.read),
          media_url: message.media_url || null,
          media_type: message.media_type || null,
          attachments: Array.isArray(message.attachments) ? message.attachments : [],
        });
        notify("onStatus", message);
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` }, ({ new: row }) => {
        if (!row?.id) return;
        const message = {
          ...row,
          attachments: Array.isArray(row.attachments) ? row.attachments : [],
          _realtime: true,
        };
        const alreadyReceived = conversationState
          .getMessages(conversationId)
          .some((existing) => existing.id === message.id);
        conversationState.addMessage(conversationId, message);
        if (alreadyReceived) return;

        if (
          !conversationState.isActive(conversationId) &&
          message.sender_id !== this.userId
        ) {
          conversationState.incrementUnread(conversationId, message.sender_id);
        }
        notify("onMessage", message);
      })
      .subscribe((status) => {
        console.log(`🔌 [DM] ${channelKey}: ${status}`);
        this.channelReady.set(channelKey, status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") this._flushPendingBroadcasts(channelKey);
      });

    this.conversationChannels.set(channelKey, channel);
    return () => {
      listeners.delete(callbacks);
      if (!listeners.size) {
        supabase.removeChannel(channel);
        this.conversationChannels.delete(channelKey);
        this.conversationCallbacks.delete(channelKey);
        this.channelReady.delete(channelKey);
        this.pendingBroadcasts.delete(channelKey);
      }
    };
  }

  subscribeToConversationList() {
    if (this.listChannel) return () => {};

    this.listChannel = supabase
      .channel(`conversation_list:${this.userId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "conversations",
          filter: `user1_id=eq.${this.userId}`,
        },
        (payload) => {
          conversationState.updateConversation(payload.new.id, {
            last_message_at: payload.new.last_message_at,
          });
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "conversations",
          filter: `user2_id=eq.${this.userId}`,
        },
        (payload) => {
          conversationState.updateConversation(payload.new.id, {
            last_message_at: payload.new.last_message_at,
          });
        },
      )
      .subscribe();

    return () => {
      if (this.listChannel) {
        supabase.removeChannel(this.listChannel);
        this.listChannel = null;
      }
    };
  }

  // =========================================================================
  // TYPING
  // =========================================================================

  sendTyping(conversationId, isTyping, userName) {
    const channel = this.conversationChannels.get(
      `conversation:${conversationId}`,
    );
    this._sendBroadcast(channel, "typing", {
      conversationId,
      userId: this.userId,
      isTyping,
      userName,
    });
  }

  // =========================================================================
  // CLEANUP
  // =========================================================================

  cleanup() {
    this.conversationChannels.forEach((ch) => supabase.removeChannel(ch));
    this.conversationChannels.clear();
    this.channelReady.clear();
    if (this.listChannel) {
      supabase.removeChannel(this.listChannel);
      this.listChannel = null;
    }
    this.pendingMessages.clear();
    this.pendingBroadcasts.clear();
    this._seenBroadcastIds.clear();
  }
}

export default new DMMessageService();
