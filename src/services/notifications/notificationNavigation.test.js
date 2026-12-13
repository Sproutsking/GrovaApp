import {
  getNotificationDestination,
  getNotificationDestinationLabel,
} from "./notificationNavigation";

describe("notification navigation", () => {
  it("opens the actor profile for follow and profile-view notifications", () => {
    expect(getNotificationDestination({
      type: "follow",
      actor: { id: "actor-id" },
    })).toBe("/profile/actor-id");
    expect(getNotificationDestination({
      type: "profile_view",
      actor_user_id: "viewer-id",
    })).toBe("/profile/viewer-id");
  });

  it.each([
    ["new_post", "/post/content-id", "Post"],
    ["new_reel", "/reel/content-id", "Reel"],
    ["new_story", "/story/content-id", "Story"],
    ["unlock", "/story/content-id", "Story"],
  ])("routes %s to its matching content", (type, expected, label) => {
    const notification = { type, entity_id: "content-id" };
    expect(getNotificationDestination(notification)).toBe(expected);
    expect(getNotificationDestinationLabel(notification)).toBe(label);
  });

  it.each([
    ["post", "/post/post-id", "Post"],
    ["reel", "/reel/reel-id", "Reel"],
    ["story", "/story/story-id", "Story"],
  ])("uses content metadata for generic engagement destinations", (contentType, expected, label) => {
    const notification = {
      type: "like",
      entity_id: `${contentType}-id`,
      metadata: { content_type: contentType },
    };
    expect(getNotificationDestination(notification)).toBe(expected);
    expect(getNotificationDestinationLabel(notification)).toBe(label);
  });

  it("prefers a valid internal content URL and rejects external destinations", () => {
    expect(getNotificationDestination({
      type: "share",
      entity_id: "content-id",
      metadata: { url: "/reel/shared-id?source=notification" },
    })).toBe("/reel/shared-id?source=notification");
    expect(getNotificationDestination({
      type: "share",
      entity_id: "content-id",
      metadata: { url: "https://example.com/reel/shared-id" },
    })).toBe("/post/content-id");
  });

  it("routes account events and leaves incomplete content events without a destination", () => {
    expect(getNotificationDestination({ type: "payment_confirmed" })).toBe("/account");
    expect(getNotificationDestination({ type: "comment" })).toBeNull();
  });
});
