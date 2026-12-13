const ACCOUNT_NOTIFICATION_TYPES = new Set(["milestone_followers", "payment_confirmed"]);
const PROFILE_NOTIFICATION_TYPES = new Set(["follow", "profile_view"]);
const GENERIC_CONTENT_NOTIFICATION_TYPES = new Set([
  "like",
  "comment",
  "comment_reply",
  "mention",
  "share",
]);
const FIXED_CONTENT_TYPES = {
  new_post: "post",
  new_reel: "reel",
  new_story: "story",
  unlock: "story",
  story_unlocked_by_you: "story",
};

function normalizeContentType(contentType) {
  const rawType = String(contentType || "").toLowerCase();
  const normalized = {
    posts: "post",
    reels: "reel",
    stories: "story",
  }[rawType] || rawType;
  return ["post", "reel", "story"].includes(normalized) ? normalized : null;
}

function getSafeInternalContentUrl(value) {
  if (typeof value !== "string" || !value.trim()) return null;

  try {
    const url = new URL(value, "https://app.xeevia.com");
    if (url.origin !== "https://app.xeevia.com") return null;
    if (!/^\/(post|reel|story)\/[^/]+$/.test(url.pathname)) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

export function getNotificationDestination(notification) {
  if (!notification) return null;

  const { type, entity_id: entityId, metadata = {} } = notification;
  const actorId = notification.actor?.id || notification.actor_user_id;

  if (PROFILE_NOTIFICATION_TYPES.has(type)) {
    return actorId ? `/profile/${encodeURIComponent(actorId)}` : null;
  }
  if (ACCOUNT_NOTIFICATION_TYPES.has(type)) return "/account";

  const contentId = entityId || metadata.content_id;
  const fixedContentType = FIXED_CONTENT_TYPES[type];
  if (fixedContentType && contentId) {
    return `/${fixedContentType}/${encodeURIComponent(contentId)}`;
  }

  if (GENERIC_CONTENT_NOTIFICATION_TYPES.has(type)) {
    const metadataUrl = getSafeInternalContentUrl(metadata.url);
    if (metadataUrl) return metadataUrl;

    const contentType = normalizeContentType(metadata.content_type || metadata.contentType) || "post";
    return contentId ? `/${contentType}/${encodeURIComponent(contentId)}` : null;
  }

  return null;
}

export function getNotificationDestinationLabel(notification) {
  const destination = getNotificationDestination(notification);
  if (!destination) return null;
  if (destination === "/account") return "Account";

  const destinationType = destination.split("/")[1];
  if (destinationType === "profile") return "Profile";
  if (destinationType === "reel") return "Reel";
  if (destinationType === "story") return "Story";
  return "Post";
}
