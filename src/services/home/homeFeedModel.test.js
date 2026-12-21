import { HOME_FEED_MODEL, rankHomeFeedItems } from "./homeFeedModel";

const item = (id, createdAt, category = "general", type = "post") => ({
  id,
  type,
  category,
  created_at: new Date(createdAt).toISOString(),
});

describe("rankHomeFeedItems", () => {
  const items = [
    item("newest", "2026-12-21T12:00:00Z"),
    item("recent", "2026-12-20T12:00:00Z"),
    item("older-a", "2026-12-19T12:00:00Z", "music"),
    item("older-b", "2026-12-18T12:00:00Z", "music"),
    item("oldest", "2026-12-17T12:00:00Z"),
  ];

  test("Latest First preserves strict newest-first order", () => {
    expect(rankHomeFeedItems(items, HOME_FEED_MODEL.LATEST).map(({ id }) => id))
      .toEqual(["newest", "recent", "older-a", "older-b", "oldest"]);
  });

  test("every model keeps every unique post and reel, and Fresh Mix resurfaces older content", () => {
    const mixed = [
      ...Array.from({ length: 16 }, (_, index) =>
        item(`post-${index}`, `2026-12-${String(21 - index).padStart(2, "0")}T12:00:00Z`)),
      item("reel-1", "2026-12-01T12:00:00Z", "music", "reel"),
      item("reel-2", "2026-11-30T12:00:00Z", "sports", "reel"),
    ];

    Object.values(HOME_FEED_MODEL).forEach((model) => {
      const ranked = rankHomeFeedItems(mixed, model);
      expect(ranked).toHaveLength(mixed.length);
      expect(new Set(ranked.map(({ type, id }) => `${type}:${id}`)).size).toBe(mixed.length);
    });

    const balanced = rankHomeFeedItems(mixed, HOME_FEED_MODEL.FRESH_MIX);
    expect(balanced[7].id).toBe("post-14");
    expect(balanced.some(({ type }) => type === "reel")).toBe(true);
  });

  test("Interest ordering only changes order within the same day", () => {
    const sameDay = [
      item("preferred", "2026-12-21T10:00:00Z", "music"),
      item("newer-default", "2026-12-21T11:00:00Z", "general"),
      item("yesterday", "2026-12-20T23:59:00Z", "music"),
    ];

    expect(rankHomeFeedItems(
      sameDay,
      HOME_FEED_MODEL.INTEREST,
      (category) => category === "music" ? 1 : 0,
    ).map(({ id }) => id)).toEqual(["preferred", "newer-default", "yesterday"]);
  });

  test("deduplicates items by content type and ID without dropping post/reel ID collisions", () => {
    const ranked = rankHomeFeedItems([
      item("same-id", "2026-12-21T12:00:00Z", "general", "post"),
      item("same-id", "2026-12-20T12:00:00Z", "general", "post"),
      item("same-id", "2026-12-19T12:00:00Z", "general", "reel"),
    ]);

    expect(ranked.map(({ type, id }) => `${type}:${id}`)).toEqual(["post:same-id", "reel:same-id"]);
  });
});
