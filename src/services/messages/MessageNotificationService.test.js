import messageNotificationService from "./MessageNotificationService";
import dmMessageService from "./dmMessageService";
import conversationState from "./ConversationStateManager";
import { supabase } from "../config/supabase";
import { createDirectMessagePollContent } from "./directMessagePoll";

jest.mock("../config/supabase", () => ({
  supabase: {
    channel: jest.fn(),
    removeChannel: jest.fn(),
    from: jest.fn(),
  },
}));

jest.mock("./callService", () => ({
  __esModule: true,
  default: { on: jest.fn(() => jest.fn()) },
}));

jest.mock("../notifications/pushService", () => ({
  __esModule: true,
  default: {},
}));

jest.mock("./dmMessageService", () => ({
  __esModule: true,
  default: { acknowledgeDelivered: jest.fn().mockResolvedValue(true) },
}));

describe("MessageNotificationService delivery receipts", () => {
  let channel;
  let originalVibrate;
  let originalVisibilityState;

  beforeEach(() => {
    messageNotificationService.cleanup();
    dmMessageService.acknowledgeDelivered.mockReset().mockResolvedValue(true);
    conversationState.reset();
    originalVibrate = Object.getOwnPropertyDescriptor(navigator, "vibrate");
    originalVisibilityState = Object.getOwnPropertyDescriptor(document, "visibilityState");
    channel = {
      on: jest.fn().mockImplementation(function on() { return this; }),
      subscribe: jest.fn().mockReturnThis(),
    };
    supabase.channel.mockReturnValue(channel);
    jest.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    messageNotificationService.cleanup();
    jest.restoreAllMocks();
    jest.useRealTimers();
    if (originalVibrate) Object.defineProperty(navigator, "vibrate", originalVibrate);
    else delete navigator.vibrate;
    if (originalVisibilityState) {
      Object.defineProperty(document, "visibilityState", originalVisibilityState);
    }
  });

  it("acknowledges a persisted incoming message even when its conversation is open", async () => {
    await messageNotificationService.init("recipient-1", jest.fn());
    messageNotificationService.setActiveConversation("conversation-1");

    const insertHandler = channel.on.mock.calls.find(
      ([, filter]) => filter?.event === "INSERT",
    )?.[2];
    expect(insertHandler).toBeDefined();

    await insertHandler({
      new: {
        id: "message-1",
        sender_id: "sender-1",
        conversation_id: "conversation-1",
      },
    });

    expect(dmMessageService.acknowledgeDelivered).toHaveBeenCalledWith("message-1");
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it("updates the inbox preview and unread count when the recipient is not in that chat", async () => {
    conversationState.initConversations([{
      id: "conversation-1",
      user1_id: "recipient-1",
      user2_id: "sender-1",
      user1: { id: "recipient-1" },
      user2: { id: "sender-1" },
      unreadCount: 0,
    }]);
    conversationState.initMessages("conversation-1", []);

    const makeQuery = (data) => ({
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({ data, error: null }),
    });
    supabase.from.mockImplementation((table) => table === "conversations"
      ? makeQuery({ user1_id: "recipient-1", user2_id: "sender-1" })
      : makeQuery({ id: "sender-1", full_name: "Sender", avatar_id: null }));

    await messageNotificationService.init("recipient-1", jest.fn());
    const insertHandler = channel.on.mock.calls.find(
      ([, filter]) => filter?.event === "INSERT",
    )?.[2];

    await insertHandler({
      new: {
        id: "message-1",
        sender_id: "sender-1",
        conversation_id: "conversation-1",
        content: "Hello",
        created_at: new Date().toISOString(),
      },
    });

    expect(conversationState.getConversation("conversation-1")).toMatchObject({
      lastMessage: expect.objectContaining({ id: "message-1", content: "Hello" }),
      unreadCount: 1,
    });
  });

  it("shows a foreground DM push as a reply-capable toast and deduplicates realtime delivery", async () => {
    jest.useFakeTimers();
    const addToast = jest.fn();
    await messageNotificationService.init("recipient-1", addToast);

    messageNotificationService.handleDmPush({
      title: "Sender",
      body: "Hello from push",
      data: {
        type: "dm",
        notification_id: "dm_message-1",
        actor_user_id: "sender-1",
        conversation_id: "conversation-1",
        message: "Hello from push",
      },
    });
    messageNotificationService.triggerDmToast({
      messageId: "message-1",
      conversationId: "conversation-1",
      senderId: "sender-1",
      senderName: "Sender",
      message: "Hello from push",
    });

    expect(addToast).toHaveBeenCalledTimes(1);
    expect(addToast).toHaveBeenCalledWith(expect.objectContaining({
      id: "dm_message-1",
      type: "dm",
      title: "Sender",
      message: "Hello from push",
      conversationId: "conversation-1",
      senderId: "sender-1",
      currentUserId: "recipient-1",
    }));
  });

  it("uses the Xeevia vibration pattern for focused foreground messages", async () => {
    jest.useFakeTimers();
    const vibrate = jest.fn();
    Object.defineProperty(navigator, "vibrate", {
      configurable: true,
      value: vibrate,
    });
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    jest.spyOn(document, "hasFocus").mockReturnValue(true);

    await messageNotificationService.init("recipient-1", jest.fn());
    messageNotificationService.triggerDmToast({
      messageId: "message-2",
      conversationId: "conversation-2",
      senderId: "sender-1",
      message: "Another message",
    });

    expect(vibrate).toHaveBeenCalledWith([120, 70, 120, 70, 280]);
  });

  it("uses a readable poll summary in DM notifications", async () => {
    const addToast = jest.fn();
    await messageNotificationService.init("recipient-1", addToast);

    messageNotificationService.triggerDmToast({
      messageId: "poll-message-1",
      conversationId: "conversation-1",
      senderId: "sender-1",
      message: createDirectMessagePollContent("Pick a winner", ["A", "B"]),
    });

    expect(addToast).toHaveBeenCalledWith(expect.objectContaining({
      message: "📊 Poll: Pick a winner",
    }));
  });
});
