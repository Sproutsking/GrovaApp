import { supabase } from "../config/supabase";
import communityNotificationService from "./communityNotificationService";

jest.mock("../config/supabase", () => ({
  supabase: { from: jest.fn() },
}));

describe("communityNotificationService", () => {
  beforeEach(() => {
    supabase.from.mockReset();
  });

  it("uses all messages as the default when no community preference exists", async () => {
    const query = {
      select: jest.fn(() => query),
      eq: jest.fn(() => query),
      maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
    };
    supabase.from.mockReturnValue(query);

    await expect(communityNotificationService.getMessageMode("community-1", "user-1"))
      .resolves.toBe("all");
    expect(supabase.from).toHaveBeenCalledWith("community_user_notification_preferences");
  });

  it("rejects unsupported modes before writing preferences", async () => {
    await expect(communityNotificationService.setMessageMode("community-1", "user-1", "email"))
      .rejects.toThrow("Invalid community message notification mode.");
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it("persists a selected community message mode", async () => {
    const query = {
      upsert: jest.fn(() => query),
      select: jest.fn(() => query),
      single: jest.fn().mockResolvedValue({ data: { message_mode: "none" }, error: null }),
    };
    supabase.from.mockReturnValue(query);

    await expect(communityNotificationService.setMessageMode("community-1", "user-1", "none"))
      .resolves.toBe("none");
    expect(query.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        community_id: "community-1",
        user_id: "user-1",
        message_mode: "none",
      }),
      { onConflict: "user_id,community_id" },
    );
  });
});
