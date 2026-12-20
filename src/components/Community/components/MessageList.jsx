// components/Community/components/MessageList.jsx - 0.5PX SHIFT UP ⚡
import React from "react";
import ReactDOM from "react-dom";
import { ChevronLeft, ChevronRight, MoreVertical, Reply } from "lucide-react";
import mediaUrlService from "../../../services/shared/mediaUrlService";
import LinkifiedText, { SharedContentMessage, getExternalUrls, parseSharedContent } from "../../Shared/LinkifiedText";
import { getBoostNameDesign } from "../../../services/boost/boostThemes";
import { VerifiedBadgeCircle } from "../../Shared/VerifiedBadges";
import { MessageReactionArea } from "./ReactionSystem";
import WelcomeMemberCard, { getWelcomeMemberId } from "../verification/WelcomeMemberCard";
import { COMMUNITY_MENTION_PATTERN, resolveCommunityMention } from "../communityMentions";
import MessageStatusIcon from "../../Messages/MessageStatusIcon";
import { AudioMessagePlayer } from "../../Messages/VoiceNotePlayer";
import DirectMessagePoll from "../../Messages/DirectMessagePoll";
import { parseDirectMessagePoll } from "../../../services/messages/directMessagePoll";
import { parseStatusReplyMessage } from "../../../services/messages/statusReplyMessage";

const ANNOUNCEMENT_BORDER_STYLES = new Set(["solid", "double", "dashed", "glow"]);
const ANNOUNCEMENT_COLORS = new Set(["#9cff00", "#38bdf8", "#f59e0b", "#f472b6", "#a78bfa"]);

const parseAnnouncementMetadata = (token) => {
  const fallback = { title: token || "", borderStyle: "solid", borderColor: "#9cff00" };
  try {
    const parsed = JSON.parse(decodeURIComponent(token));
    return {
      title: String(parsed.title || ""),
      borderStyle: ANNOUNCEMENT_BORDER_STYLES.has(parsed.borderStyle) ? parsed.borderStyle : fallback.borderStyle,
      borderColor: ANNOUNCEMENT_COLORS.has(parsed.borderColor) ? parsed.borderColor : fallback.borderColor,
    };
  } catch {
    return fallback;
  }
};

const parsePostReplyMetadata = (token) => {
  try {
    const parsed = JSON.parse(decodeURIComponent(token));
    return {
      title: String(parsed.title || "Announcement"),
      body: String(parsed.body || ""),
      channelName: String(parsed.channelName || "announcements"),
      channelId: parsed.channelId || null,
      messageId: parsed.messageId || null,
      postId: parsed.postId || null,
      externalPost: Boolean(parsed.externalPost),
      borderColor: ANNOUNCEMENT_COLORS.has(parsed.borderColor) ? parsed.borderColor : "#9cff00",
      borderStyle: ANNOUNCEMENT_BORDER_STYLES.has(parsed.borderStyle) ? parsed.borderStyle : "solid",
    };
  } catch {
    return { title: "Announcement", body: "", channelName: "announcements", channelId: null, messageId: null, postId: null, externalPost: false, borderColor: "#9cff00", borderStyle: "solid" };
  }
};

const getMessageAttachments = (message) => (
  Array.isArray(message?.attachments) && message.attachments.length
    ? message.attachments
    : message?.media_url ? [{ url: message.media_url, type: message.media_type || "file", name: "Attachment" }] : []
);

const MessageAttachments = ({ message, onImageClick }) => {
  const items = getMessageAttachments(message);
  const imageItems = items.filter((item) => item?.type === "image");
  const galleryItems = imageItems.filter((item) => item?.url);
  const firstImageIndex = items.findIndex((item) => item?.type === "image");
  const [imageRatios, setImageRatios] = React.useState({});
  if (!items.length) return null;
  const renderImage = (item, index, imageCount, hiddenCount = 0) => {
    const key = `${item.url || item.id || item.name}-${index}`;
    if (!item.url) {
      return (
        <div
          key={key}
          className={`msg-image-item${imageCount === 1 ? " single" : ""} pending`}
          role="status"
          aria-label="Image uploading"
        >
          <span className="msg-image-frame" style={imageCount === 1 ? { aspectRatio: imageRatios[key] || "4 / 3" } : undefined}>
            <span className="msg-attachment-placeholder">Uploading image…</span>
          </span>
        </div>
      );
    }
    const knownRatio = item.width && item.height ? `${item.width} / ${item.height}` : null;
    return (
      <button
        key={key}
        type="button"
        className={`msg-image-item${imageCount === 1 ? " single" : ""}`}
        onClick={(event) => { event.stopPropagation(); onImageClick?.(galleryItems, galleryItems.indexOf(item)); }}
        aria-label={hiddenCount ? `Open image, and ${hiddenCount} more images` : "Open image in full size"}
        title={hiddenCount ? `View ${hiddenCount + 1} images` : "Open image in full size"}
      >
        <span className="msg-image-frame" style={imageCount === 1 ? { aspectRatio: imageRatios[key] || knownRatio || "4 / 3" } : undefined}>
          <img
            src={item.url}
            alt={item.name && item.name !== "Attachment" ? item.name : "Message image"}
            onLoad={(event) => {
              const { naturalWidth, naturalHeight } = event.currentTarget;
              if (!naturalWidth || !naturalHeight) return;
              const ratio = `${naturalWidth} / ${naturalHeight}`;
              setImageRatios((current) => current[key] === ratio ? current : { ...current, [key]: ratio });
            }}
            loading="lazy"
          />
          {hiddenCount > 0 && <span className="msg-image-more">+{hiddenCount}</span>}
        </span>
      </button>
    );
  };
  return (
    <div className="msg-attachments">
      {items.map((item, index) => {
        const url = item?.url;
        if (item.type === "image") {
          if (index !== firstImageIndex) return null;
          const visibleImages = imageItems.slice(0, 4);
          const hiddenCount = Math.max(0, imageItems.length - visibleImages.length);
          return (
            <div className={`msg-image-grid${imageItems.length === 1 ? " single" : imageItems.length === 2 ? " two" : imageItems.length === 3 ? " three" : ""}`} key="message-image-grid">
              {visibleImages.map((image, imageIndex) => renderImage(
                image,
                items.indexOf(image),
                imageItems.length,
                hiddenCount > 0 && imageIndex === 3 ? hiddenCount : 0,
              ))}
            </div>
          );
        }
        if (!url) {
          if (item?.pending) {
            return <div key={`${item.id || item.name}-${index}`} className="msg-attachment-pending" role="status">Uploading {item.name || "attachment"}…</div>;
          }
          return null;
        }
        if (item.type === "audio") {
          return <AudioMessagePlayer key={`${url}-${index}`} src={url} duration={item.duration} waveform={item.waveform} />;
        }
        if (item.type === "video") return <video key={`${url}-${index}`} src={url} controls preload="metadata" style={{ display: "block", width: "100%", maxHeight: 360, borderRadius: 10 }} />;
        return <a key={`${url}-${index}`} href={url} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", maxWidth: "100%", color: "#bef264", overflowWrap: "anywhere" }}>{item.name || "Download attachment"}</a>;
      })}
    </div>
  );
};

export const formatUnreadDividerLabel = (timestamp, now = new Date()) => {
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return "UNREAD MESSAGES";

  const time = `${date.getHours() % 12 || 12}:${String(date.getMinutes()).padStart(2, "0")} ${date.getHours() >= 12 ? "PM" : "AM"}`;
  if (date.toDateString() === now.toDateString()) return `TODAY · ${time}`;

  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return `YESTERDAY · ${time}`;

  const options = { month: "short", day: "numeric" };
  if (date.getFullYear() !== now.getFullYear()) options.year = "numeric";
  return `${date.toLocaleDateString(undefined, options).toUpperCase()} · ${time}`;
};

