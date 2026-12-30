// ============================================================================
// src/components/Shared/InAppNotificationToast.jsx — v6 DEDUP + WIRED
// ============================================================================
// Built directly on your exact v5 code you shared.
// Only added: stronger deduplication using contentKey to prevent duplicate toasts
// (especially for likes, follows, comments that may arrive from multiple sources).

import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, memo } from "react";
import notificationService from "../../services/notifications/notificationService";
import { pushService }     from "../../services/notifications/pushService";
import mediaUrlService     from "../../services/shared/mediaUrlService";
import dmMessageService   from "../../services/messages/dmMessageService";
import { Send }           from "lucide-react";

const TOAST_DURATION = 5000;
const MAX_TOASTS     = 3;

// Type → emoji
const TYPE_EMOJI = {
  like:                  "❤️",
  comment:               "💬",
  comment_reply:         "↩️",
  follow:                "👤",
  profile_view:          "👁️",
  share:                 "🔗",
  new_post:              "📝",
  new_reel:              "🎬",
  new_story:             "📖",
  milestone_followers:   "🏆",
  payment_confirmed:     "💳",
  admin_broadcast:       "📢",
  mention:               "@",
  ad_campaign_offer:     "📣",
  dm:                    "💬",
  incoming_call:         "📞",
  general:               "🔔",
};

