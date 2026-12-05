const HOME_TABS = new Set([
  "feed",
  "stories",
  "news",
  "culture",
  "clips",
  "alpha",
  "tokens",
  "signals",
  "live",
  "events",
  "network",
]);

const DIRECT_MESSAGE_TYPES = new Set([
  "chat_message",
  "direct_message",
  "direct_message_received",
  "dm",
  "group_message",
  "message",
  "message_received",
  "new_message",
]);

const DIRECT_MESSAGE_CATEGORIES = new Set(["dm", "direct_message", "messages"]);

export function isDirectMessageNotification(notification) {
  const type = String(notification?.type || "").toLowerCase();
  const metadata = notification?.metadata || {};
  const category = String(metadata.category || "").toLowerCase();

  return DIRECT_MESSAGE_TYPES.has(type)
    || DIRECT_MESSAGE_CATEGORIES.has(category)
    || Boolean(metadata.conversation_id || metadata.direct_message_id);
}

export function getNotificationHomeTab(notification) {
  if (!notification || isDirectMessageNotification(notification)) return null;

  const metadata = notification.metadata || {};
  const tab = metadata.home_tab || metadata.home_section;
  return HOME_TABS.has(tab) ? tab : null;
}

export function isHomeActivityNotification(notification) {
  const metadata = notification?.metadata || {};
  const type = String(notification?.type || "");
  const isWallet = metadata.category === "wallet"
    || metadata.category === "paywave"
    || Boolean(metadata.pw_type);
  const isCommunity = Boolean(metadata.community_id || metadata.channel_id)
    || type.startsWith("community_");

  return !isWallet && !isCommunity && !isDirectMessageNotification(notification);
}
