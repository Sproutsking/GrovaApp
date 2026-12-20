const STATUS_REPLY_PREFIX = "[[status-reply:v1:";
const STATUS_REPLY_END = "]]\n";
const LEGACY_STATUS_REPLY_PREFIX = "↩ Replying to status: \"";

export const createStatusReplyMessage = (status, replyText) => {
  const author = status?.profile?.full_name
    || status?.profile?.username
    || status?.username
    || "Someone";
  const avatarId = status?.profile?.avatar_id
    || status?.profile?.avatar_url
    || status?.profile?.avatarUrl
    || "";
  const text = typeof status?.text === "string" ? status.text.slice(0, 180) : "";
  const mediaType = ["image", "video"].includes(status?.media_type)
    ? status.media_type
    : status?.image_id ? "image" : "text";
  const metadata = { author, avatarId, text, mediaType };

  return `${STATUS_REPLY_PREFIX}${encodeURIComponent(JSON.stringify(metadata))}${STATUS_REPLY_END}${String(replyText || "")}`;
};

const parseLegacyStatusReply = (content) => {
  if (content.startsWith(LEGACY_STATUS_REPLY_PREFIX)) {
    const text = content.slice(LEGACY_STATUS_REPLY_PREFIX.length).replace(/"$/, "");
    return { author: "", avatarId: "", text, mediaType: "text", replyText: "" };
  }

  const header = content.match(/^↩ Replied to @(.+?)'s status /);
  if (!header) return null;

  const separatorIndex = content.lastIndexOf(":\n\n");
  if (separatorIndex < header[0].length) return null;
  const preview = content.slice(header[0].length, separatorIndex).trim();
  const text = preview.startsWith("\"") && preview.endsWith("\"")
    ? preview.slice(1, -1)
    : preview;

  return {
    author: header[1],
    avatarId: "",
    text,
    mediaType: text.includes("video status") ? "video" : text.includes("photo status") ? "image" : "text",
    replyText: content.slice(separatorIndex + 3),
  };
};

export const parseStatusReplyMessage = (content) => {
  if (typeof content !== "string") return null;

  if (!content.startsWith(STATUS_REPLY_PREFIX)) {
    return parseLegacyStatusReply(content);
  }

  const endIndex = content.indexOf(STATUS_REPLY_END, STATUS_REPLY_PREFIX.length);
  if (endIndex < 0) return null;

  try {
    const metadata = JSON.parse(decodeURIComponent(
      content.slice(STATUS_REPLY_PREFIX.length, endIndex),
    ));
    if (!metadata || typeof metadata !== "object") return null;

    return {
      author: typeof metadata.author === "string" ? metadata.author : "",
      avatarId: typeof metadata.avatarId === "string" ? metadata.avatarId : "",
      text: typeof metadata.text === "string" ? metadata.text : "",
      mediaType: ["image", "video"].includes(metadata.mediaType) ? metadata.mediaType : "text",
      replyText: content.slice(endIndex + STATUS_REPLY_END.length),
    };
  } catch {
    return null;
  }
};

export const getStatusReplyPreview = (content) => {
  const statusReply = parseStatusReplyMessage(content);
  if (!statusReply) return null;

  const statusText = statusReply.text
    || (statusReply.mediaType === "video"
      ? "Video status"
      : statusReply.mediaType === "image" ? "Photo status" : "Status");
  const replyText = statusReply.replyText.trim();
  return `Status reply: ${statusText}${replyText ? ` — ${replyText}` : ""}`;
};
