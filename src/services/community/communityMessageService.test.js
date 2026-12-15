import { supabase } from "../config/supabase";
import communityState from "./CommunityStateManager";
import communityMessageService from "./communityMessageService";
import pushService from "../notifications/pushService";
import roleService from "./roleService";

jest.mock("../config/supabase", () => ({
  supabase: {
    from: jest.fn(),
    rpc: jest.fn().mockResolvedValue({ data: [], error: null }),
  },
}));

jest.mock("../notifications/pushService", () => ({
  __esModule: true,
  default: { sendPushToUser: jest.fn() },
}));

jest.mock("./roleService", () => ({
  __esModule: true,
  default: { getChannelPermissions: jest.fn() },
}));

jest.mock("../messages/messageDeletionService", () => ({
  __esModule: true,
  default: { getHiddenMessageIds: jest.fn().mockResolvedValue([]) },
}));

const createQuery = (result) => {
  const query = {
    select: jest.fn(() => query),
    eq: jest.fn(() => query),
    is: jest.fn(() => query),
    or: jest.fn(() => query),
    order: jest.fn(() => query),
    limit: jest.fn(() => query),
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return query;
};

const message = (id, createdAt) => ({
  id,
  channel_id: "channel-1",
  user_id: "user-1",
  created_at: createdAt,
  content: id,
  user: { id: "user-1", username: "member" },
});

describe("communityMessageService message pagination", () => {
  beforeEach(() => {
    communityState.reset();
    supabase.from.mockReset();
    supabase.rpc.mockReset().mockResolvedValue({ data: [], error: null });
    roleService.getChannelPermissions.mockReset();
    pushService.sendPushToUser.mockReset().mockResolvedValue({ sent: 1 });
  });

  it("loads only the latest 50 messages and keeps them chronologically ordered", async () => {
    const rows = Array.from({ length: 50 }, (_, index) => {
      const number = 50 - index;
      return message(`message-${number}`, `2026-01-01T00:00:${String(number).padStart(2, "0")}.000Z`);
    });
    const query = createQuery({ data: rows, error: null });
    supabase.from.mockReturnValue(query);

    const result = await communityMessageService.loadMessages("channel-1");

    expect(query.limit).toHaveBeenCalledWith(50);
    expect(query.order).toHaveBeenNthCalledWith(1, "created_at", { ascending: false });
    expect(result.hasMore).toBe(true);
    expect(result.messages).toHaveLength(50);
    expect(result.messages[0].id).toBe("message-1");
    expect(result.messages[49].id).toBe("message-50");
  });

  it("fetches messages before the current oldest cursor and merges them into state", async () => {
    const oldestLoaded = message("message-3", "2026-01-01T00:00:03.000Z");
    communityState.initMessages("channel-1", [oldestLoaded]);
    const query = createQuery({
      data: [
        message("message-2", "2026-01-01T00:00:02.000Z"),
        message("message-1", "2026-01-01T00:00:01.000Z"),
      ],
      error: null,
    });
    supabase.from.mockReturnValue(query);

    const result = await communityMessageService.loadOlderMessages("channel-1", oldestLoaded);

    expect(query.or).toHaveBeenCalledWith(
      "created_at.lt.2026-01-01T00:00:03.000Z,and(created_at.eq.2026-01-01T00:00:03.000Z,id.lt.message-3)",
    );
    expect(result.hasMore).toBe(false);
    expect(result.messages.map((item) => item.id)).toEqual(["message-1", "message-2", "message-3"]);
    expect(communityState.getMessages("channel-1")).toEqual(result.messages);
  });

  it("propagates database errors instead of returning an empty history", async () => {
    const query = createQuery({ data: null, error: new Error("query failed") });
    supabase.from.mockReturnValue(query);
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

    await expect(communityMessageService.loadMessages("channel-1")).rejects.toThrow("query failed");

    errorSpy.mockRestore();
  });

  it("sends a community message push to other members but not the sender", async () => {
    const query = createQuery({
      data: [
        { user_id: "sender-1" },
        { user_id: "recipient-1" },
        { user_id: "recipient-2" },
      ],
      error: null,
    });
    supabase.from.mockReturnValue(query);

    await communityMessageService._triggerCommunityMessagePush({
      channelId: "channel-1",
      communityId: "community-1",
      messageId: "message-1",
      senderId: "sender-1",
      content: "Hello community",
      channelName: "general",
    });

    expect(supabase.from).toHaveBeenCalledWith("community_members");
    expect(pushService.sendPushToUser).toHaveBeenCalledTimes(2);
    expect(pushService.sendPushToUser).toHaveBeenCalledWith(expect.objectContaining({
      recipientUserId: "recipient-1",
      actorUserId: "sender-1",
      type: "community_message",
      entityId: "message-1",
      message: "Hello community",
      metadata: expect.objectContaining({
        community_id: "community-1",
        channel_id: "channel-1",
        channel_name: "general",
        url: "/community/community-1?channel=channel-1",
      }),
    }));
  });

  it("starts community push delivery after the message is saved", async () => {
    const memberQuery = createQuery({
      data: [{ user_id: "recipient-1" }],
      error: null,
    });
    supabase.from.mockReturnValue(memberQuery);
    supabase.rpc.mockResolvedValue({
      data: { id: "message-2", channel_id: "channel-1", user_id: "sender-1" },
      error: null,
    });

    await communityMessageService.saveToDatabase(
      "channel-1",
      "sender-1",
      "A saved message",
      "temp-1",
      { id: "sender-1", username: "sender" },
      null,
      [],
      "community-1",
      { name: "general" },
    );
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(pushService.sendPushToUser).toHaveBeenCalledWith(expect.objectContaining({
      recipientUserId: "recipient-1",
      type: "community_message",
      entityId: "message-2",
    }));
  });

  it("requires voice-note permission even when general file uploads are allowed", async () => {
    roleService.getChannelPermissions.mockResolvedValue({
      attachFiles: true,
      sendVoiceNotes: false,
      manageChannels: false,
    });

    await expect(communityMessageService.sendMessage(
      "channel-1",
      "sender-1",
      "Attachment",
      {
        user: { id: "sender-1", username: "sender" },
        attachments: [{ type: "audio", voiceNote: true }],
        communityId: "community-1",
        channel: { id: "channel-1" },
      },
    )).rejects.toThrow("You do not have permission to send voice notes in this channel");

    expect(supabase.rpc).not.toHaveBeenCalled();
  });
});