// ── Single toast item (your exact component) ────────────────────────────────
const ToastItem = memo(({ toast, onDismiss, onNavigate, onReplyingChange }) => {
  const [visible, setVisible] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [replying, setReplying] = useState(false);
  const [sending, setSending] = useState(false);
  const [replyError, setReplyError] = useState("");
  const [replySent, setReplySent] = useState(false);
  const timerRef = useRef(null);
  const replyInputRef = useRef(null);

  useEffect(() => () => onReplyingChange?.(toast.id, false), [onReplyingChange, toast.id]);

  useEffect(() => {
    requestAnimationFrame(() => setVisible(true));

    if (replying || sending) {
      clearTimeout(timerRef.current);
      return () => clearTimeout(timerRef.current);
    }

    timerRef.current = setTimeout(() => {
      setVisible(false);
      setTimeout(() => onDismiss(toast.id), 350);
    }, toast.duration || TOAST_DURATION);

    return () => clearTimeout(timerRef.current);
  }, [toast.id, toast.duration, replying, sending, onDismiss]);

  useLayoutEffect(() => {
    if (!replying || !replyInputRef.current) return;
    replyInputRef.current.focus({ preventScroll: true });
  }, [replying]);

  useLayoutEffect(() => {
    const input = replyInputRef.current;
    if (!input || !replying) return;
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 96)}px`;
    input.style.overflowY = input.scrollHeight > 96 ? "auto" : "hidden";
  }, [replyText, replying]);

  const handleBeginReply = useCallback((event) => {
    event?.stopPropagation();
    clearTimeout(timerRef.current);
    setReplyError("");
    setReplySent(false);
    setReplying(true);
    onReplyingChange?.(toast.id, true);
  }, [onReplyingChange, toast.id]);

  const handleCancelReply = useCallback((event) => {
    event?.stopPropagation();
    setReplyText("");
    setReplyError("");
    setReplying(false);
    onReplyingChange?.(toast.id, false);
  }, [onReplyingChange, toast.id]);

  const handleReply = useCallback(async (event) => {
    event?.preventDefault();
    event?.stopPropagation();
    const content = replyText.trim();
    if (!content || sending) return;

    setSending(true);
    setReplyError("");
    setReplySent(false);
    try {
      const saved = await dmMessageService.sendMessage(
        toast.conversationId,
        content,
        toast.currentUserId,
      );
      if (!saved) throw new Error("Message could not be sent. Please try again.");
      setReplyText("");
      setReplySent(true);
      setReplying(false);
      onReplyingChange?.(toast.id, false);
    } catch (error) {
      setReplyError(error?.message || "Message could not be sent. Please try again.");
    } finally {
      setSending(false);
    }
  }, [onReplyingChange, replyText, sending, toast.conversationId, toast.currentUserId, toast.id]);

  const handleClick = useCallback(() => {
    clearTimeout(timerRef.current);
    setVisible(false);
    setTimeout(() => {
      onDismiss(toast.id);
      if (toast.type === "ad_campaign_offer") {
        window.dispatchEvent(new CustomEvent("xeevia:open-ad-offers"));
      } else if (toast.url && onNavigate) {
        onNavigate(toast.url);
      }
    }, 200);
  }, [toast, onDismiss, onNavigate]);

  const handleDismiss = useCallback((e) => {
    e.stopPropagation();
    clearTimeout(timerRef.current);
    setVisible(false);
    setTimeout(() => onDismiss(toast.id), 300);
  }, [toast.id, onDismiss]);

  const emoji = TYPE_EMOJI[toast.type] || "🔔";

  return (
    <div
      className={`iant-toast${toast.type === "dm" ? " iant-toast-dm" : ""}${visible ? " iant-visible" : " iant-hidden"}`}
      onClick={handleClick}
      role={toast.type === "dm" ? "status" : "alert"}
      aria-live="polite"
    >
      <div className="iant-left">
        {toast.avatar ? (
          <div className="iant-avatar">
            <img
              src={toast.avatar}
              alt=""
              onError={e => { e.target.style.display = "none"; e.target.nextSibling.style.display = "flex"; }}
            />
            <span className="iant-avatar-fb" style={{ display: "none" }}>
              {toast.actorName?.charAt(0)?.toUpperCase() || "?"}
            </span>
            <span className="iant-type-badge">{emoji}</span>
          </div>
        ) : (
          <div className="iant-emoji-avatar">
            <span>{emoji}</span>
          </div>
        )}
      </div>

      <div className="iant-body">
        {toast.title && <div className="iant-title">{toast.title}</div>}
        <div className="iant-msg">{toast.message}</div>
        {toast.type === "dm" && toast.conversationId && toast.senderId && toast.currentUserId && !replying && (
          <div className="iant-dm-actions" onClick={(event) => event.stopPropagation()}>
            <button type="button" className="iant-dm-open" onClick={handleClick}>Open chat</button>
            <button
              type="button"
              className="iant-dm-reply-trigger"
              onClick={handleBeginReply}
              aria-expanded={replying}
            >
              Reply
            </button>
          </div>
        )}
        {toast.type === "dm" && toast.conversationId && toast.senderId && toast.currentUserId && replying && (
          <form
            className="iant-dm-reply"
            onSubmit={handleReply}
            onClick={(event) => event.stopPropagation()}
          >
            <textarea
              ref={replyInputRef}
              aria-label={`Reply to ${toast.actorName || toast.title || "message"}`}
              placeholder="Write a reply…"
              value={replyText}
              rows={1}
              disabled={sending}
              onChange={(event) => {
                setReplyText(event.target.value);
                setReplyError("");
                setReplySent(false);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  handleReply(event);
                }
              }}
            />
            <div className="iant-dm-reply-actions">
              <button type="button" className="iant-dm-reply-cancel" onClick={handleCancelReply}>Cancel</button>
              <button type="submit" className="iant-dm-reply-send" disabled={!replyText.trim() || sending} aria-label="Send reply">
                <Send size={16} aria-hidden="true" />
                <span>{sending ? "Sending" : "Send"}</span>
              </button>
            </div>
            {replyError && <span className="iant-dm-reply-error" role="alert">{replyError}</span>}
          </form>
        )}
        {toast.type === "dm" && replySent && <div className="iant-dm-reply-sent" role="status">Reply sent</div>}
      </div>

      <button
        className="iant-close"
        onClick={handleDismiss}
        aria-label="Dismiss"
      >×</button>
    </div>
  );
});
ToastItem.displayName = "ToastItem";

// ── Main component (your v5 + stronger dedup) ───────────────────────────────
const InAppNotificationToast = ({ navigate, addToastRef }) => {
  const [toasts, setToasts]   = useState([]);
  const seenIds               = useRef(new Set());   // row.id dedup
  const seenContentKeys       = useRef(new Map());   // content fingerprint dedup
  const replyingToastIds      = useRef(new Set());

  const handleReplyingChange = useCallback((id, isReplying) => {
    if (isReplying) replyingToastIds.current.add(id);
    else replyingToastIds.current.delete(id);
  }, []);

  const addToast = useCallback((toast) => {
    if (!toast?.id && !toast?.message) return;

    const id  = toast.id || `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const contentKey = toast.contentKey || `${toast.type}:${toast.message || ''}`;

    // Strong deduplication
    if (seenIds.current.has(id)) return;
    if (seenContentKeys.current.has(contentKey)) return;

    seenIds.current.add(id);
    seenContentKeys.current.set(contentKey, Date.now());

    // Cleanup old entries
    setTimeout(() => seenIds.current.delete(id), 30000);
    setTimeout(() => seenContentKeys.current.delete(contentKey), 45000);

    setToasts(prev => {
      const next = [{ ...toast, id }, ...prev];
      while (next.length > MAX_TOASTS) {
        let removableIndex = -1;
        for (let index = next.length - 1; index >= 0; index -= 1) {
          if (!replyingToastIds.current.has(next[index].id)) {
            removableIndex = index;
            break;
          }
        }
        if (removableIndex < 0) break;
        next.splice(removableIndex, 1);
      }
      return next;
    });
  }, []);

  const dismissToast = useCallback((id) => {
    replyingToastIds.current.delete(id);
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  // Expose addToast via ref for App.jsx (your original)
  useEffect(() => {
    if (addToastRef) {
      addToastRef.current = (toastData) => {
        const detail = toastData.data || {};
        const senderId = toastData.senderId || detail.senderId || detail.sender_id || null;
        const senderAvatarId = toastData.senderAvatarId || detail.senderAvatarId || null;
        const avatar = toastData.senderAvatar || detail.senderAvatar ||
          (senderAvatarId ? mediaUrlService.resolveAvatarUrls(senderAvatarId, 96)[0] : null);
        addToast({
          id:      toastData.id || detail.messageId || `ext_${Date.now()}`,
          contentKey: detail.messageId ? `dm:${detail.messageId}` : undefined,
          type:    toastData.type    || "general",
          title:   toastData.title   || null,
          message: toastData.message || "",
          url:     toastData.url || detail.url || (toastData.type === "dm" && senderId
            ? `/messages?openUser=${encodeURIComponent(senderId)}`
            : null),
          avatar,
          actorName: toastData.senderName || detail.senderName || detail.sender_name || null,
          conversationId: toastData.conversationId || detail.conversationId || detail.conversation_id || null,
          senderId,
          currentUserId: toastData.currentUserId || detail.currentUserId || null,
          duration: toastData.duration || 5000,
        });
      };
    }
  }, [addToastRef, addToast]);

  // Listen on notificationService (your original + dedup)
  useEffect(() => {
    const unsub = notificationService.on("new_notification", (row) => {
      if (!row?.type || !row?.message) return;
      if (row.type === "dm") return;

      const notificationId =
        row.metadata?.notification_id || row.metadata?.event_id || row.id;
      addToast({
        id:         `notif_${notificationId}`,
        contentKey: `notification:${notificationId}`,
        type:       row.type,
        title:      row.type === "admin_broadcast" ? row.metadata?.sender_name || "Xeevia" : null,
        message:    row.message,
        actorName:  row.type === "admin_broadcast" ? row.metadata?.sender_name || "Xeevia" : null,
        avatar:     row.type === "admin_broadcast" ? row.metadata?.sender_logo_url || "/logo192.png" : null,
        url:        _resolveUrl(row),
        duration:   5500,
      });
    });

    return unsub;
  }, [addToast]);

  // Listen on pushService (your original)
  useEffect(() => {
    const unsub = pushService.on("push_received", (payload) => {
      if (!payload) return;
      const data = payload.data || {};
      const type = data.type || "general";

      if (type === "incoming_call") return; // handled by IncomingCallToast
      if (type === "dm") return; // realtime DM events provide the reply-capable toast

      const id = data.notification_id || `push_${Date.now()}`;

      addToast({
        id,
        contentKey: `notification:${id}`,
        type,
        title:   payload.title || null,
        message: payload.body  || data.message || "",
        avatar:  null,
        url:     data.url || "/",
        duration: 5000,
      });
    });

    return unsub;
  }, [addToast]);

  if (toasts.length === 0) return null;

  return (
    <>
      <div className="iant-container" aria-label="Notifications">
        {toasts.map(toast => (
          <ToastItem
            key={toast.id}
            toast={toast}
            onDismiss={dismissToast}
            onNavigate={navigate}
            onReplyingChange={handleReplyingChange}
          />
        ))}
      </div>
      <style>{CSS}</style>
    </>
  );
};

// Resolve deep-link URL (your exact function)
function _resolveUrl(row) {
  const { type, entity_id, actor_user_id } = row;
  switch (type) {
    case "like":
    case "comment":
    case "comment_reply":
    case "mention":
    case "new_post":
    case "share":        return entity_id ? `/post/${entity_id}` : "/";
    case "new_reel":     return entity_id ? `/reel/${entity_id}` : "/";
    case "new_story":    return entity_id ? `/story/${entity_id}` : "/";
    case "follow":
    case "profile_view": return actor_user_id ? `/profile/${actor_user_id}` : "/";
    case "payment_confirmed":
    case "milestone_followers": return "/account";
    case "admin_broadcast": return null;
    case "dm":           return actor_user_id ? `/messages?openUser=${encodeURIComponent(actor_user_id)}` : "/messages";
    default:             return "/";
  }
}

const CSS = `
  .iant-container {
    position: fixed;
    top: calc(env(safe-area-inset-top, 0px) + 12px);
    right: 12px;
    z-index: 99990;
    display: flex;
    flex-direction: column;
    gap: 8px;
    pointer-events: none;
    max-width: min(360px, calc(100vw - 24px));
  }

  .iant-toast {
    display: flex;
    align-items: center;
    gap: 10px;
    background: rgba(8, 8, 8, 0.98);
    border: 1px solid rgba(132, 204, 22, 0.2);
    border-radius: 16px;
    padding: 12px 14px;
    cursor: pointer;
    pointer-events: all;
    box-shadow:
      0 8px 32px rgba(0, 0, 0, 0.7),
      0 0 0 1px rgba(132, 204, 22, 0.05);
    backdrop-filter: blur(20px);
    -webkit-backdrop-filter: blur(20px);
    transition: transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.25s ease;
    transform: translateX(110%);
    opacity: 0;
    will-change: transform, opacity;
  }

  .iant-toast.iant-visible {
    transform: translateX(0);
    opacity: 1;
  }

  .iant-toast.iant-hidden {
    transform: translateX(110%);
    opacity: 0;
  }

  .iant-toast:hover {
    border-color: rgba(132, 204, 22, 0.4);
    background: rgba(12, 12, 12, 0.99);
  }
  .iant-toast-dm { align-items: flex-start; }
  .iant-toast-dm {
    border-color: rgba(132, 204, 22,  0.3);
    background: linear-gradient(145deg, rgba(17, 24, 19, .99), rgba(8, 10, 9, .99));
  }
  .iant-toast-dm.iant-visible { box-shadow: 0 14px 40px rgba(0, 0, 0, .56), 0 0 0 1px rgba(132, 204, 22, .08); }

  .iant-left { flex-shrink: 0; }

  .iant-avatar {
    position: relative;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: linear-gradient(135deg, #1a1a1a, #222);
    border: 2px solid rgba(132, 204, 22, 0.2);
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .iant-avatar img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .iant-avatar-fb {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: calc((16px) + 1px);
    font-weight: 800;
    color: #84cc16;
  }
  .iant-type-badge {
    position: absolute;
    bottom: -2px;
    right: -4px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: rgba(8, 8, 8, 0.95);
    border: 1.5px solid rgba(132, 204, 22, 0.3);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: calc((9px) + 1px);
  }

  .iant-emoji-avatar {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: rgba(132, 204, 22, 0.08);
    border: 1.5px solid rgba(132, 204, 22, 0.2);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: calc((18px) + 1px);
  }

  .iant-body {
    flex: 1;
    min-width: 0;
  }

  .iant-title {
    font-size: calc((11px) + 1px);
    font-weight: 800;
    color: #84cc16;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    margin-bottom: 2px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .iant-msg {
    font-size: calc((13px) + 1px);
    color: #c4c4c4;
    line-height: 1.4;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    word-break: break-word;
  }

  .iant-dm-reply {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
    margin-top: 9px;
  }
  .iant-dm-reply textarea {
    width: 100%;
    min-width: 0;
    min-height: 42px;
    max-height: 96px;
    padding: 10px 12px;
    border: 1px solid rgba(132, 204, 22, 0.28);
    border-radius: 13px;
    outline: none;
    resize: none;
    background: rgba(5, 8, 6, .82);
    color: #f3f4f6;
    font: inherit;
    font-size: 13px;
    line-height: 1.45;
    box-sizing: border-box;
  }
  .iant-dm-reply textarea:focus { border-color: rgba(163, 230, 53, .78); box-shadow: 0 0 0 3px rgba(132, 204, 22, .12); }
  .iant-dm-reply textarea::placeholder { color: #858b82; }
  .iant-dm-actions,
  .iant-dm-reply-actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 10px;
  }
  .iant-dm-actions button,
  .iant-dm-reply-actions button {
    min-height: 38px;
    padding: 0 13px;
    border: 1px solid transparent;
    border-radius: 12px;
    font: inherit;
    font-size: 12px;
    font-weight: 700;
    line-height: 1;
    cursor: pointer;
    transition: transform .16s ease, filter .16s ease, border-color .16s ease, background .16s ease;
  }
  .iant-dm-actions button:focus-visible,
  .iant-dm-reply-actions button:focus-visible,
  .iant-close:focus-visible {
    outline: 2px solid #bef264;
    outline-offset: 2px;
  }
  .iant-dm-actions button:hover:not(:disabled),
  .iant-dm-reply-actions button:hover:not(:disabled) {
    filter: brightness(1.12);
    transform: translateY(-1px);
  }
  .iant-dm-open,
  .iant-dm-reply-cancel {
    border-color: rgba(255,255,255,.12) !important;
    background: rgba(255,255,255,.045);
    color: #d3dbd1;
  }
  .iant-dm-reply-trigger,
  .iant-dm-reply-send {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    background: linear-gradient(135deg, #a3e635, #84cc16);
    color: #101608;
    box-shadow: 0 5px 14px rgba(132, 204, 22, .18);
  }
  .iant-dm-reply-actions button:disabled {
    cursor: not-allowed;
    opacity: .48;
    transform: none;
  }
  .iant-dm-reply-error,
  .iant-dm-reply-sent {
    display: block;
    margin-top: 2px;
    max-width: 100%;
    font-size: 11px;
    line-height: 1.3;
    color: #fca5a5;
  }
  .iant-dm-reply-sent { margin-top: 8px; color: #bef264; }

  .iant-close {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.08);
    color: #aab4a8;
    font-size: 18px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    flex-shrink: 0;
    transition: all 0.15s;
    line-height: 1;
  }
  .iant-close:hover {
    background: rgba(255, 255, 255, 0.1);
    color: #fff;
  }

  @media (max-width: 480px) {
    .iant-container {
      top: calc(env(safe-area-inset-top, 0px) + 8px);
      right: 8px;
      left: 8px;
      max-width: none;
    }
    .iant-toast-dm { padding: 13px 12px; }
    .iant-dm-actions button,
    .iant-dm-reply-actions button { min-height: 42px; }
  }
`;

export default InAppNotificationToast;