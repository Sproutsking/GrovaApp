import {
  getNotificationHomeTab,
  isHomeActivityNotification,
} from "./homeTabUnreadModel";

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
  ])("keeps direct-message activity out of home feed counts: %o", (notification) => {
    expect(getNotificationHomeTab(notification)).toBeNull();
    expect(isHomeActivityNotification(notification)).toBe(false);
  });

  it("keeps non-message social activity eligible for the Home badge", () => {
    expect(isHomeActivityNotification({
      type: "comment",
      metadata: { content_type: "post" },
    })).toBe(true);
  });
});
