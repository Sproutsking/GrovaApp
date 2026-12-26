import { getNotificationHomeTab } from "./homeTabUnreadModel";

describe("home tab unread model", () => {
  it("only assigns explicitly tagged notifications to a home tab", () => {
    expect(getNotificationHomeTab({
      type: "comment",
      metadata: { home_tab: "feed" },
    })).toBe("feed");
    expect(getNotificationHomeTab({
      type: "like",
      metadata: { home_section: "stories" },
    })).toBe("stories");
    expect(getNotificationHomeTab({ type: "comment", metadata: {} })).toBeNull();
    expect(getNotificationHomeTab({
      type: "comment",
      metadata: { home_tab: "messages" },
    })).toBeNull();
  });

  it.each([
    { type: "dm", metadata: {} },
    { type: "new_message", metadata: {} },
    { type: "notification", metadata: { conversation_id: "conversation-1" } },
    { type: "comment", metadata: { home_tab: "feed", category: "messages" } },
  ])("keeps direct-message activity out of home tab notification counts: %o", (notification) => {
    expect(getNotificationHomeTab(notification)).toBeNull();
  });
});
