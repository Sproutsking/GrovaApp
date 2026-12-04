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
});
