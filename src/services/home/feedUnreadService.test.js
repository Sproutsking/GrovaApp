import feedUnreadService from "./feedUnreadService";

describe("feedUnreadService", () => {
  it("baselines existing items and counts only later content newer than the watermark", () => {
    const userId = `baseline-${Date.now()}`;
    const oldItem = {
      id: "old-post",
      type: "post",
      created_at: "2025-01-01T00:00:00.000Z",
    };
    const baselineItem = {
      id: "baseline-post",
      type: "post",
      created_at: "2025-01-02T00:00:00.000Z",
    };

    expect(feedUnreadService.observeItems(userId, "feed", [baselineItem])).toBe(0);
    expect(feedUnreadService.observeItems(userId, "feed", [oldItem, baselineItem])).toBe(0);
    expect(feedUnreadService.observeItems(userId, "feed", [
      oldItem,
      baselineItem,
      { id: "new-post", type: "post", created_at: "2025-01-03T00:00:00.000Z" },
    ])).toBe(1);
  });

  it("clears an unread item after it is marked seen", () => {
    const userId = `seen-${Date.now()}`;
    feedUnreadService.observeItems(userId, "stories", [
      { id: "baseline-story", type: "story", created_at: "2025-01-01T00:00:00.000Z" },
    ]);
    const story = { id: "new-story", type: "story", created_at: "2025-01-02T00:00:00.000Z" };

    expect(feedUnreadService.observeItems(userId, "stories", [story])).toBe(1);
    expect(feedUnreadService.markSeen(userId, "stories", "story:new-story")).toBe(0);
  });

  it("counts only posts and reels in the Feed section", () => {
    const userId = `feed-types-${Date.now()}`;
    const baseline = {
      id: "baseline-post",
      type: "post",
      created_at: "2025-01-01T00:00:00.000Z",
    };
    const message = {
      id: "message-1",
      type: "dm",
      created_at: "2025-01-04T00:00:00.000Z",
    };

    expect(feedUnreadService.observeItems(userId, "feed", [baseline, message])).toBe(0);
    expect(feedUnreadService.observeItems(userId, "feed", [baseline, message, {
      id: "new-reel",
      type: "reel",
      created_at: "2025-01-02T00:00:00.000Z",
    }])).toBe(1);
    expect(feedUnreadService.observeItems(userId, "feed", [baseline, message])).toBe(1);
  });

  it("drops legacy message keys from the persisted Feed badge count", () => {
    const userId = `feed-legacy-${Date.now()}`;
    localStorage.setItem(`xeevia-feed-unread:v1:${userId}:feed`, JSON.stringify({
      initialized: true,
      knownIds: ["post:known-post", "dm:known-message"],
      unreadIds: ["dm:unread-message"],
      watermark: Date.parse("2025-01-02T00:00:00.000Z"),
    }));

    expect(feedUnreadService.observeItems(userId, "feed", [{
      id: "known-post",
      type: "post",
      created_at: "2025-01-01T00:00:00.000Z",
    }])).toBe(0);
  });
});