const MessageList = ({
  messages,
  pendingMessages,
  loading,
  userId,
  currentUser,
  messagesEndRef,
  onContextMenu,
  onReactionClick,
  canAddReactions = true,
  onProfileClick,
  onReply,
  onChannelMention,
  onRoleMention,
  onNavigate,
  getMessageStatus,
  channelType,
  avatarSize = 32,
  onMessageClick,
  onMessageLongPress,
  selectionMode = false,
  selectedMessageIds = [],
  onToggleMessageSelection,
  onPostNavigate,
  onReplyNavigate,
  communityId,
  community,
  communityMembers = [],
  communityRoles = [],
  communityChannels = [],
  onWelcomeProfileClick,
  onWelcomeIntroduce,
  onWelcomeBrowse,
  newMessageId,
  messageMode = "community",
  hasOlderMessages = false,
  loadingOlderMessages = false,
  olderMessagesError = "",
  onLoadOlderMessages,
}) => {
  const formatTime = (timestamp) => {
    if (!timestamp) return "";
    const date = new Date(timestamp);
    const hours = date.getHours() % 12 || 12;
    const minutes = String(date.getMinutes()).padStart(2, "0");
    return `${hours}:${minutes} ${date.getHours() >= 12 ? "PM" : "AM"}`;
  };

  const getAvatar = (user) => {
    if (!user) return null;

    const metadata = user.avatar_metadata || user.avatarMetadata || {};
    return mediaUrlService.resolveAvatarUrl(
      user.avatar_url || user.avatarUrl || user.avatar || user.avatar_id || metadata.url || metadata.publicUrl || metadata.avatar_url,
      200,
    );
  };

  const getInitial = (user) => {
    if (!user) return "?";
    return (user.full_name || user.fullName || user.username || "?").charAt(0).toUpperCase();
  };

  const allMessages = [...messages, ...pendingMessages];
  const selectedIds = new Set(selectedMessageIds.map(String));
  const isDirectMessage = messageMode === "direct";
  const [swipe, setSwipe] = React.useState(null);
  const [viewingImage, setViewingImage] = React.useState(null);
  const touchStart = React.useRef(null);
  const longPressTimer = React.useRef(null);

  React.useEffect(() => {
    if (!viewingImage) return undefined;
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setViewingImage(null);
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        const direction = event.key === "ArrowLeft" ? -1 : 1;
        setViewingImage((current) => {
          if (!current) return current;
          const index = Math.max(0, Math.min(current.items.length - 1, current.index + direction));
          return index === current.index ? current : { ...current, index };
        });
      }
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [viewingImage]);

  const openMessageImage = (message, items, itemIndex) => {
    const messageId = message.id || message._tempId;
    const images = allMessages.flatMap((entry) => getMessageAttachments(entry)
      .filter((item) => item?.type === "image" && item.url)
      .map((item) => ({
        item,
        messageId: entry.id || entry._tempId,
      })));
    const selectedItem = items[itemIndex];
    const index = images.findIndex((image) => (
      image.messageId === messageId && image.item === selectedItem
    ));
    if (index >= 0) setViewingImage({ items: images.map(({ item }) => item), index });
  };

  const beginSwipe = (event, message) => {
    touchStart.current = { x: event.touches[0].clientX, y: event.touches[0].clientY, message };
  };
  const moveSwipe = (event, message) => {
    if (!touchStart.current) return;
    const dx = event.touches[0].clientX - touchStart.current.x;
    const dy = Math.abs(event.touches[0].clientY - touchStart.current.y);
    if (dy > 18) return;
    const direction = message.user_id === userId ? -1 : 1;
    const distance = Math.max(0, Math.min(76, dx * direction));
    if (distance > 4) setSwipe({ id: message.id, distance });
  };
  const endSwipe = () => {
    clearTimeout(longPressTimer.current);
    if (swipe?.distance >= 52) onReply?.(allMessages.find((message) => message.id === swipe.id));
    touchStart.current = null;
    setSwipe(null);
  };

  const startLongPress = (event, message) => {
    clearTimeout(longPressTimer.current);
    longPressTimer.current = setTimeout(() => {
      onMessageLongPress?.(event, message);
      touchStart.current = null;
      setSwipe(null);
    }, 500);
  };

  const renderInlineContent = (content, keyPrefix = "line") => {
    const markdownParts = String(content || "").split(/(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*]+\*)/g).filter(Boolean);
    return markdownParts.map((part, index) => {
      const key = `${keyPrefix}-${index}`;
      const boldMatch = part.match(/^(?:\*\*|__)(.+)(?:\*\*|__)$/s);
      if (boldMatch) return <strong key={key}>{renderInlineContent(boldMatch[1], key)}</strong>;
      const italicMatch = part.match(/^\*([^*]+)\*$/s);
      if (italicMatch) return <em key={key}>{renderInlineContent(italicMatch[1], key)}</em>;
      const codeMatch = part.match(/^`([^`]+)`$/s);
      if (codeMatch) return <code key={key} className="msg-inline-code">{codeMatch[1]}</code>;

      return String(part).split(COMMUNITY_MENTION_PATTERN).map((mentionPart, mentionIndex) => {
        const mentionKey = `${key}-${mentionIndex}`;
        const mention = resolveCommunityMention(mentionPart, {
          members: communityMembers,
          roles: communityRoles,
          channels: communityChannels,
        });
        if (mention?.type === "channel") return <button key={mentionKey} type="button" className="msg-mention channel" title={mention.entity ? `Open #${mention.entity.name}` : "Channel mention"} onClick={() => onChannelMention?.(mention.entity?.name || mention.slug)}>{mention.label}</button>;
        if (mention?.type === "role") return <button key={mentionKey} type="button" className="msg-mention role" style={mention.entity ? { "--mention-color": mention.entity.color || "#9cff00" } : undefined} title={mention.entity ? `View members with ${mention.entity.name}` : "Role mention"} onClick={() => onRoleMention?.(mention.entity?.name || mention.slug)}>{mention.label}</button>;
        if (mention?.type === "user") return <button key={mentionKey} type="button" className="msg-mention user" title={`Open ${mention.entity.full_name || mention.entity.username || "member"}'s profile`} onClick={() => onProfileClick?.(mention.entity)}>{mention.label}</button>;
        if (mention?.type === "everyone") return <button key={mentionKey} type="button" className="msg-mention everyone" onClick={() => onRoleMention?.(mention.slug)}>{mention.label}</button>;
        if (mention?.type === "unknown") return <button key={mentionKey} type="button" className="msg-mention user" onClick={() => onRoleMention?.(mention.slug)}>{mention.label}</button>;
        return <React.Fragment key={mentionKey}><LinkifiedText displayMode="string" onNavigate={onNavigate}>{mentionPart}</LinkifiedText></React.Fragment>;
      });
    });
  };

  const renderContent = (content) => String(content || "").split("\n").map((line, index) => (
    <React.Fragment key={`row-${index}`}>
      {index > 0 && <br />}
      {!line.trim() && <span className="msg-content-blank-line" aria-hidden="true" />}
      {line.trim() && renderInlineContent(line, `row-${index}`)}
    </React.Fragment>
  ));

  return (
    <div className={`msg-list-wrapper ${channelType === "announcement" ? "announcement-channel" : "text-channel"}${isDirectMessage ? " direct-message-list" : ""}`}>
      {loading && (
        <div className="msg-loading">
          <div className="msg-spinner" />
        </div>
      )}

      {hasOlderMessages && (
        <div className="msg-history-controls">
          <button type="button" onClick={onLoadOlderMessages} disabled={loadingOlderMessages}>
            {loadingOlderMessages ? "Loading older messages…" : "Load older messages"}
          </button>
          {olderMessagesError && <span role="alert">{olderMessagesError}</span>}
        </div>
      )}

      {!loading && allMessages.map((msg, idx) => {
          const isMe = String(msg.user_id) === String(userId);
          const messageId = msg.id || msg.tempId || msg._tempId;
          const canSelectMessage = Boolean(msg.id) && !msg._optimistic;
          const prev = allMessages[idx - 1];
          const next = allMessages[idx + 1];
          const isAnnouncement = channelType === "announcement";
          const announcementMatch = String(msg.content || "").match(/^\[\[announcement:(.*?)\]\]\n([\s\S]*)$/);
          const announcement = announcementMatch ? parseAnnouncementMetadata(announcementMatch[1]) : null;
          const isAnnouncementMessage = isAnnouncement || Boolean(announcement);
          const prevCreatedAt = prev ? new Date(prev.created_at).getTime() : null;
          const currentCreatedAt = msg.created_at ? new Date(msg.created_at).getTime() : null;
          const isWithinCluster = Boolean(prev && String(prev.user_id) === String(msg.user_id) && prevCreatedAt !== null && currentCreatedAt !== null && currentCreatedAt >= prevCreatedAt && (currentCreatedAt - prevCreatedAt) <= 10 * 60 * 1000);
          const nextCreatedAt = next?.created_at ? new Date(next.created_at).getTime() : null;
          const isWithinClusterNext = next && String(next.user_id) === String(msg.user_id) && currentCreatedAt !== null && nextCreatedAt !== null && (nextCreatedAt - currentCreatedAt) <= 10 * 60 * 1000;
          const sameAuthorAsNext = Boolean(isWithinClusterNext);
          const showTail = !isAnnouncementMessage && !isWithinClusterNext;
          const postReplyMatch = String(msg.content || "").match(/^\[\[post-reply:(.*?)\]\]\n([\s\S]*)$/);
          const postReply = postReplyMatch ? parsePostReplyMetadata(postReplyMatch[1]) : null;
          const welcomeMemberId = getWelcomeMemberId(msg.content);
          const messageTitle = announcement?.title || "";
          const messageBody = announcementMatch?.[2] || postReplyMatch?.[2] || String(msg.content || "").replace(/^\[\[welcome-member:[^\]]+\]\]\n?/, "");
          const directMessagePoll = isDirectMessage ? parseDirectMessagePoll(messageBody) : null;
          const statusReply = isDirectMessage ? parseStatusReplyMessage(messageBody) : null;
          const statusReplyAvatar = statusReply?.avatarId
            ? mediaUrlService.resolveAvatarUrl(statusReply.avatarId, 80)
            : null;
          const visibleMessageBody = statusReply ? statusReply.replyText : messageBody;
          const messageAttachments = getMessageAttachments(msg);
          const hasMessageMedia = messageAttachments.length > 0;
          const hasAttachments = hasMessageMedia;
          const hasImageOnlyAttachments = messageAttachments.length > 0
            && messageAttachments.every((attachment) => attachment?.type === "image");
          const hasVisualAttachments = messageAttachments.some((attachment) => (
            attachment?.type === "image" || attachment?.type === "video"
          ));
          const showMessageBody = Boolean(visibleMessageBody.trim())
            && !(hasMessageMedia && visibleMessageBody.trim().toLowerCase() === "attachment");
          const hasRenderableBody = Boolean(directMessagePoll || statusReply || showMessageBody);
          const externalUrls = directMessagePoll ? [] : getExternalUrls(visibleMessageBody);
          const communityMember = communityMembers.find((member) => String(member.user_id || member.user?.id) === String(msg.user_id));
          const senderProfile = msg.user || communityMember?.user || (isMe ? currentUser : null);
          const senderName = senderProfile?.full_name
            || senderProfile?.fullName
            || senderProfile?.name
            || senderProfile?.username
            || communityMember?.full_name
            || communityMember?.username
            || (isMe ? "You" : `Member ${String(msg.user_id || "").slice(0, 8)}`);
          const showAvatar = !isDirectMessage && (isAnnouncementMessage || !isWithinCluster);
          const showSenderHeader = isAnnouncementMessage || (!isDirectMessage && !isWithinCluster);
          const isReactionChannel = isAnnouncementMessage || channelType === "social_updates";
          const hasReactionRow = isReactionChannel || canAddReactions
            || Object.values(msg.reactions || {}).some((reaction) => Number(reaction?.count) > 0);
          const originalReply = msg.reply_to_id ? allMessages.find((item) => item.id === msg.reply_to_id) : null;
          const originalReplyAttachments = Array.isArray(originalReply?.attachments) && originalReply.attachments.length
            ? originalReply.attachments
            : originalReply?.media_url
              ? [{ url: originalReply.media_url, type: originalReply.media_type || "file" }]
              : [];
          const originalReplyMedia = originalReplyAttachments.find((item) => item?.url && item.type === "image")
            || originalReplyAttachments.find((item) => item?.url);
          const originalReplyContent = String(originalReply?.content || "").trim();
          const originalReplyPreview = !originalReplyContent || originalReplyContent.toLowerCase() === "attachment"
            ? originalReplyMedia?.type === "image" ? "Photo" : originalReplyMedia?.type === "video" ? "Video" : originalReplyMedia?.type === "audio" ? "Voice note" : "Attachment"
            : originalReplyContent;
          const originalReplyAnnouncementMatch = originalReply ? String(originalReply.content || "").match(/^\[\[announcement:(.*?)\]\]\n([\s\S]*)$/) : null;
          const originalReplyAnnouncementMeta = originalReplyAnnouncementMatch ? parseAnnouncementMetadata(originalReplyAnnouncementMatch[1]) : null;
          const replyTier = ["silver", "gold", "diamond"].includes(originalReply?.user?.subscription_tier) ? originalReply.user.subscription_tier : "normal";
          const replyColor = replyTier === "normal" ? "#9cff00" : getBoostNameDesign(replyTier, originalReply?.user?.boost_selections?.fontId, originalReply?.user?.boost_selections?.colorId).color?.color || "#9cff00";
          const avatarFootprint = isDirectMessage ? 0 : avatarSize;
          
          const avatarUrl = getAvatar(senderProfile);
          const initial = getInitial(senderProfile);
          const nameDesign = getBoostNameDesign(senderProfile?.subscription_tier, senderProfile?.boost_selections?.fontId, senderProfile?.boost_selections?.colorId);
          const communityRole = communityMember?.role;
          const communityNameColor = nameDesign.color?.color || communityRole?.color;

          return (
            <React.Fragment key={msg.id || msg.tempId || msg._tempId}>
            {String(msg.id) === String(newMessageId) && newMessageId && (
              <div
                data-new-message-divider
                role="separator"
                aria-label={`Unread messages starting ${formatUnreadDividerLabel(msg.created_at).replace(" · ", " at ")}`}
                style={{ display: "flex", alignItems: "center", gap: 10, margin: "14px 6px", color: "#fb7185", fontSize: 12, fontWeight: 800, letterSpacing: ".04em" }}
              >
                <span style={{ height: 1, flex: 1, background: "rgba(251,113,133,.62)" }} />
                <span>{formatUnreadDividerLabel(msg.created_at)}</span>
                <span style={{ height: 1, flex: 1, background: "rgba(251,113,133,.62)" }} />
              </div>
            )}
            {welcomeMemberId ? <WelcomeMemberCard communityId={communityId} memberId={welcomeMemberId} initialMember={String(msg.user?.id || msg.user?.user_id) === String(welcomeMemberId) ? msg.user : null} viewerId={userId} community={community} createdAt={msg.created_at} onProfileClick={onWelcomeProfileClick} onIntroduce={onWelcomeIntroduce} onBrowse={onWelcomeBrowse} /> : (
            <div
              data-message-id={messageId}
              className={`msg-item ${isMe ? "me" : "them"} ${isWithinCluster ? "clustered" : ""} ${sameAuthorAsNext ? "same-author-next" : "different-author-next"} ${isAnnouncementMessage ? "announcement" : ""} ${selectionMode ? "selection-mode" : ""}${selectedIds.has(String(messageId)) ? " selected-for-deletion" : ""} ${msg._optimistic ? "optimistic" : ""} ${msg._failed ? "failed" : ""}`}
              onClick={(event) => selectionMode ? (canSelectMessage && onToggleMessageSelection?.(msg)) : onMessageClick?.(event, msg)}
              onContextMenu={(e) => {
                if (selectionMode) {
                  e.preventDefault();
                  if (canSelectMessage) onToggleMessageSelection?.(msg);
                } else {
                  onContextMenu?.(e, msg);
                }
              }}
              onTouchStart={(e) => { if (!selectionMode) { beginSwipe(e, msg); startLongPress(e, msg); } }}
              onTouchMove={(e) => { if (!selectionMode) { clearTimeout(longPressTimer.current); moveSwipe(e, msg); } }}
              onTouchEnd={() => { if (!selectionMode) endSwipe(); }}
              onTouchCancel={() => { if (!selectionMode) endSwipe(); }}
              style={{ transform: swipe?.id === msg.id ? `translateX(${(msg.user_id === userId ? -1 : 1) * swipe.distance}px)` : undefined }}
            >
              {swipe?.id === msg.id && <div className={`msg-swipe-reply ${msg.user_id === userId ? "outgoing" : "incoming"}`}><span>↩</span></div>}
              {selectionMode && <button
                type="button"
                className={`msg-selection-check${selectedIds.has(String(messageId)) ? " checked" : ""}`}
                aria-label={`${selectedIds.has(String(messageId)) ? "Deselect" : "Select"} message`}
                aria-pressed={selectedIds.has(String(messageId))}
                disabled={!canSelectMessage}
                onClick={(event) => { event.stopPropagation(); if (canSelectMessage) onToggleMessageSelection?.(msg); }}
              >{selectedIds.has(String(messageId)) ? <span>✓</span> : null}</button>}
              {!isDirectMessage && showAvatar && (
                <div className="msg-avatar" style={{ width: avatarFootprint, height: avatarFootprint }} onPointerUp={(event) => { event.stopPropagation(); onProfileClick?.(senderProfile); }} onClick={(event) => { event.stopPropagation(); onProfileClick?.(senderProfile); }} role="button" tabIndex={0} aria-label={`View ${senderName}'s profile`}>
                  {avatarUrl ? <img src={avatarUrl} alt="" /> : <span className="msg-avatar-fallback">{initial}</span>}
                </div>
              )}
              {!isDirectMessage && !showAvatar && <div className={`msg-avatar-spacer ${isMe ? "outgoing" : "incoming"}`} style={{ width: avatarFootprint }} aria-hidden="true" />}

              <MessageReactionArea message={msg} userId={userId} onToggle={onReactionClick} isAnnouncement={isReactionChannel} isOutgoing={isMe} showReactionTrigger={isReactionChannel || canAddReactions} canReact={canAddReactions} className={`${externalUrls.length ? "has-external-preview" : ""}${hasVisualAttachments ? " has-visual-attachments" : ""}`} footerMeta={hasReactionRow ? (
                <div className={`msg-meta${isMe && getMessageStatus ? " dm-meta dm-meta-outgoing" : ""}`}>
                  <span className="msg-time">{formatTime(msg.created_at)}</span>
                  {isMe && getMessageStatus && <span className={`dm-message-status dm-message-status-${getMessageStatus(msg)}`} aria-label={`Message ${getMessageStatus(msg)}`}>
                    <MessageStatusIcon status={getMessageStatus(msg)} />
                  </span>}
                  {msg.edited && <span className="msg-edited">(edited)</span>}
                </div>
              ) : null}>
                {({ reactionRow }) => <>
                  <div className={`msg-bubble ${isMe ? "me" : "them"} ${showTail ? `has-tail ${isDirectMessage ? "tail-bottom" : "tail-top"}` : ""}${hasAttachments ? " has-attachments" : ""}${hasImageOnlyAttachments && !hasRenderableBody ? " has-image-only" : ""}${hasVisualAttachments ? " has-visual-attachments" : ""}${hasRenderableBody ? " has-message-body" : ""}${externalUrls.length ? " has-external-preview" : ""}${announcement ? ` announcement-border-${announcement.borderStyle}` : ""}`} style={{ margin: 0, ...(announcement ? { "--announcement-color": announcement.borderColor } : {}) }}>
                  {!isDirectMessage && <div className={`msg-card-header ${isMe ? "outgoing" : "incoming"}`}>
                    {showSenderHeader && (
                      <button className="msg-user-name" style={{ color: communityNameColor || undefined, fontFamily: nameDesign.font?.family, fontWeight: nameDesign.font?.weight, letterSpacing: nameDesign.font?.spacing }} onClick={() => onProfileClick?.(senderProfile)}>
                        <span className="msg-user-name-text">{senderName}</span>
                        {senderProfile?.verified && <VerifiedBadgeCircle tier="silver" size={16} />}
                      </button>
                    )}
                    <button type="button" className={`msg-card-menu-btn ${isMe ? "me" : "them"}`} onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      const rect = event.currentTarget.getBoundingClientRect();
                      onContextMenu?.({ preventDefault() {}, clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 }, msg);
                    }} aria-label="Message options"><MoreVertical size={12} /></button>
                  </div>}
                  {postReply && (
                    <button
                      type="button"
                      className={`msg-reply-quote announcement post-reply-quote announcement-border-${postReply.borderStyle || "solid"}`}
                      style={{ "--announcement-color": postReply.borderColor || "#9cff00" }}
                      onPointerDown={(event) => event.stopPropagation()}
                      onClickCapture={(event) => { event.preventDefault(); event.stopPropagation(); onPostNavigate?.(postReply); }}
                      aria-label={`Open original post in #${postReply.channelName}`}
                    >
                      <span>Reply to #{postReply.channelName}</span>
                      <strong>{postReply.title}</strong>
                      {postReply.body && <small>{postReply.body}</small>}
                    </button>
                  )}
                  {msg.reply_to_id && originalReply && !postReply && (
                    <button type="button" className={`msg-reply-quote${originalReplyAnnouncementMeta ? " announcement" : ""}${originalReplyMedia ? " msg-reply-quote-rich" : ""} reply-tier-${replyTier}`} style={{ "--reply-color": originalReplyAnnouncementMeta?.borderColor || replyColor }} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.preventDefault(); event.stopPropagation(); onReplyNavigate?.(originalReply, msg.reply_to_id); }} aria-label="Jump to the message being replied to">
                      <span>{originalReplyAnnouncementMeta ? "Announcement" : `Replying to ${originalReply.user?.full_name || "member"}`}</span>
                      <div className="msg-reply-quote-preview">
                        <strong>{originalReplyAnnouncementMeta ? (originalReplyAnnouncementMeta.title || "Announcement") : (originalReplyPreview || "...")}</strong>
                        {originalReplyMedia?.type === "image" && <img className="msg-reply-quote-thumb" src={originalReplyMedia.url} alt="" loading="lazy" />}
                        {originalReplyMedia?.type === "video" && <span className="msg-reply-quote-thumb msg-reply-quote-video" aria-hidden="true">▶</span>}
                      </div>
                    </button>
                  )}
                  {statusReply && (
                    <div className="msg-reply-quote status-reply-quote" role="note" aria-label={`Reply to status${statusReply.author ? ` by ${statusReply.author}` : ""}`}>
                      <div className="status-reply-header">
                        <div className="status-reply-avatar">
                          {statusReplyAvatar
                            ? <img src={statusReplyAvatar} alt="" />
                            : (statusReply.author || "S").charAt(0).toUpperCase()}
                        </div>
                        <div className="status-reply-author">
                          <strong>{statusReply.author || "Someone"}</strong>
                          <span>Story</span>
                        </div>
                      </div>
                      <strong className="status-reply-text">
                        {statusReply.text || (statusReply.mediaType === "video" ? "Video status" : statusReply.mediaType === "image" ? "Photo status" : "Status")}
                      </strong>
                    </div>
                  )}
                  {directMessagePoll && (
                    <DirectMessagePoll
                      messageId={msg.id}
                      poll={directMessagePoll}
                      isPending={Boolean(msg._optimistic || String(msg.id || "").startsWith("temp_"))}
                    />
                  )}
                  {messageTitle && <div className="announcement-title">{messageTitle}</div>}
                  {showMessageBody && !directMessagePoll && <div className="msg-content">{parseSharedContent(visibleMessageBody) ? <SharedContentMessage onNavigate={onNavigate}>{visibleMessageBody}</SharedContentMessage> : renderContent(visibleMessageBody)}</div>}
                  <MessageAttachments message={msg} onImageClick={(items, index) => openMessageImage(msg, items, index)} />
                  {msg._attachmentFailed && <div className="msg-attachment-failed" role="status">Attachment failed to upload</div>}
                  {externalUrls.map((url) => (
                    <div className="msg-external-preview" key={`message-preview-${url}`}>
                      <LinkifiedText previewOnly onNavigate={onNavigate}>{url}</LinkifiedText>
                    </div>
                  ))}
                  <div className="msg-footer">
                    {reactionRow}
                    {!hasReactionRow && <div className={`msg-meta${isMe && getMessageStatus ? " dm-meta dm-meta-outgoing" : ""}`}>
                      <span className="msg-time">{formatTime(msg.created_at)}</span>
                      {isMe && getMessageStatus && <span className={`dm-message-status dm-message-status-${getMessageStatus(msg)}`} aria-label={`Message ${getMessageStatus(msg)}`}>
                        <MessageStatusIcon status={getMessageStatus(msg)} />
                      </span>}
                      {msg.edited && <span className="msg-edited">(edited)</span>}
                    </div>}
                  </div>
                </div>
                {isAnnouncementMessage && (
                  <button
                    type="button"
                    className="announcement-reply-button"
                    onClick={(event) => { event.stopPropagation(); onReply?.({ ...msg, isAnnouncement: true, borderColor: announcement?.borderColor || postReply?.borderColor || "#9cff00", borderStyle: announcement?.borderStyle || postReply?.borderStyle || "solid" }); }}
                    aria-label="Reply to announcement"
                  >
                    <Reply size={12} />
                    <span>Reply</span>
                  </button>
                )}
                </>}
              </MessageReactionArea>
            </div>
          )}
          </React.Fragment>
          );
        })}

      <div ref={messagesEndRef} />
      {viewingImage && ReactDOM.createPortal(
        <div role="dialog" aria-modal="true" aria-label={`Message image ${viewingImage.index + 1} of ${viewingImage.items.length}`} onClick={() => setViewingImage(null)} style={{ position: "fixed", inset: 0, zIndex: 10000, display: "flex", alignItems: "center", justifyContent: "center", padding: 24, background: "rgba(0,0,0,.92)" }}>
          <button type="button" onClick={() => setViewingImage(null)} aria-label="Close image viewer" style={{ position: "fixed", top: 16, right: 16, width: 40, height: 40, border: "1px solid rgba(255,255,255,.25)", borderRadius: "50%", background: "rgba(20,20,20,.8)", color: "white", fontSize: 25, lineHeight: 1, cursor: "pointer" }}>×</button>
          {viewingImage.items.length > 1 && <>
            <button type="button" disabled={viewingImage.index === 0} onClick={(event) => { event.stopPropagation(); setViewingImage((current) => ({ ...current, index: current.index - 1 })); }} aria-label="Previous image" style={{ position: "fixed", left: 16, top: "50%", transform: "translateY(-50%)", width: 44, height: 44, display: "grid", placeItems: "center", border: "1px solid rgba(255,255,255,.25)", borderRadius: "50%", background: "rgba(20,20,20,.8)", color: "white", cursor: viewingImage.index === 0 ? "default" : "pointer", opacity: viewingImage.index === 0 ? 0.35 : 1 }}><ChevronLeft size={24} /></button>
            <button type="button" disabled={viewingImage.index === viewingImage.items.length - 1} onClick={(event) => { event.stopPropagation(); setViewingImage((current) => ({ ...current, index: current.index + 1 })); }} aria-label="Next image" style={{ position: "fixed", right: 16, top: "50%", transform: "translateY(-50%)", width: 44, height: 44, display: "grid", placeItems: "center", border: "1px solid rgba(255,255,255,.25)", borderRadius: "50%", background: "rgba(20,20,20,.8)", color: "white", cursor: viewingImage.index === viewingImage.items.length - 1 ? "default" : "pointer", opacity: viewingImage.index === viewingImage.items.length - 1 ? 0.35 : 1 }}><ChevronRight size={24} /></button>
            <span aria-live="polite" style={{ position: "fixed", bottom: 18, left: "50%", transform: "translateX(-50%)", padding: "6px 12px", borderRadius: 999, background: "rgba(20,20,20,.8)", color: "white", fontSize: 13 }}>{viewingImage.index + 1} / {viewingImage.items.length}</span>
          </>}
          <img src={viewingImage.items[viewingImage.index]?.url} alt={viewingImage.items[viewingImage.index]?.name || "Full-size message"} onClick={(event) => event.stopPropagation()} style={{ display: "block", maxWidth: "min(94vw, 1400px)", maxHeight: "92vh", objectFit: "contain", borderRadius: 4 }} />
        </div>,
        document.body,
      )}

      <style>{`
        .msg-list-wrapper {
          position: relative;
          z-index: 1;
          width: 100%;
          box-sizing: border-box;
          align-items: stretch;
          padding: 6px 8px 8px;
          display: flex;
          flex-direction: column;
          gap: 0;
        }
.dm-message-status{display:inline-flex;align-items:center;justify-content:center;min-width:15px;flex-shrink:0;align-self:flex-end;transform:translateY(-1px);margin-right:2px;}
.dm-message-status-sent,.dm-message-status-sending{color:#9ca3af;}
.dm-message-status-delivered{color:#d1d5db;}
.dm-message-status-read{color:#9cff00;text-shadow:0 0 7px rgba(156,255,0,.48);}
.msg-meta.dm-meta-outgoing{justify-content:flex-end;align-items:flex-end;gap:6px;width:100%;}
.msg-time{display:inline-flex;align-items:flex-end;}

        .msg-loading {
          display: flex;
          justify-content: center;
          padding: 20px;
        }

        .msg-history-controls {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 5px;
          padding: 6px 0 12px;
        }
        .msg-history-controls button {
          padding: 6px 11px;
          border: 1px solid rgba(156,255,0,.24);
          border-radius: 999px;
          background: rgba(156,255,0,.06);
          color: #d9f99d;
          font: 700 11px inherit;
          cursor: pointer;
        }
        .msg-history-controls button:hover:not(:disabled) {
          border-color: rgba(156,255,0,.48);
          background: rgba(156,255,0,.1);
        }
        .msg-history-controls button:disabled { cursor: wait; opacity: .7; }
        .msg-history-controls span { color: #fca5a5; font-size: 11px; }

        .msg-spinner {
          width: 20px;
          height: 20px;
          border: 2px solid var(--accent-glow);
          border-top-color: var(--accent);
          border-radius: 50%;
          animation: spin 0.6s linear infinite;
        }

        @keyframes spin {
          to {
            transform: rotate(360deg);
          }
        }

        .msg-item {
          display: flex;
          width: 100%;
          box-sizing: border-box;
          align-items: flex-start;
          gap: 4px;
          margin: 0 0 8px;
          animation: slideIn 0.2s ease-out;
          position: relative;
          transition: transform 0.18s ease-out;
        }
        .msg-item.announcement { align-items: flex-start; gap: 8px; }
        .msg-item.clustered { margin-bottom: 2px; }
        .msg-item.same-author-next:not(.clustered) { margin-bottom: 2px; }
        .msg-item.different-author-next { margin-bottom: 10px; }
        .msg-item.selection-mode { cursor:pointer; }
        .msg-selection-check { display:grid; place-items:center; flex:0 0 20px; width:20px; height:20px; margin:4px 2px 0 0; padding:0; border:1.5px solid rgba(220,232,224,.58); border-radius:50%; background:rgba(7,10,8,.56); color:#071006; font:700 12px/1 inherit; cursor:pointer; }
        .msg-selection-check.checked { border-color:#9cff00; background:#9cff00; box-shadow:0 0 12px rgba(156,255,0,.24); }
        .msg-selection-check:disabled { visibility:hidden; cursor:default; }
        .msg-item.selected-for-deletion .msg-bubble { border-color:rgba(156,255,0,.56); box-shadow:0 0 0 1px rgba(156,255,0,.18),0 4px 16px rgba(0,0,0,.2); }
        .msg-item.announcement .msg-avatar { margin-top: 2px; }
        .msg-item.announcement .mra-wrapper { width: 100%; max-width: 70%; align-items: flex-start; }
        .msg-item.announcement .msg-bubble { width: 100%; max-width: 100%; }
        .msg-item.announcement.me .mra-wrapper { align-items: flex-start; }
        .msg-item.announcement.them .mra-wrapper { align-items: flex-start; }
        .msg-item .msg-bubble { min-width: 0; padding: 4px 8px; }
        .msg-bubble.has-attachments { padding: 1px 2px; }
        .msg-bubble.has-attachments:not(.has-message-body) { padding-top: 2px; }
        .msg-bubble.has-attachments .msg-content { margin: 0 0 1px; }
        .msg-bubble.has-attachments .msg-card-header { padding-top: 1px; margin-bottom: 1px; }
        .msg-bubble.has-image-only .msg-card-header { padding-left: 2px; }
        .msg-bubble.has-attachments .msg-footer { margin-top: 1px; }
        .msg-attachments { display:grid; gap:1px; width:100%; min-width:0; margin-top:1px; }
        .msg-image-grid { display:grid; width:100%; min-width:0; max-height:360px; aspect-ratio:1 / 1; grid-template-columns:repeat(2,minmax(0,1fr)); grid-template-rows:repeat(2,minmax(0,1fr)); gap:1px; overflow:hidden; border-radius:8px; background:rgba(255,255,255,.07); }
        .msg-image-grid.single { display:block; aspect-ratio:auto; max-height:none; overflow:visible; background:transparent; }
        .msg-image-grid.two { aspect-ratio:2 / 1; grid-template-rows:minmax(0,1fr); }
        .msg-image-grid.three .msg-image-item:first-child { grid-row:span 2; }
        .msg-image-item { position:relative; display:block; width:100%; height:100%; min-width:0; min-height:100px; max-height:360px; overflow:hidden; padding:0; border:0; background:#0b0e0c; cursor:zoom-in; text-align:left; }
        .msg-image-item.single { height:auto; aspect-ratio:inherit; }
        .msg-image-frame { position:relative; display:block; width:100%; height:100%; min-height:100px; max-height:360px; overflow:hidden; }
        .msg-image-frame img { position:absolute; inset:0; display:block; width:100%; height:100%; max-width:none; max-height:none; object-fit:cover; }
        .msg-image-grid.single .msg-image-frame { height:auto; }
        .msg-image-grid.single .msg-image-frame img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
        .msg-image-item.pending { display:grid; place-items:center; cursor:default; }
        .msg-attachment-placeholder { position:absolute; inset:0; display:grid; place-items:center; padding:12px; box-sizing:border-box; background:linear-gradient(135deg,rgba(255,255,255,.07),rgba(255,255,255,.02)); color:rgba(255,255,255,.72); font-size:12px; text-align:center; }
        .msg-attachment-pending { display:flex; align-items:center; min-height:54px; padding:10px 12px; box-sizing:border-box; border-radius:8px; background:rgba(255,255,255,.06); color:rgba(255,255,255,.72); font-size:12px; }
        .msg-attachment-failed { margin:5px 4px 2px; color:#fca5a5; font-size:11px; }
        .msg-image-more { position:absolute; inset:0; display:grid; place-items:center; background:rgba(0,0,0,.54); color:#fff; font-size:clamp(20px,7vw,32px); font-weight:700; letter-spacing:-.03em; }
        .msg-external-preview{display:block;width:100%;margin:7px 0 0;padding:0;box-sizing:border-box;}
        .msg-external-preview .xeevia-link-card{width:100%;max-width:100%;}
        .mra-wrapper.has-external-preview{width:min(420px,100%);}
        .msg-item.announcement .msg-bubble { min-width: min(280px, 100%); }
        .msg-card-menu-btn {
          position: relative;
          top: 6px;
          width: 22px;
          height: 22px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: 7px;
          border: 1px solid rgba(156,255,0,0.22);
          background: rgba(10,12,10,0.72);
          color: #dfffc8;
          cursor: pointer;
          padding: 0;
          z-index: 4;
          box-shadow: 0 8px 18px rgba(0,0,0,0.28);
          transition: transform 0.15s ease, background 0.15s ease, border-color 0.15s ease;
        }
        .msg-card-menu-btn.them,
        .msg-card-menu-btn.me { inset: auto; }
        .msg-card-menu-btn svg {
          transform: rotate(90deg);
        }
        .msg-card-menu-btn:hover {
          transform: translateY(-1px);
          background: rgba(156,255,0,0.10);
          border-color: rgba(156,255,0,0.35);
        }

        .msg-item.me .msg-bubble,
        .msg-item.them .msg-bubble { margin: 0; }

        .msg-swipe-reply{position:absolute;top:50%;width:28px;height:28px;margin-top:-14px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(156,255,0,.14);border:1px solid rgba(156,255,0,.4);color:#9cff00;font-size:calc((17px) + 1px);pointer-events:none}
        .msg-swipe-reply.incoming{left:-2px}.msg-swipe-reply.outgoing{right:-2px}
        .msg-reply-quote{display:flex;flex-direction:column;gap:2px;width:100%;max-width:100%;min-width:0;box-sizing:border-box;margin-bottom:4px;padding:6px 8px;border:1px solid color-mix(in srgb,var(--reply-color,#9cff00) 28%, transparent);border-left:3px solid var(--reply-color,#9cff00);background:linear-gradient(135deg,color-mix(in srgb,var(--reply-color,#9cff00) 13%, transparent),rgba(255,255,255,.035));border-radius:8px;color:var(--text-secondary);font-size:calc((11px) + 1px);line-height:1.3;transition:transform .18s ease,box-shadow .18s ease,background .18s ease;box-shadow:inset 0 1px 0 rgba(255,255,255,.05);overflow:hidden}
        .msg-reply-quote.status-reply-quote{border:1px dashed color-mix(in srgb,var(--reply-color,#9cff00) 38%, transparent);border-left:3px dashed #9cff00;cursor:default;text-align:left}
        .status-reply-header{display:flex;align-items:center;gap:8px;min-width:0;padding:2px 3px 6px}
        .status-reply-avatar{display:grid;place-items:center;flex:0 0 28px;width:28px;height:28px;overflow:hidden;border:1px dashed rgba(255,255,255,.4);border-radius:7px;background:rgba(255,255,255,.1);color:#e8f4e3;font-size:12px;font-weight:800}
        .status-reply-avatar img{width:100%;height:100%;object-fit:cover}
        .status-reply-author{display:flex;flex-direction:column;gap:1px;min-width:0}
        .msg-reply-quote .status-reply-author strong{color:var(--text);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .msg-reply-quote .status-reply-author span{color:#a8c59f;font-size:9px;font-weight:700;letter-spacing:.04em;text-transform:none}
        .msg-reply-quote.status-reply-quote .status-reply-text{padding:5px 3px 1px;border-top:1px dashed rgba(255,255,255,.2);overflow:hidden;white-space:normal;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2}
        .msg-reply-quote.reply-tier-silver{border-left-color:#cbd5e1;background:linear-gradient(135deg,rgba(148,163,184,.13),rgba(255,255,255,.04));box-shadow:inset 0 0 0 1px rgba(148,163,184,.18)}
        .msg-reply-quote.reply-tier-gold{border-left-color:#fbbf24;background:linear-gradient(135deg,rgba(251,191,36,.16),rgba(255,255,255,.04));box-shadow:inset 0 0 0 1px rgba(251,191,36,.18)}
        .msg-reply-quote.reply-tier-diamond{border-left-color:#7dd3fc;background:linear-gradient(135deg,rgba(125,211,252,.15),rgba(167,139,250,.09));box-shadow:inset 0 0 0 1px rgba(125,211,252,.2),0 0 12px rgba(125,211,252,.12)}
        .msg-reply-quote.announcement{border:1px solid color-mix(in srgb,var(--announcement-color, var(--accent)) 35%, transparent);border-left:3px solid var(--announcement-color, var(--accent));border-radius:9px;padding:7px 8px;background:linear-gradient(135deg,rgba(156,255,0,.1),rgba(255,255,255,.035));box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 6px 18px rgba(0,0,0,.12);transition:transform .18s ease,box-shadow .18s ease,background .18s ease}
        .msg-reply-quote span{font-size:calc((10px) + 1px);font-weight:800;letter-spacing:.03em;text-transform:uppercase;color:#a8c59f;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .msg-reply-quote strong{display:block;min-width:0;max-width:100%;color:var(--text);font-size:calc((12px) + 1px);font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .msg-reply-quote-preview{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}
        .msg-reply-quote-preview strong{display:-webkit-box;flex:1;white-space:normal;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2}
        .msg-reply-quote-thumb{display:block;width:46px;height:46px;flex:0 0 46px;object-fit:cover;border-radius:7px;background:rgba(255,255,255,.08)}
        .msg-reply-quote-video{display:grid;place-items:center;color:#e8f4e3;font-size:16px}
        button.msg-reply-quote{width:100%;text-align:left;font:inherit;cursor:pointer}
        button.msg-reply-quote:hover{border-color:rgba(156,255,0,.8);background:linear-gradient(135deg,rgba(156,255,0,.17),rgba(255,255,255,.06));box-shadow:0 8px 24px rgba(156,255,0,.14),inset 0 1px 0 rgba(255,255,255,.1);transform:translateY(-1px)}
        button.msg-reply-quote:focus-visible{outline:2px solid #38bdf8;outline-offset:2px}
        .msg-card-header { display:flex; align-items:center; justify-content:space-between; width:100%; min-width:0; min-height:18px; padding-top:1px; margin-bottom:1px; box-sizing:border-box; gap:12px; }
        .msg-card-header .msg-card-menu-btn { position:relative; top:auto; left:auto; right:auto; flex:0 0 22px; }
        .msg-card-header .msg-user-name { order:1; }
        .msg-card-header .msg-card-menu-btn { order:2; }
        .msg-card-header.outgoing,
        .msg-card-header.incoming { justify-content:space-between; }
        .msg-card-header.outgoing .msg-card-menu-btn { order:1; }
        .msg-card-header.outgoing .msg-user-name { order:2; flex:0 1 auto; flex-direction:row; justify-content:flex-start; text-align:left; }
        .msg-card-header .msg-user-name { flex:1 1 auto; min-width:0; overflow:hidden; text-overflow:ellipsis; margin:0; padding:0; text-align:inherit; white-space:nowrap; }
        .msg-card-header .msg-card-menu-btn { inset:auto; margin:0; }
        .msg-item.post-navigation-target .msg-bubble{animation:postTargetPulse 2.2s cubic-bezier(.22,.61,.36,1);}
        .msg-item.reply-navigation-target .msg-bubble{animation:replyTargetPulse 1.5s ease-out;}
        @keyframes replyTargetPulse{0%{box-shadow:0 0 0 0 rgba(156,255,0,0),0 0 0 rgba(156,255,0,0)}35%{box-shadow:0 0 0 4px rgba(156,255,0,.38),0 0 28px rgba(156,255,0,.32)}100%{box-shadow:0 0 0 1px rgba(156,255,0,.12),0 0 10px rgba(156,255,0,.12)}}
        @keyframes postTargetPulse{0%{box-shadow:0 0 0 0 rgba(156,255,0,0),0 0 0 rgba(156,255,0,0)}35%{box-shadow:0 0 0 4px rgba(156,255,0,.28),0 0 30px rgba(156,255,0,.34)}100%{box-shadow:0 0 0 2px rgba(156,255,0,.12),0 0 18px rgba(156,255,0,.18)}}

        .msg-item.me {
          flex-direction: row-reverse;
          justify-content: flex-start;
          padding-right: 4px;
        }

        .msg-item.optimistic {
          opacity: 0.7;
        }

        .msg-item.failed {
          opacity: 0.5;
        }

        @keyframes slideIn {
          from {
            opacity: 0;
            transform: translateY(10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .msg-avatar {
          width: 38px;
          height: 38px;
          border-radius: 50%;
          border: 1px solid rgba(220,232,224,.18);
          overflow: hidden;
          flex-shrink: 0;
          position: relative;
          box-sizing: border-box;
          box-shadow: none;
          padding: 0;
          cursor: pointer;
          margin-right: 4px;
        }
        .msg-item.me .msg-avatar {
          margin-left: 2px;
          margin-right: 0;
        }
        .msg-item.them .msg-avatar { margin-right: 0; }

        .msg-verified,
        .community-profile-verified {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 15px;
          height: 15px;
          margin-left: 5px;
          border-radius: 50%;
          background: #84cc16;
          color: #071007;
          font-size: calc((10px) + 1px);
          font-weight: 900;
          line-height: 1;
          vertical-align: middle;
        }
        .msg-verified.tier-silver{background:linear-gradient(135deg,#f8fafc,#64748b);color:#17202a}.msg-verified.tier-gold{background:linear-gradient(135deg,#fff7ae,#d97706);color:#3f2500}.msg-verified.tier-diamond{background:linear-gradient(135deg,#e0f2fe,#22d3ee 52%,#a78bfa);color:#10243b}

        .msg-avatar img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }

        .msg-avatar-fallback {
          position: absolute;
          inset: 0;
          background: linear-gradient(135deg, var(--surface-elevated), var(--surface));
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: calc((14px) + 1px);
          font-weight: 700;
          color: var(--accent);
        }

        .msg-avatar-spacer {
          width: 56px;
          flex-shrink: 0;
        }

        .msg-bubble {
          max-width: 70%;
          padding: 0 2px 2px;
          border-radius: 10px;
          backdrop-filter: blur(10px);
          position: relative;
          box-shadow: 0 4px 16px rgba(0,0,0,.12);
          margin: 0;
        }
        .msg-item.them .msg-bubble { margin-right: auto; }
        .msg-item.me .msg-bubble { margin-left: auto; }
        .msg-item.announcement .msg-bubble {
          width: 100%;
          max-width: min(760px, 100%);
          padding: 0 10px 4px;
          border-radius: 14px;
          background: linear-gradient(145deg, rgba(14,18,14,.94), rgba(8,12,9,.98));
          border: 1px solid rgba(156,255,0,.28);
          box-shadow: 0 10px 32px rgba(0,0,0,.24), inset 0 1px 0 rgba(255,255,255,.06);
        }
        .msg-item.announcement .msg-content { font-size: calc((15px) + 1px); line-height: 1.55; white-space: normal; }
        .msg-content-blank-line { display: block; height: .85em; }
        .msg-inline-code { padding: 1px 5px; border-radius: 4px; background: rgba(255,255,255,.08); color: #d9ffaf; font: .9em ui-monospace, SFMono-Regular, Menlo, monospace; }
        .msg-item.announcement .msg-meta { margin-top: 5px; }
        .msg-item.announcement .msg-bubble{border-top:3px solid var(--announcement-color,#9cff00);border-bottom-left-radius:0;border-bottom-right-radius:0}.msg-item.announcement .msg-bubble.announcement-border-double{border-top-style:double;border-top-width:6px}.msg-item.announcement .msg-bubble.announcement-border-dashed{border-top-style:dashed}.msg-item.announcement .msg-bubble.announcement-border-glow{box-shadow:0 0 26px color-mix(in srgb,var(--announcement-color,#9cff00) 22%,transparent),0 10px 32px rgba(0,0,0,.24),inset 0 1px 0 rgba(255,255,255,.06)}
        .msg-item.announcement.me .msg-bubble { border-bottom-left-radius: 14px; border-bottom-right-radius: 0; }
        .msg-item.announcement.them .msg-bubble { border-bottom-left-radius: 0; border-bottom-right-radius: 14px; }
        .announcement-title{font-size:calc((18px) + 1px);line-height:1.25;font-weight:900;color:#eaffd8;margin-bottom:6px;padding-bottom:6px;border-bottom:1px solid color-mix(in srgb,var(--announcement-color,#9cff00) 28%,transparent)}
        .mra-wrapper { position: relative; display: flex; flex: 0 1 auto; width: fit-content; max-width: 70%; flex-direction: column; align-items: flex-end; min-width: 0; overflow: visible; }
        .mra-wrapper .msg-bubble { width: fit-content; max-width: 100%; min-width: 0; }
        .msg-list-wrapper .msg-item:not(.announcement) .mra-wrapper.has-visual-attachments { flex: 0 1 auto; width: min(320px, calc(100% - 40px)); max-width: min(320px, calc(100% - 40px)); }
        .msg-bubble.has-visual-attachments { width: 100%; max-width: 100%; box-sizing: border-box; }
        .msg-item.them .mra-wrapper { margin-right: auto; align-items:flex-start; }
        .msg-item.me .mra-wrapper { margin-left: auto; align-items:flex-end; }
        .mra-ann { align-items: flex-start; width: min(70%, 760px); max-width: min(70%, 760px); }
        .mra-ann .mra-picker-wrap { left: 0; right: auto; }

        /* Base bubble styles */
        .msg-bubble {
          --message-tail-fill: #111111;
          --message-tail-edge: rgba(255,255,255,.14);
          --bubble-border: rgba(255,255,255,.12);
          background: var(--message-tail-fill);
          border: 1px solid var(--bubble-border);
          box-shadow: 0 4px 14px rgba(0,0,0,.16);
          overflow: visible;
        }
        .msg-bubble.them {
          border-top-left-radius: 2px;
        }
        .msg-item.clustered .msg-bubble.them { border-top-left-radius: 10px; }

        .msg-bubble.me {
          --message-tail-fill: #144d37;
          --message-tail-edge: rgba(20,77,55,.85);
          --bubble-border: rgba(20,77,55,.85);
          background: var(--message-tail-fill);
          border: 1px solid var(--bubble-border);
          border-top-right-radius: 2px;
        }
        .msg-item.clustered .msg-bubble.me { border-top-right-radius: 10px; }

        .msg-list-wrapper.text-channel .msg-bubble.them,
        .msg-list-wrapper.text-channel .msg-bubble.me {
          border-top-left-radius: 10px;
          border-top-right-radius: 10px;
        }

        .msg-bubble.me .msg-content { color: #f1f9e8; }

        @media (max-width: 768px) {
          .msg-list-wrapper.text-channel { padding-left: 10px; padding-right: 10px; }
          .msg-list-wrapper.announcement-channel { padding-left: 6px; padding-right: 6px; }
          .msg-item .mra-wrapper { flex: 1 1 auto; width: fit-content; max-width: calc(100% - 48px); }
          .msg-list-wrapper.direct-message-list .msg-item .mra-wrapper { flex: 0 1 88%; max-width: 88%; }
          .msg-item .msg-bubble { width: fit-content; max-width: 100%; min-width: 0; }
          .msg-item.announcement .mra-wrapper { max-width: 84%; }
          .msg-list-wrapper:not(.direct-message-list) .msg-item:not(.announcement) .mra-wrapper { flex: 0 1 auto; width: fit-content; max-width: calc(100% - 40px); }
          .msg-list-wrapper:not(.direct-message-list) .msg-item.them:not(.announcement) .mra-wrapper { max-width: min(78%, 460px); }
          .msg-list-wrapper:not(.direct-message-list) .msg-item:not(.announcement) .mra-wrapper .msg-bubble { width: fit-content; max-width: 100%; min-width: 0; }
          .msg-list-wrapper .msg-item:not(.announcement) .mra-wrapper.has-visual-attachments {
            flex: 0 1 auto;
            width: min(320px, calc(100% - 40px));
            max-width: min(320px, calc(100% - 40px));
          }
          .msg-list-wrapper.announcement-channel .msg-item.me { padding-left: 10px; padding-right: 4px; }
          .msg-list-wrapper.announcement-channel .msg-item.them { padding-left: 4px; padding-right: 10px; }
          .msg-list-wrapper.announcement-channel .msg-item.announcement .msg-bubble { padding-left: 10px; padding-right: 4px; }
          .msg-list-wrapper.announcement-channel .msg-item.announcement.them .msg-bubble { padding-left: 4px; padding-right: 10px; }
        }

        .msg-item .mra-wrapper { overflow: visible; }
        .msg-list-wrapper.text-channel .msg-bubble.them.has-tail { border-top-left-radius: 3px; }
        .msg-list-wrapper.text-channel .msg-bubble.me.has-tail { border-top-right-radius: 3px; }
        .msg-bubble.them.has-tail::before,
        .msg-bubble.them.has-tail::after,
        .msg-bubble.me.has-tail::before,
        .msg-bubble.me.has-tail::after {
          content: "";
          position: absolute;
          pointer-events: none;
        }
        .msg-bubble.them.has-tail::before {
          left: -7px;
          top: 1px;
          width: 8px;
          height: 10px;
          background: var(--message-tail-edge);
          clip-path: polygon(100% 0, 100% 100%, 0 0);
        }
        .msg-bubble.them.has-tail::after {
          left: -5px;
          top: 1px;
          width: 6px;
          height: 8px;
          background: var(--message-tail-fill);
          clip-path: polygon(100% 0, 100% 100%, 0 0);
        }
        .msg-bubble.me.has-tail::before {
          right: -7px;
          top: 1px;
          width: 8px;
          height: 10px;
          background: var(--message-tail-edge);
          clip-path: polygon(0 0, 0 100%, 100% 0);
        }
        .msg-bubble.me.has-tail::after {
          right: -5px;
          top: 1px;
          width: 6px;
          height: 8px;
          background: var(--message-tail-fill);
          clip-path: polygon(0 0, 0 100%, 100% 0);
        }

        .msg-list-wrapper.direct-message-list .msg-bubble.them,
        .msg-list-wrapper.direct-message-list .msg-bubble.me { border-radius: 10px; }
        .msg-list-wrapper.direct-message-list .msg-bubble.them.has-tail { border-top-left-radius: 10px; border-bottom-left-radius: 3px; }
        .msg-list-wrapper.direct-message-list .msg-bubble.me.has-tail { border-top-right-radius: 10px; border-bottom-right-radius: 3px; }
        .msg-list-wrapper.direct-message-list .msg-bubble.them.has-tail::before,
        .msg-list-wrapper.direct-message-list .msg-bubble.them.has-tail::after,
        .msg-list-wrapper.direct-message-list .msg-bubble.me.has-tail::before,
        .msg-list-wrapper.direct-message-list .msg-bubble.me.has-tail::after { top:auto; }
        .msg-list-wrapper.direct-message-list .msg-bubble.them.has-tail::before { bottom:1px; clip-path:polygon(100% 0,100% 100%,0 100%); }
        .msg-list-wrapper.direct-message-list .msg-bubble.them.has-tail::after { bottom:1px; clip-path:polygon(100% 0,100% 100%,0 100%); }
        .msg-list-wrapper.direct-message-list .msg-bubble.me.has-tail::before { bottom:1px; clip-path:polygon(0 0,0 100%,100% 100%); }
        .msg-list-wrapper.direct-message-list .msg-bubble.me.has-tail::after { bottom:1px; clip-path:polygon(0 0,0 100%,100% 100%); }
        .mra-wrapper.has-external-preview .msg-bubble.has-external-preview { width:100%; }

        .msg-user-name {
          border: 0;
          background: transparent;
          padding: 0;
          cursor: pointer;
          text-align: left;
          font-size: calc((13px) + 1px);
          font-weight: 700;
          color: var(--accent);
          margin-bottom: 2px;
          line-height: 1.2;
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }

        .msg-user-name-text {
          display: inline-block;
        }

        .msg-content {
          font-size: 14px;
          color: var(--text);
          line-height: 1.42;
          word-break: break-word;
          margin-inline: 1px;
        }
        .msg-item.me:not(.announcement) .msg-content { text-align: left; }
        .msg-item.me:not(.announcement) .msg-reply-quote { text-align: right; }
        .msg-item.announcement .mra-wrapper { align-items: flex-start !important; }
        .msg-item.announcement.me .mra-wrapper { margin-left: auto !important; margin-right: 0 !important; }
        .msg-item.announcement.them .mra-wrapper { margin-left: 0 !important; margin-right: auto !important; }
        .msg-item.announcement .msg-bubble,
        .msg-item.announcement .msg-content,
        .msg-item.announcement .msg-reply-quote { margin-left: 0; margin-right: auto; text-align: left; }
        .msg-item.announcement .msg-card-header { justify-content: space-between; }
        .msg-item.announcement .msg-card-header.outgoing .msg-card-menu-btn { order: 1; }
        .msg-item.announcement .msg-card-header.outgoing .msg-user-name { order: 2; flex-direction: row; justify-content: flex-start; text-align: left; }
        .msg-item.announcement .announcement-reply-button { align-self: flex-start; }
        .msg-mention{display:inline-flex;align-items:center;vertical-align:baseline;border:1px solid transparent;border-radius:6px;padding:1px 5px;font:inherit;font-weight:650;line-height:1.35;cursor:pointer;transition:background .16s,border-color .16s,color .16s,transform .16s}.msg-mention:hover{transform:translateY(-1px);filter:brightness(1.18)}.msg-mention:focus-visible{outline:2px solid currentColor;outline-offset:2px}.msg-mention.channel{color:#9bd4ff;background:rgba(79,157,255,.13);border-color:rgba(79,157,255,.12)}.msg-mention.user{color:#c5f7a4;background:rgba(156,255,0,.1);border-color:rgba(156,255,0,.1)}.msg-mention.role{color:var(--mention-color,#c7a7ff);background:color-mix(in srgb,var(--mention-color,#9b75df) 15%,transparent);border-color:color-mix(in srgb,var(--mention-color,#9b75df) 23%,transparent)}.msg-mention.everyone{color:#ffc979;background:rgba(245,158,11,.12);border-color:rgba(245,158,11,.12)}

        .msg-footer {
          width: 100%;
          min-width: 0;
          margin-top: 2px;
        }
        .msg-meta {
          display: flex;
          align-items: center;
          gap: 4px;
          justify-content: flex-end;
          margin-inline: 1px;
        }
        .msg-time { white-space: nowrap; }
        .msg-item.me .announcement-reply-button{align-self:flex-end}
        .msg-item.them .announcement-reply-button{align-self:flex-start}
  .announcement-reply-button{display:inline-flex;align-items:center;gap:5px;margin-top:-1px;padding:6px 10px;border:1px solid rgba(156,255,0,.24);border-top:0;border-radius:0 0 10px 10px;background:linear-gradient(180deg,rgba(156,255,0,.1),rgba(156,255,0,.035));color:#cfeabf;font:700 10px/1 inherit;cursor:pointer;transition:all .18s ease}
        .announcement-reply-button:hover{background:rgba(156,255,0,.17);border-color:rgba(156,255,0,.55);color:#9cff00;transform:translateY(1px)}

        .msg-time {
          font-size: calc((10px) + 1px);
          color: #a4aea5;
        }

        .msg-edited {
          font-size: calc((10px) + 1px);
          color: var(--text-secondary);
          font-style: italic;
        }

        .msg-reactions {
          display: flex;
          gap: 4px;
          margin-top: 4px;
          flex-wrap: wrap;
        }

        .reaction-btn {
          padding: 2px 6px;
          background: var(--surface);
          border: 1px solid var(--surface-border);
          border-radius: 8px;
          font-size: calc((11px) + 1px);
          cursor: pointer;
          transition: all 0.2s;
          color: var(--text-secondary);
        }

        .reaction-btn:hover {
          background: var(--accent-bg-soft);
          border-color: var(--accent-border);
          color: var(--accent);
        }

        .reaction-btn.reacted {
          background: var(--accent-bg-soft);
          border-color: var(--accent-border-strong);
          color: var(--accent);
        }

        .msg-item.them .rb-pill{background:rgba(255,255,255,.055);border-color:rgba(255,255,255,.14);color:#c5ceca}
        .msg-item.them .rb-pill:hover,.msg-item.them .rb-pill.reacted{background:rgba(255,255,255,.1);border-color:rgba(210,220,215,.35);color:#eef5ef}
        .msg-item.me .rb-pill{background:rgba(156,255,0,.08);border-color:rgba(156,255,0,.24);color:#cfeabf}
        .msg-item.me .rb-pill:hover,.msg-item.me .rb-pill.reacted{background:rgba(156,255,0,.15);border-color:rgba(156,255,0,.45);color:#eaffd8}

        @media (max-width: 768px) {
          .msg-avatar {
            width: 32px;
            height: 32px;
          }
          .mra-ann { width: min(84%, 760px); max-width: min(84%, 760px); }

          .msg-avatar-spacer {
            width: 32px;
          }

          .msg-avatar-fallback {
            font-size: calc((14px) + 1px);
          }

          .msg-bubble {
            max-width: 100%;
            min-width: 0;
            padding: 5px 9px 6px;
            border-radius: 10px;
          }

          .msg-list-wrapper .msg-item:not(.announcement) .mra-wrapper {
            flex: 0 1 auto;
            width: fit-content;
            max-width: calc(100% - 40px);
          }

          .msg-list-wrapper .msg-item:not(.announcement) .mra-wrapper .msg-bubble {
            width: fit-content;
            max-width: 100%;
            min-width: 0;
          }

          .msg-user-name {
            font-size: calc((11px) + 1px);
          }

          .msg-content {
            font-size: calc((13px) + 1px);
          }

          .msg-list-wrapper:not(.direct-message-list) { padding-left: 10px; padding-right: 10px; }
          .msg-list-wrapper.direct-message-list .msg-bubble { padding: 2px 4px; }
          .msg-list-wrapper .msg-item .mra-wrapper.has-external-preview { width: min(420px, 100%) !important; }
          .msg-list-wrapper .msg-item .mra-wrapper .msg-bubble.has-visual-attachments { width: 100%; max-width: 100%; }

        }

        @media (max-width: 768px) {
          .msg-list-wrapper:not(.direct-message-list) .msg-item.me:not(.announcement) .msg-avatar,
          .msg-list-wrapper:not(.direct-message-list) .msg-item.me:not(.announcement) .msg-avatar-spacer {
            display: none;
          }
          .msg-list-wrapper:not(.direct-message-list) .msg-item.me:not(.announcement) .mra-wrapper {
            max-width: min(88%, 520px);
          }
          .msg-list-wrapper:not(.direct-message-list) .msg-item.me:not(.announcement) .mra-wrapper.has-visual-attachments {
            width: min(320px, 88%);
            max-width: min(320px, 88%);
          }
        }
      `}</style>
    </div>
  );
};

export default MessageList;