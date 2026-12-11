import dmMessageService from "./dmMessageService";
import conversationState from "./ConversationStateManager";
import { supabase } from "../config/supabase";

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
    dmMessageService._seenBroadcastIds.clear();
    dmMessageService.conversationChannels.clear();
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
});
