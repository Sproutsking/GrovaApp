const DEDUP_WINDOWS_MS = {
  profile_view: 10 * 60 * 1000,
  follow: 30 * 1000,
  like: 10 * 1000,
  comment: 3 * 1000,
  comment_reply: 3 * 1000,
  mention: 10 * 1000,
  share: 10 * 1000,
  unlock: 10 * 1000,
};

function getActorId(notification) {
  return notification.actor_user_id || notification.actor?.id || null;
}

function getDeduplicationKey(notification) {
  const { type, entity_id: entityId, recipient_user_id: recipientId, metadata = {} } = notification;
  const actorId = getActorId(notification);
  if (!actorId || !recipientId || !DEDUP_WINDOWS_MS[type]) return null;

  const eventId = metadata.notification_id || metadata.event_id;
  if (eventId) return `${type}:${recipientId}:${eventId}`;

  const eventDetails = ["comment", "comment_reply"].includes(type)
    ? metadata.comment_id || metadata.reply_id || metadata.comment_preview || notification.message || ""
    : "";
  return [type, recipientId, actorId, entityId || "none", eventDetails].join(":");
}

export function deduplicateNotifications(notifications) {
  const seen = new Map();
  return notifications.filter((notification) => {
    const key = getDeduplicationKey(notification);
    if (!key) return true;

    const createdAt = Date.parse(notification.created_at);
    if (!Number.isFinite(createdAt)) return true;

    const previousAt = seen.get(key);
    if (
      previousAt !== undefined &&
      Math.abs(previousAt - createdAt) <= DEDUP_WINDOWS_MS[notification.type]
    ) {
      return false;
    }

    seen.set(key, createdAt);
    return true;
  });
}
