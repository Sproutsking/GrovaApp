// services/messages/ConversationStateManager.js
// ============================================================================
// FIXES vs previous:
//   [CSM-1] Added getConversation(id) method — was missing, caused
//           dmMessageService._triggerDmPush to throw a runtime error
//           and silently kill all DM push notifications.
// ============================================================================

class ConversationStateManager {
  constructor() {
    this.state = {
      conversations:           new Map(),
      messagesByConversation:  new Map(),
      messageStatusById:       new Map(),
      unreadByConversation:    new Map(),
      activeConversationId:    null,
    };
    this.listeners = new Set();
  }

  // ── CONVERSATIONS ──────────────────────────────────────────────────────────

  initConversations(conversations) {
    this.state.conversations           = new Map();
    this.state.unreadByConversation    = new Map();

    conversations.forEach((conv) => {
      this.state.conversations.set(conv.id, conv);
      this.state.unreadByConversation.set(conv.id, conv.unreadCount || 0);
    });

    this.emit();
  }

  upsertConversation(conversation) {
    if (!conversation?.id) throw new Error("A conversation ID is required.");
    this.state.conversations.set(conversation.id, conversation);
    this.state.unreadByConversation.set(conversation.id, conversation.unreadCount || 0);
    this.emit();
    return conversation;
  }

  updateConversation(conversationId, updates) {
    const conv = this.state.conversations.get(conversationId);
    if (conv) {
      this.state.conversations.set(conversationId, { ...conv, ...updates });
      this.emit();
    }
  }

  removeConversation(conversationId) {
    this.state.conversations.delete(conversationId);
    this.state.unreadByConversation.delete(conversationId);
    this.state.messagesByConversation.delete(conversationId);
    if (this.state.activeConversationId === conversationId) this.state.activeConversationId = null;
    this.emit();
  }

  // ── MESSAGES ───────────────────────────────────────────────────────────────

  initMessages(conversationId, messages, { preserveRealtimeIds = [] } = {}) {
    const current = this.state.messagesByConversation.get(conversationId) || [];
    const realtimeIdsToPreserve = new Set(preserveRealtimeIds.map(String));
    const loadedIds = new Set(messages.map((message) => message.id));
    const merged = new Map(messages.map((message) => [message.id, message]));
    current.forEach((message) => {
      if (
        (message._optimistic
          || (message._realtime && realtimeIdsToPreserve.has(String(message.id)))) &&
        !loadedIds.has(message.id)
      ) {
        merged.set(message.id, message);
      }
    });
    const completeMessages = Array.from(merged.values()).sort(
      (left, right) => new Date(left.created_at) - new Date(right.created_at),
    );
    this.state.messagesByConversation.set(conversationId, completeMessages);

    completeMessages.forEach((msg) => {
      const status = msg.read ? "read" : msg.delivered ? "delivered" : "sent";
      this.state.messageStatusById.set(msg.id, status);
    });

    this.emit();
  }

  addMessage(conversationId, message) {
    let messages = this.state.messagesByConversation.get(conversationId) || [];

    const existingIdx = messages.findIndex(
      (m) => m.id === message.id || (message._tempId && m._tempId === message._tempId)
    );

    if (existingIdx !== -1) {
      messages[existingIdx] = message;
    } else {
      messages = [...messages, message];
    }

    this.state.messagesByConversation.set(conversationId, messages);

    const status = message.read ? "read" : message.delivered ? "delivered" : "sent";
    this.state.messageStatusById.set(message.id, status);

    this.updateConversation(conversationId, {
      lastMessage:     message,
      last_message_at: message.created_at,
    });

    this.emit();
  }

  confirmMessage(conversationId, tempId, message) {
    if (!tempId || !message?.id) return;

    const messages = this.state.messagesByConversation.get(conversationId) || [];
    const tempIndex = messages.findIndex(
      (item) => item.id === tempId || item._tempId === tempId,
    );
    const realIndex = messages.findIndex((item) => item.id === message.id);
    const temporary = tempIndex >= 0 ? messages[tempIndex] : null;
    const persisted = realIndex >= 0 ? messages[realIndex] : null;
    const confirmed = {
      ...(temporary || {}),
      ...(persisted || {}),
      ...message,
      id: message.id,
      _tempId: undefined,
      _optimistic: false,
    };
    const previousStatus = this.state.messageStatusById.get(tempId)
      || this.state.messageStatusById.get(message.id);
    confirmed.read = Boolean(confirmed.read || previousStatus === "read");
    confirmed.delivered = Boolean(
      confirmed.delivered || confirmed.read || previousStatus === "delivered",
    );

    if (!confirmed.attachments?.length && temporary?.attachments?.length) {
      confirmed.attachments = temporary.attachments;
    }

    const next = messages.filter(
      (_, index) => index !== tempIndex && index !== realIndex,
    );
    const existingIndexes = [tempIndex, realIndex].filter((index) => index >= 0);
    const insertAt = Math.min(
      existingIndexes.length ? Math.min(...existingIndexes) : next.length,
      next.length,
    );
    next.splice(insertAt, 0, confirmed);
    this.state.messagesByConversation.set(conversationId, next);
    this.state.messageStatusById.set(
      message.id,
      confirmed.read ? "read" : confirmed.delivered ? "delivered" : "sent",
    );
    this.state.messageStatusById.delete(tempId);

    const conversation = this.state.conversations.get(conversationId);
    if (conversation) {
      this.state.conversations.set(conversationId, {
        ...conversation,
        lastMessage: confirmed,
        last_message_at: confirmed.created_at,
      });
    }
    this.emit();
  }

