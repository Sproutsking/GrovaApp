import dmMessageService from "./dmMessageService";
import conversationState from "./ConversationStateManager";
import { supabase } from "../config/supabase";
import pushService from "../notifications/pushService";
import messageDeletionService from "./messageDeletionService";

const mockUploadMessageAttachment = jest.fn();

jest.mock("../config/supabase", () => ({
  supabase: {
    from: jest.fn(),
    rpc: jest.fn(),
    channel: jest.fn(),
    removeChannel: jest.fn(),
  },
}));

jest.mock("../upload/uploadService", () => ({
  __esModule: true,
  default: { uploadMessageAttachment: (...args) => mockUploadMessageAttachment(...args) },
}));

jest.mock("../notifications/pushService", () => ({
  __esModule: true,
  default: { sendPushToUser: jest.fn().mockResolvedValue(undefined) },
}));

jest.mock("./messageDeletionService", () => ({
  __esModule: true,
  default: { getHiddenMessageIds: jest.fn().mockResolvedValue([]) },
}));

const conversationId = "conversation-1";
const senderId = "sender-1";
const recipientId = "recipient-1";
const imageFile = { name: "photo.png", type: "image/png", size: 1200 };

describe("direct message attachment sending", () => {
  let originalCreateObjectURL;
  let originalRevokeObjectURL;
  let queryBuilder;
  let channel;
  let broadcasts;

  beforeEach(() => {
    jest.useFakeTimers();
    originalCreateObjectURL = URL.createObjectURL;
    originalRevokeObjectURL = URL.revokeObjectURL;
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: jest.fn(() => "blob:local-image"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: jest.fn(),
    });

    dmMessageService.pendingMessages.clear();
    dmMessageService.pendingBroadcasts.clear();
    dmMessageService._seenBroadcastIds.clear();
    dmMessageService.conversationChannels.clear();
    dmMessageService.channelReady.clear();
    dmMessageService.conversationCallbacks.clear();
    conversationState.reset();
    conversationState.initConversations([{
      id: conversationId,
      user1_id: senderId,
      user2_id: recipientId,
      user1: { full_name: "Sender" },
    }]);
    conversationState.initMessages(conversationId, []);

    queryBuilder = {
      update: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      then: jest.fn((resolve, reject) => Promise.resolve({ error: null }).then(resolve, reject)),
    };
    broadcasts = [];
    channel = {
      topic: `conversation:${conversationId}`,
      send: jest.fn((event) => {
        broadcasts.push(event);
        return Promise.resolve("ok");
      }),
    };
    dmMessageService.conversationChannels.set(`conversation:${conversationId}`, channel);
    dmMessageService.channelReady.set(channel.topic, true);
    supabase.from.mockReturnValue(queryBuilder);
    mockUploadMessageAttachment.mockReset();
    pushService.sendPushToUser.mockReset().mockResolvedValue(undefined);
    messageDeletionService.getHiddenMessageIds.mockReset().mockResolvedValue([]);
    supabase.rpc.mockReset();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalCreateObjectURL) {
      Object.defineProperty(URL, "createObjectURL", { configurable: true, value: originalCreateObjectURL });
    } else {
      delete URL.createObjectURL;
    }
    if (originalRevokeObjectURL) {
      Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: originalRevokeObjectURL });
    } else {
      delete URL.revokeObjectURL;
    }
    jest.useRealTimers();
  });

  it("shows text and a local image preview before the upload resolves", async () => {
    let resolveUpload;
    mockUploadMessageAttachment.mockReturnValue(new Promise((resolve) => {
      resolveUpload = resolve;
    }));
    const textMessage = {
      id: "message-1",
      conversation_id: conversationId,
      sender_id: senderId,
      content: "Here is the photo",
      media_url: null,
      media_type: null,
      attachments: [],
      created_at: new Date().toISOString(),
    };
    const savedMessage = {
      ...textMessage,
      media_url: "https://cdn.example/photo.png",
      media_type: "image",
      attachments: [{
        url: "https://cdn.example/photo.png",
        type: "image",
        name: "photo.png",
      }],
    };
    supabase.rpc
      .mockResolvedValueOnce({ data: textMessage, error: null })
      .mockResolvedValueOnce({ data: savedMessage, error: null });

    const sending = dmMessageService.sendMessage(
      conversationId,
      "Here is the photo",
      senderId,
      null,
      [imageFile],
    );

    expect(conversationState.getMessages(conversationId)[0]).toMatchObject({
      content: "Here is the photo",
      _optimistic: true,
      attachments: [{ url: "blob:local-image", type: "image" }],
    });
    expect(supabase.rpc).toHaveBeenCalledWith("send_direct_message", expect.objectContaining({
      p_content: "Here is the photo",
      p_attachments: [],
    }));

    for (let turn = 0; turn < 5; turn += 1) await Promise.resolve();
    expect(pushService.sendPushToUser).toHaveBeenCalledWith(expect.objectContaining({
      recipientUserId: recipientId,
      actorUserId: senderId,
      type: "dm",
      metadata: expect.objectContaining({ message_id: "message-1" }),
    }));
    expect(mockUploadMessageAttachment).toHaveBeenCalledWith(imageFile);
    expect(broadcasts[0]).toMatchObject({
      event: "new_message",
      payload: {
        content: "Here is the photo",
        attachments: [{ type: "image", pending: true }],
      },
    });
    expect(broadcasts[0].payload.attachments[0].url).toBeUndefined();

    resolveUpload({
      url: "https://cdn.example/photo.png",
      type: "image",
      name: "photo.png",
    });
    await expect(sending).resolves.toMatchObject({ id: "message-1" });

    expect(supabase.rpc).toHaveBeenLastCalledWith("complete_direct_message_attachments", {
      p_message_id: "message-1",
      p_sender_id: senderId,
      p_media_url: "https://cdn.example/photo.png",
      p_media_type: "image",
      p_attachments: [{ url: "https://cdn.example/photo.png", type: "image", name: "photo.png" }],
    });
    expect(conversationState.getMessages(conversationId)).toEqual([
      expect.objectContaining({
        id: "message-1",
        attachments: [{ url: "https://cdn.example/photo.png", type: "image", name: "photo.png" }],
      }),
    ]);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:local-image");
    expect(broadcasts.map(({ event }) => event)).toEqual([
      "new_message",
      "message_confirmed",
      "message_media_updated",
    ]);
  });

  it("persists voice-note duration and waveform metadata with the audio attachment", async () => {
    const voiceFile = { name: "voice-note.webm", type: "audio/webm;codecs=opus", size: 1200 };
    const waveform = Array.from({ length: 72 }, (_, index) => index);
    const voiceAttachment = {
      id: "voice-note",
      url: "https://cdn.example/voice-note.webm",
      name: voiceFile.name,
      type: "audio",
      mimeType: voiceFile.type,
      bytes: voiceFile.size,
      voiceNote: true,
      duration: 4.2,
      waveform,
    };
    const message = {
      id: "message-audio",
      conversation_id: conversationId,
      sender_id: senderId,
      content: "Attachment",
      media_url: null,
      media_type: null,
      attachments: [],
      created_at: new Date().toISOString(),
    };
    mockUploadMessageAttachment.mockResolvedValue(voiceAttachment);
    supabase.rpc
      .mockResolvedValueOnce({ data: message, error: null })
      .mockResolvedValueOnce({
        data: {
          ...message,
          media_url: voiceAttachment.url,
          media_type: "audio",
          attachments: [voiceAttachment],
        },
        error: null,
      });

    await expect(dmMessageService.sendMessage(
      conversationId,
      "",
      senderId,
      null,
      [{ file: voiceFile, voiceNote: true, duration: 4.2, waveform }],
    )).resolves.toMatchObject({ id: "message-audio" });

    expect(mockUploadMessageAttachment).toHaveBeenCalledWith(voiceFile, "grova/messages", {
      duration: 4.2,
      waveform,
      voiceNote: true,
    });
    expect(supabase.rpc).toHaveBeenLastCalledWith("complete_direct_message_attachments", expect.objectContaining({
      p_media_type: "audio",
      p_attachments: [expect.objectContaining({ voiceNote: true })],
    }));
  });

  it("uses the recipient-authorized RPC to persist a delivered receipt", async () => {
    supabase.rpc.mockResolvedValue({ data: null, error: null });

    await expect(dmMessageService.acknowledgeDelivered("message-1")).resolves.toBe(true);

    expect(supabase.rpc).toHaveBeenCalledWith("mark_direct_message_delivered", {
      p_message_id: "message-1",
    });
  });

  it("preserves an early delivery receipt when a temporary message is confirmed", () => {
    conversationState.addMessage(conversationId, {
      id: "temp-message-1",
      _tempId: "temp-message-1",
      _optimistic: true,
      delivered: false,
      read: false,
    });
    conversationState.updateMessage("temp-message-1", { delivered: true });

    conversationState.confirmMessage(conversationId, "temp-message-1", {
      id: "message-1",
      delivered: false,
      read: false,
    });

    expect(conversationState.getMessageStatus("message-1")).toBe("delivered");
    expect(conversationState.getMessages(conversationId)).toEqual([
      expect.objectContaining({
        id: "message-1",
        delivered: true,
      }),
    ]);
  });

  it("marks the immediate message failed and releases its preview when upload fails", async () => {
    const uploadError = new Error("Upload failed");
    mockUploadMessageAttachment.mockRejectedValue(uploadError);
    jest.spyOn(console, "error").mockImplementation(() => {});
    supabase.rpc.mockResolvedValue({
      data: {
        id: "message-1",
        conversation_id: conversationId,
        sender_id: senderId,
        content: "Here is the photo",
        attachments: [],
        created_at: new Date().toISOString(),
      },
      error: null,
    });

    const sending = dmMessageService.sendMessage(
      conversationId,
      "Here is the photo",
      senderId,
      null,
      [imageFile],
    );

    expect(conversationState.getMessages(conversationId)[0]._optimistic).toBe(true);
    await expect(sending).rejects.toMatchObject({
      message: "Message sent, but its attachment could not be uploaded: Upload failed",
      messageSent: true,
    });

    expect(conversationState.getMessages(conversationId)[0]).toMatchObject({
      content: "Here is the photo",
      id: "message-1",
      _attachmentFailed: true,
      _optimistic: false,
      attachments: [],
    });
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:local-image");
    expect(supabase.rpc).toHaveBeenCalledTimes(1);
    expect(broadcasts.map(({ event }) => event)).toEqual([
      "new_message",
      "message_confirmed",
      "message_media_failed",
    ]);
  });

  it("persists media-only messages before upload and broadcasts a pending attachment", async () => {
    let resolveUpload;
    mockUploadMessageAttachment.mockReturnValue(new Promise((resolve) => {
      resolveUpload = resolve;
    }));
    const textMessage = {
      id: "media-message-1",
      conversation_id: conversationId,
      sender_id: senderId,
      content: "Attachment",
      attachments: [],
      created_at: new Date().toISOString(),
    };
    const savedMessage = {
      ...textMessage,
      media_url: "https://cdn.example/only-image.png",
      media_type: "image",
      attachments: [{ url: "https://cdn.example/only-image.png", type: "image", name: "photo.png" }],
    };
    supabase.rpc
      .mockResolvedValueOnce({ data: textMessage, error: null })
      .mockResolvedValueOnce({ data: savedMessage, error: null });

    const sending = dmMessageService.sendMessage(conversationId, "", senderId, null, [imageFile]);

    expect(conversationState.getMessages(conversationId)[0]).toMatchObject({
      _optimistic: true,
      attachments: [{ url: "blob:local-image", type: "image" }],
    });
    expect(supabase.rpc).toHaveBeenCalledWith("send_direct_message", expect.objectContaining({
      p_content: "Attachment",
      p_attachments: [],
    }));

    for (let turn = 0; turn < 5; turn += 1) await Promise.resolve();
    expect(conversationState.getMessages(conversationId)[0]).toMatchObject({
      id: "media-message-1",
      _optimistic: true,
      attachments: [{ url: "blob:local-image", type: "image" }],
    });
    expect(broadcasts[0]).toMatchObject({
      event: "new_message",
      payload: {
        content: "Attachment",
        attachments: [{ type: "image", pending: true }],
      },
    });

    resolveUpload({
      url: "https://cdn.example/only-image.png",
      type: "image",
      name: "photo.png",
    });
    await expect(sending).resolves.toMatchObject({ id: "media-message-1" });
    expect(supabase.rpc).toHaveBeenLastCalledWith("complete_direct_message_attachments", {
      p_message_id: "media-message-1",
      p_sender_id: senderId,
      p_media_url: "https://cdn.example/only-image.png",
      p_media_type: "image",
      p_attachments: [{ url: "https://cdn.example/only-image.png", type: "image", name: "photo.png" }],
    });
  });

  it("broadcasts a text message before waiting for database confirmation", async () => {
    let confirmSave;
    supabase.rpc.mockReturnValue(new Promise((resolve) => {
      confirmSave = resolve;
    }));

    const sending = dmMessageService.sendMessage(
      conversationId,
      "Fast message",
      senderId,
    );

    expect(broadcasts[0]).toMatchObject({
      event: "new_message",
      payload: {
        content: "Fast message",
        sender_id: senderId,
      },
    });
    expect(conversationState.getMessages(conversationId)[0]).toMatchObject({
      content: "Fast message",
      _optimistic: true,
    });

    confirmSave({
      data: {
        id: "fast-message-1",
        conversation_id: conversationId,
        sender_id: senderId,
        content: "Fast message",
        attachments: [],
        created_at: new Date().toISOString(),
      },
      error: null,
    });
    await expect(sending).resolves.toMatchObject({ id: "fast-message-1" });
    expect(conversationState.getMessages(conversationId)).toHaveLength(1);
    expect(conversationState.getMessages(conversationId)[0]).toMatchObject({
      id: "fast-message-1",
      content: "Fast message",
      _optimistic: false,
    });
  });

  it("clears the recipient's optimistic broadcast if persistence fails", async () => {
    const persistenceError = new Error("Database unavailable");
    supabase.rpc.mockResolvedValue({ data: null, error: persistenceError });
    jest.spyOn(console, "error").mockImplementation(() => {});

    const sending = dmMessageService.sendMessage(
      conversationId,
      "Do not retain this message",
      senderId,
    );
    await expect(sending).rejects.toBe(persistenceError);

    expect(broadcasts.map(({ event }) => event)).toEqual([
      "new_message",
      "message_failed",
    ]);
  });

  describe("direct conversation creation", () => {
    const createdConversation = {
      id: "created-conversation",
      user1_id: senderId,
      user2_id: recipientId,
      user1: { id: senderId, full_name: "Sender" },
      user2: { id: recipientId, full_name: "Recipient" },
    };

    beforeEach(() => {
      conversationState.reset();
      dmMessageService.userId = senderId;
      const queryBuilder = {
        select: jest.fn().mockReturnThis(),
        or: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
        insert: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({ data: createdConversation, error: null }),
      };
      supabase.from.mockReset().mockReturnValue(queryBuilder);
    });

    it("adds a newly created conversation to shared state immediately", async () => {
      const conversation = await dmMessageService.createConversation(senderId, recipientId);

      expect(conversation.otherUser).toEqual(createdConversation.user2);
      expect(conversationState.getConversation(createdConversation.id)).toBe(conversation);
      expect(conversationState.getConversations()).toContain(conversation);
    });

    it("reuses the cached conversation without another network request", async () => {
      await dmMessageService.createConversation(senderId, recipientId);
      supabase.from.mockClear();

      const conversation = await dmMessageService.createConversation(senderId, recipientId);

      expect(conversation.id).toBe(createdConversation.id);
      expect(supabase.from).not.toHaveBeenCalled();
    });
  });

  it("hydrates realtime text and applies the later attachment update", () => {
    const handlers = {};
    const realtimeChannel = {
      topic: `conversation:${conversationId}`,
      send: jest.fn().mockResolvedValue("ok"),
      on: jest.fn((type, options, callback) => {
        handlers[`${type}:${options.event}`] = callback;
        return realtimeChannel;
      }),
      subscribe: jest.fn((callback) => {
        callback("SUBSCRIBED");
        return realtimeChannel;
      }),
    };
    supabase.channel.mockReturnValue(realtimeChannel);
    dmMessageService.conversationChannels.clear();
    dmMessageService.conversationCallbacks.clear();
    dmMessageService.userId = recipientId;
    jest.spyOn(console, "log").mockImplementation(() => {});

    const unsubscribe = dmMessageService.subscribeToConversation(conversationId);
    handlers["broadcast:new_message"]({
      payload: {
        tempId: "temp-recipient",
        conversation_id: conversationId,
        sender_id: recipientId,
        content: "Photo attached",
        attachments: [{ id: "pending-image", type: "image", name: "photo.png", pending: true }],
      },
    });

    expect(conversationState.getMessages(conversationId)[0].attachments).toEqual([
      { id: "pending-image", type: "image", name: "photo.png", pending: true },
    ]);

    handlers["broadcast:message_confirmed"]({
      payload: { tempId: "temp-recipient", realId: "message-recipient" },
    });
    handlers["broadcast:message_media_updated"]({
      payload: {
        messageId: "message-recipient",
        media_url: "https://cdn.example/photo.png",
        media_type: "image",
        attachments: [{ type: "image", name: "photo.png", url: "https://cdn.example/photo.png" }],
      },
    });

    expect(conversationState.getMessages(conversationId)[0]).toMatchObject({
      id: "message-recipient",
      content: "Photo attached",
      attachments: [{ type: "image", url: "https://cdn.example/photo.png" }],
    });
    unsubscribe();
  });

  it("reconciles database and broadcast delivery without duplicating a message", () => {
    const handlers = {};
    const realtimeChannel = {
      topic: `conversation:${conversationId}`,
      send: jest.fn().mockResolvedValue("ok"),
      on: jest.fn((type, options, callback) => {
        handlers[`${type}:${options.event}`] = callback;
        return realtimeChannel;
      }),
      subscribe: jest.fn((callback) => {
        callback("SUBSCRIBED");
        return realtimeChannel;
      }),
    };
    supabase.channel.mockReturnValue(realtimeChannel);
    supabase.rpc.mockResolvedValue({ data: null, error: null });
    dmMessageService.conversationChannels.clear();
    dmMessageService.conversationCallbacks.clear();
    dmMessageService.userId = recipientId;

    const unsubscribe = dmMessageService.subscribeToConversation(conversationId);
    const persistedMessage = {
      id: "message-realtime-1",
      conversation_id: conversationId,
      sender_id: senderId,
      content: "Delivered once",
      attachments: [],
      created_at: new Date().toISOString(),
    };
    handlers["postgres_changes:INSERT"]({ new: persistedMessage });
    handlers["broadcast:new_message"]({
      payload: {
        message_id: persistedMessage.id,
        tempId: "temp-realtime-1",
        conversation_id: conversationId,
        sender_id: senderId,
        content: persistedMessage.content,
        created_at: persistedMessage.created_at,
      },
    });
    handlers["broadcast:message_confirmed"]({
      payload: {
        tempId: "temp-realtime-1",
        realId: persistedMessage.id,
        created_at: persistedMessage.created_at,
      },
    });

    expect(conversationState.getMessages(conversationId)).toHaveLength(1);
    expect(conversationState.getMessages(conversationId)[0]).toMatchObject({
      id: persistedMessage.id,
      content: "Delivered once",
      _optimistic: false,
    });
    expect(supabase.rpc).toHaveBeenCalledWith("mark_direct_message_delivered", {
      p_message_id: persistedMessage.id,
    });
    expect(realtimeChannel.send).toHaveBeenCalledWith(expect.objectContaining({
      event: "message_delivered",
      payload: expect.objectContaining({ message_id: persistedMessage.id, recipient_id: recipientId }),
    }));
    unsubscribe();
  });

  it("queues broadcasts until the conversation channel is subscribed", () => {
    let updateStatus;
    const realtimeChannel = {
      topic: `conversation:${conversationId}`,
      send: jest.fn().mockResolvedValue("ok"),
      on: jest.fn(() => realtimeChannel),
      subscribe: jest.fn((callback) => {
        updateStatus = callback;
        return realtimeChannel;
      }),
    };
    supabase.channel.mockReturnValue(realtimeChannel);
    dmMessageService.conversationChannels.clear();
    dmMessageService.channelReady.clear();
    dmMessageService.conversationCallbacks.clear();

    const unsubscribe = dmMessageService.subscribeToConversation(conversationId);
    expect(dmMessageService.channelReady.get(realtimeChannel.topic)).toBeUndefined();
    dmMessageService._sendBroadcast(realtimeChannel, "typing", {
      conversation_id: conversationId,
      userId: senderId,
      isTyping: true,
    });

    expect(realtimeChannel.send).not.toHaveBeenCalled();
    updateStatus("SUBSCRIBED");
    expect(realtimeChannel.send).toHaveBeenCalledWith({
      type: "broadcast",
      event: "typing",
      payload: expect.objectContaining({ isTyping: true }),
    });
    unsubscribe();
  });

  it("keeps only realtime messages received during the load, not stale cached messages", async () => {
    const staleMessage = {
      id: "deleted-message",
      conversation_id: conversationId,
      sender_id: recipientId,
      content: "Deleted message",
      created_at: new Date().toISOString(),
      _realtime: true,
    };
    conversationState.addMessage(conversationId, staleMessage);

    let resolveMessages;
    const messageRows = new Promise((resolve) => {
      resolveMessages = resolve;
    });
    const messagesQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      order: jest.fn(() => messageRows),
    };
    supabase.from.mockReturnValue(messagesQuery);

    const loading = dmMessageService.loadMessages(conversationId);
    await Promise.resolve();
    const arrivingMessage = {
      id: "message-arrived-during-load",
      conversation_id: conversationId,
      sender_id: recipientId,
      content: "Arrived while loading",
      created_at: new Date().toISOString(),
      _realtime: true,
    };
    conversationState.addMessage(conversationId, arrivingMessage);
    resolveMessages({ data: [], error: null });
    await expect(loading).resolves.toEqual([arrivingMessage]);

    expect(conversationState.getMessages(conversationId)).toEqual([arrivingMessage]);
  });

  it("removes a deleted direct message from local state and broadcasts the deletion", async () => {
    conversationState.addMessage(conversationId, {
      id: "message-to-delete",
      conversation_id: conversationId,
      sender_id: senderId,
      content: "Remove this",
      created_at: new Date().toISOString(),
    });
    supabase.rpc.mockResolvedValue({ data: true, error: null });

    await expect(
      dmMessageService.deleteMessage("message-to-delete", senderId, conversationId),
    ).resolves.toBe(true);

    expect(conversationState.getMessages(conversationId)).toEqual([]);
    expect(channel.send).toHaveBeenCalledWith({
      type: "broadcast",
      event: "message_deleted",
      payload: {
        conversation_id: conversationId,
        message_ids: ["message-to-delete"],
      },
    });
  });

  it("removes a deleted message from the other participant's conversation state", () => {
    const handlers = {};
    const realtimeChannel = {
      topic: `conversation:${conversationId}`,
      send: jest.fn().mockResolvedValue("ok"),
      on: jest.fn((type, options, callback) => {
        handlers[`${type}:${options.event}`] = callback;
        return realtimeChannel;
      }),
      subscribe: jest.fn((callback) => {
        callback("SUBSCRIBED");
        return realtimeChannel;
      }),
    };
    supabase.channel.mockReturnValue(realtimeChannel);
    dmMessageService.conversationChannels.clear();
    dmMessageService.conversationCallbacks.clear();
    conversationState.addMessage(conversationId, {
      id: "message-deleted-remotely",
      conversation_id: conversationId,
      sender_id: senderId,
      content: "Remove from both clients",
      created_at: new Date().toISOString(),
    });
    jest.spyOn(console, "log").mockImplementation(() => {});

    const unsubscribe = dmMessageService.subscribeToConversation(conversationId);
    handlers["broadcast:message_deleted"]({
      payload: {
        conversation_id: conversationId,
        message_ids: ["message-deleted-remotely"],
      },
    });

    expect(conversationState.getMessages(conversationId)).toEqual([]);
    unsubscribe();
  });
});
