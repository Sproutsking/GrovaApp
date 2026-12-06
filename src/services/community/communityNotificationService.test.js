import { supabase } from "../config/supabase";
import communityNotificationService, {
  resolveCommunityChannelMode,
} from "./communityNotificationService";

jest.mock("../config/supabase", () => ({
  supabase: { from: jest.fn(), rpc: jest.fn() },
}));

const createQuery = (result) => {
  const query = {
    select: jest.fn(() => query),
    eq: jest.fn(() => query),
    maybeSingle: jest.fn().mockResolvedValue(result),
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return query;
};

describe("communityNotificationService", () => {
  beforeEach(() => {
    supabase.from.mockReset();
    supabase.rpc.mockReset();
  });

  it("uses all messages as the default when no community preference exists", async () => {
    supabase.from
      .mockReturnValueOnce(createQuery({ data: null, error: null }))
      .mockReturnValueOnce(createQuery({ data: [], error: null }));

    await expect(communityNotificationService.getPreferences("community-1", "user-1"))
      .resolves.toEqual({ messageMode: "all", channelModes: {} });
    expect(supabase.from).toHaveBeenNthCalledWith(1, "community_user_notification_preferences");
    expect(supabase.from).toHaveBeenNthCalledWith(2, "community_user_channel_notification_preferences");
  });

  it("lets a channel override the community default and inherits when no override exists", () => {
    expect(resolveCommunityChannelMode("none", "all")).toBe("all");
    expect(resolveCommunityChannelMode("all", "none")).toBe("none");
    expect(resolveCommunityChannelMode("mentions", "inherit")).toBe("mentions");
    expect(resolveCommunityChannelMode(null, "inherit")).toBe("all");
  });

  it("rejects unsupported modes before calling the preference RPC", async () => {
    await expect(communityNotificationService.setPreferences("community-1", {
      messageMode: "email",
    })).rejects.toThrow("Invalid community message notification mode.");
    await expect(communityNotificationService.setPreferences("community-1", {
      channelModes: { "channel-1": "email" },
    })).rejects.toThrow("Invalid channel notification mode.");
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it("persists community defaults and channel overrides in one RPC call", async () => {
    supabase.rpc.mockResolvedValue({ error: null });

    await communityNotificationService.setPreferences("community-1", {
      messageMode: "none",
      channelModes: { "channel-1": "all", "channel-2": "inherit" },
    });

    expect(supabase.rpc).toHaveBeenCalledWith("set_community_notification_preferences", {
      p_community_id: "community-1",
      p_message_mode: "none",
      p_channel_modes: { "channel-1": "all", "channel-2": "inherit" },
    });
  });

  it("persists a personal channel mute through the preference RPC", async () => {
    supabase.rpc.mockResolvedValue({ error: null });

    await expect(communityNotificationService.setChannelMode("community-1", "channel-1", "none"))
      .resolves.toBe("none");
    expect(supabase.rpc).toHaveBeenCalledWith("set_community_notification_preferences", {
      p_community_id: "community-1",
      p_message_mode: null,
      p_channel_modes: { "channel-1": "none" },
    });
  });
});