  updateMessage(messageId, updates) {
    for (const [convId, messages] of this.state.messagesByConversation) {
      const idx = messages.findIndex((m) => m.id === messageId);
      if (idx !== -1) {
        messages[idx] = { ...messages[idx], ...updates };
          const message = messages[idx];
          const status = message.read ? "read" : message.delivered ? "delivered" : "sent";
          this.state.messageStatusById.set(messageId, status);
          const conversation = this.state.conversations.get(convId);
          if (conversation?.lastMessage?.id === messageId) {
            this.state.conversations.set(convId, { ...conversation, lastMessage: message });
          }
        this.emit();
        return;
      }
    }

    for (const [convId, conversation] of this.state.conversations) {
      if (conversation.lastMessage?.id !== messageId) continue;
      const message = { ...conversation.lastMessage, ...updates };
      const status = message.read ? "read" : message.delivered ? "delivered" : "sent";
      this.state.messageStatusById.set(messageId, status);
      this.state.conversations.set(convId, { ...conversation, lastMessage: message });
      this.emit();
      return;
    }
  }

  deleteMessage(messageId) {
    const messageIdKey = String(messageId);
    for (const [convId, messages] of this.state.messagesByConversation) {
      const filtered = messages.filter((message) => String(message.id) !== messageIdKey);
      if (filtered.length !== messages.length) {
        this.state.messagesByConversation.set(convId, filtered);
        this.state.messageStatusById.delete(messageId);
        const conversation = this.state.conversations.get(convId);
        if (String(conversation?.lastMessage?.id) === messageIdKey) {
          const lastMessage = filtered[filtered.length - 1] || null;
          this.state.conversations.set(convId, {
            ...conversation,
            lastMessage,
            last_message_at: lastMessage?.created_at || conversation.created_at || null,
          });
        }
        this.emit();
        return;
      }
    }
  }

  // ── UNREAD ─────────────────────────────────────────────────────────────────

  incrementUnread(conversationId, senderId) {
    if (this.state.activeConversationId === conversationId) return;

    const current = this.state.unreadByConversation.get(conversationId) || 0;
    this.state.unreadByConversation.set(conversationId, current + 1);

    const conv = this.state.conversations.get(conversationId);
    if (conv) {
      conv.unreadCount = current + 1;
    }

    this.emit();
  }

  clearUnread(conversationId) {
    this.state.unreadByConversation.set(conversationId, 0);

    const conv = this.state.conversations.get(conversationId);
    if (conv) {
      conv.unreadCount = 0;
    }

    this.emit();
  }

  markAllRead(conversationId) {
    const messages = this.state.messagesByConversation.get(conversationId) || [];
      const updatedMessages = messages.map((msg) => ({ ...msg, read: true }));
      this.state.messagesByConversation.set(conversationId, updatedMessages);
      updatedMessages.forEach((msg) => {
      this.state.messageStatusById.set(msg.id, "read");
    });
      const conversation = this.state.conversations.get(conversationId);
      const lastMessage = updatedMessages[updatedMessages.length - 1];
      if (conversation && lastMessage) {
        this.state.conversations.set(conversationId, { ...conversation, lastMessage });
      }
    this.clearUnread(conversationId);
  }

  // ── ACTIVE ─────────────────────────────────────────────────────────────────

  setActive(conversationId) {
    this.state.activeConversationId = conversationId;
    this.clearUnread(conversationId);
  }

  clearActive() {
    this.state.activeConversationId = null;
  }

  isActive(conversationId) {
    return this.state.activeConversationId === conversationId;
  }

  // ── GETTERS ────────────────────────────────────────────────────────────────

  getConversations() {
    return Array.from(this.state.conversations.values()).sort((a, b) => {
      const aTime = new Date(a.last_message_at || a.created_at);
      const bTime = new Date(b.last_message_at || b.created_at);
      return bTime - aTime;
    });
  }

  // [CSM-1] Single conversation by id — was missing, caused runtime crash
  getConversation(conversationId) {
    return this.state.conversations.get(conversationId) || null;
  }

  getMessages(conversationId) {
    return this.state.messagesByConversation.get(conversationId) || [];
  }

  getMessageStatus(messageId) {
    return this.state.messageStatusById.get(messageId) || "sent";
  }

  getTotalUnreadCount() {
    let total = 0;
    for (const count of this.state.unreadByConversation.values()) {
      total += count;
    }
    return total;
  }

  getUnreadConversationCount() {
    let total = 0;
    for (const count of this.state.unreadByConversation.values()) {
      if (count > 0) total += 1;
    }
    return total;
  }

  // ── SUBSCRIPTION ───────────────────────────────────────────────────────────

  subscribe(listener) {
    this.listeners.add(listener);
    listener(this.getConversations());
    return () => this.listeners.delete(listener);
  }

  emit() {
    const conversations = this.getConversations();
    this.listeners.forEach((listener) => {
      try {
        listener(conversations);
      } catch (e) {
        console.error("[ConversationState] Listener error:", e);
      }
    });
  }

  reset() {
    this.state.conversations.clear();
    this.state.messagesByConversation.clear();
    this.state.messageStatusById.clear();
    this.state.unreadByConversation.clear();
    this.state.activeConversationId = null;
    this.emit();
  }
}

export default new ConversationStateManager();