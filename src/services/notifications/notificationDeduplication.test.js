import { deduplicateNotifications } from "./notificationDeduplication";

const makeNotification = (overrides = {}) => ({
  id: "notification-1",
  type: "profile_view",
  recipient_user_id: "profile-owner",
  actor_user_id: "viewer",
  entity_id: null,
  message: "Someone viewed your profile",
  metadata: {},
  created_at: "2026-12-12T12:00:00.000Z",
  ...overrides,
});

describe("deduplicateNotifications", () => {
  it("collapses repeated profile-view notifications from the same person within ten minutes", () => {
    const first = makeNotification();
    const duplicate = makeNotification({
      id: "notification-2",
      created_at: "2026-12-12T12:04:00.000Z",
    });

    expect(deduplicateNotifications([first, duplicate])).toEqual([first]);
  });

  it("keeps a later profile view and views from different people", () => {
    const first = makeNotification();
    const later = makeNotification({
      id: "notification-2",
      created_at: "2026-12-12T12:11:00.000Z",
    });
    const otherViewer = makeNotification({
      id: "notification-3",
      actor_user_id: "another-viewer",
      created_at: first.created_at,
    });

    expect(deduplicateNotifications([first, later, otherViewer])).toEqual([
      first,
      later,
      otherViewer,
    ]);
  });

  it("does not collapse distinct comments by one person on the same post", () => {
    const first = makeNotification({
      type: "comment",
      entity_id: "post-1",
      message: "Alex commented: Nice!",
      metadata: { comment_id: "comment-1" },
    });
    const second = makeNotification({
      ...first,
      id: "notification-2",
      metadata: { comment_id: "comment-2" },
      created_at: "2026-12-12T12:00:01.000Z",
    });

    expect(deduplicateNotifications([first, second])).toEqual([first, second]);
  });

  it("collapses a repeated like but preserves financial notifications", () => {
    const like = makeNotification({ type: "like", entity_id: "post-1" });
    const duplicateLike = makeNotification({
      ...like,
      id: "notification-2",
      created_at: "2026-12-12T12:00:05.000Z",
    });
    const payment = makeNotification({
      id: "notification-3",
      type: "payment_confirmed",
      created_at: like.created_at,
    });

    expect(deduplicateNotifications([like, duplicateLike, payment])).toEqual([like, payment]);
  });

  it("collapses duplicate follow events without merging different followers", () => {
    const first = makeNotification({
      type: "follow",
      message: "Alex started following you",
    });
    const duplicate = makeNotification({
      ...first,
      id: "notification-2",
      created_at: "2026-12-12T12:00:10.000Z",
    });
    const anotherFollower = makeNotification({
      ...first,
      id: "notification-3",
      actor_user_id: "another-viewer",
      created_at: first.created_at,
    });

    expect(deduplicateNotifications([first, duplicate, anotherFollower])).toEqual([
      first,
      anotherFollower,
    ]);
  });
});
