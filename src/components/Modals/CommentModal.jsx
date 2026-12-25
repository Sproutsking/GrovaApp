// src/components/Modals/CommentModal.jsx
// No toast — EP deducted on submit — threading — no import errors
// FIX 1: Overlay is nearly transparent (rgba(0,0,0,0.18)) — no dark curtain.
// FIX 2: onCommentPosted(delta) fires instantly after a successful post so
//         ReactionPanel updates its count without a page refresh.
import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import ReactDOM from "react-dom";
import {
  X,
  Heart,
  MessageCircle,
  Share2,
  Bookmark,
  Eye,
  Send,
  ChevronDown,
  ChevronUp,
  Check,
  Clock3,
  MessagesSquare,
  SlidersHorizontal,
  Maximize2,
  Minimize2,
} from "lucide-react";
import CommentModel from "../../models/CommentModel";
import LikeModel from "../../models/LikeModel";
import LikeBurst from "../Shared/LikeBurst";
import ShareModal from "./ShareModal";
import SaveFolderModal from "./SaveFolderModal";
import saveModel from "../../models/SaveModel";
import { supabase } from "../../services/config/supabase";
import {
  processEngagement,
  EP_COSTS as ENGAGEMENT_EP_COSTS,
} from "../../services/economy/epEconomyService";
import { sortComments } from "./commentSort";

const EP_COSTS = { comment: 4, comment_like: 0.5, reply: 2 };

// ── Comment Item ──────────────────────────────────────────────────────────────
const CommentItem = ({
  comment,
  contentType,
  parentContent,
  currentUser,
  onProfileClick,
  onReply,
  level = 0,
  maxLevel = 3,
  fullEngagementPanel = false,
}) => {
  const [showReplies, setShowReplies] = useState(true);
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(comment.likes || 0);
  const [viewCount, setViewCount] = useState(Number(comment.views) || 0);
  const [saved, setSaved] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [epErr, setEpErr] = useState(null);
  const [likeBurst, setLikeBurst] = useState(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const errTimer = useRef(null);
  const likeBurstId = useRef(0);
  const viewRef = useRef(null);
  const viewStarted = useRef(false);

  useEffect(() => {
    if (currentUser?.id) {
      LikeModel.checkIfLiked("comment", comment.id, currentUser.id).then(
        setLiked,
      );
      saveModel.checkIfSaved("comment", comment.id, currentUser.id).then(setSaved);
    }
    return () => clearTimeout(errTimer.current);
  }, [comment.id, currentUser?.id]);

  useEffect(() => setAvatarFailed(false), [comment.avatar]);

  useEffect(() => {
    if (!currentUser?.id || !viewRef.current || typeof window.IntersectionObserver !== "function") return undefined;
    let dwellTimer;
    const observer = new window.IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && entry.intersectionRatio >= 0.6 && !viewStarted.current) {
        dwellTimer = window.setTimeout(async () => {
          viewStarted.current = true;
          try {
            setViewCount(await CommentModel.recordView(comment.id));
          } catch (error) {
            viewStarted.current = false;
            console.warn("[CommentModal] Failed to record comment view:", error);
          }
        }, 2000);
      } else {
        window.clearTimeout(dwellTimer);
      }
    }, { threshold: [0.6] });

    observer.observe(viewRef.current);
    return () => {
      window.clearTimeout(dwellTimer);
      observer.disconnect();
    };
  }, [comment.id, currentUser?.id]);

  const showErr = (m) => {
    setEpErr(m);
    clearTimeout(errTimer.current);
    errTimer.current = setTimeout(() => setEpErr(null), 2500);
  };

  const handleLikeComment = async (event) => {
    if (!currentUser?.id) return;
    const rect = event.currentTarget?.getBoundingClientRect?.();
    const hasPointer = Number.isFinite(event.clientX) && Number.isFinite(event.clientY) && (event.clientX !== 0 || event.clientY !== 0);
    likeBurstId.current += 1;
    setLikeBurst({
      id: likeBurstId.current,
      x: hasPointer ? event.clientX : rect ? rect.left + rect.width / 2 : window.innerWidth / 2,
      y: hasPointer ? event.clientY : rect ? rect.top + rect.height / 2 : window.innerHeight / 2,
    });

    if (liked) {
      setLiked(false);
      setLikeCount((c) => Math.max(0, c - 1));
      LikeModel.toggleLike("comment", comment.id, currentUser.id).catch(() => {
        setLiked(true);
        setLikeCount((c) => c + 1);
      });
      return;
    }

    setLiked(true);
    setLikeCount((c) => c + 1);
    let persistedLike = false;
    try {
      await LikeModel.toggleLike("comment", comment.id, currentUser.id, { notify: false });
      persistedLike = true;
      const result = await processEngagement({
        actorId: currentUser.id,
        contentType: "comment",
        contentId: comment.id,
        engagementType: "like",
      });
      if (!result.success && !result.selfEngagement) throw new Error(result.error || "Comment like settlement failed");
    } catch (error) {
      if (persistedLike) {
        try {
          await LikeModel.toggleLike("comment", comment.id, currentUser.id, { notify: false });
        } catch (rollbackError) {
          setLiked(true);
          showErr(rollbackError?.message || "Comment like could not be rolled back. Refresh to sync.");
          return;
        }
      }
      setLiked(false);
      setLikeCount((c) => Math.max(0, c - 1));
      showErr(error?.message || "Comment like failed");
    }
  };

  const handleShareComment = async () => {
    if (!currentUser?.id || isSharing) return;
    setIsSharing(true);
    try {
      const idempotencyKey = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${currentUser.id}:${comment.id}:share:${Date.now()}`;
      const result = await processEngagement({
        actorId: currentUser.id,
        contentType: "comment",
        contentId: comment.id,
        engagementType: "share",
        idempotencyKey,
      });
      if (!result.success && !result.selfEngagement) {
        throw new Error(result.error || `Need ${ENGAGEMENT_EP_COSTS.share} EP to share.`);
      }
      setShowShareModal(true);
    } catch (error) {
      showErr(error?.message || "Could not share this comment. Please try again.");
    } finally {
      setIsSharing(false);
    }
  };

  const handleSaveComment = async () => {
    if (!currentUser?.id) return;
    if (!saved) {
      setShowSaveModal(true);
      return;
    }

    try {
      const { error } = await supabase
        .from("saved_content")
        .delete()
        .eq("user_id", currentUser.id)
        .eq("content_type", "comment")
        .eq("content_id", comment.id);
      if (error) throw error;
      setSaved(false);
    } catch (error) {
      showErr(error?.message || "Could not remove this saved comment.");
    }
  };

  const hasReplies = comment.replies?.length > 0;
  const canNest = level < maxLevel;

  return (
    <div className="comment-thread" ref={viewRef} style={{ marginLeft: `${level * 18}px` }}>
      {likeBurst && <LikeBurst key={likeBurst.id} x={likeBurst.x} y={likeBurst.y} onDone={() => setLikeBurst(null)} />}
      {epErr && <div className="ci-ep-err">⚡ {epErr}</div>}
      <div className="comment-item">
        <button
          type="button"
          className="comment-avatar"
          onClick={() => onProfileClick?.(comment)}
          aria-label={`Open ${comment.author || "user"}'s profile`}
        >
          {comment.avatar && !avatarFailed ? (
            <img
              src={comment.avatar}
              alt={comment.author}
              loading="lazy"
              decoding="async"
              onError={() => setAvatarFailed(true)}
            />
          ) : (
            <span>{comment.author?.charAt(0) || "U"}</span>
          )}
        </button>
        <div className="comment-content">
          <div className="comment-header">
            <span className="comment-author">{comment.author}</span>
            <span className="comment-time">{comment.timeAgo}</span>
          </div>
          <p className="comment-text">{comment.text}</p>
          <div className={`comment-actions${fullEngagementPanel ? " full-engagement-panel" : ""}`}>
            <button
              type="button"
              className="comment-action"
              onClick={() => onReply(comment)}
              aria-label={`Reply to ${comment.author || "comment"}${comment.totalReplies ? `, ${comment.totalReplies} replies` : ""}`}
            >
              <MessageCircle size={fullEngagementPanel ? 16 : 13} />
              <span>Reply</span>
              {fullEngagementPanel && comment.totalReplies > 0 && <span>{comment.totalReplies}</span>}
              {!fullEngagementPanel && <span className="ep-hint">{EP_COSTS.reply}EP</span>}
            </button>
            <button
              type="button"
              className={`comment-action${liked ? " active" : ""}`}
              onClick={handleLikeComment}
              aria-label={`${liked ? "Unlike" : "Like"} comment${likeCount > 0 ? `, ${likeCount} likes` : ""}`}
            >
              <Heart size={fullEngagementPanel ? 16 : 13} fill={liked ? "#ef4444" : "none"} />
              {likeCount > 0 && <span>{likeCount}</span>}
              {!fullEngagementPanel && <span className="ep-hint">{EP_COSTS.comment_like}EP</span>}
            </button>
            <button
              type="button"
              className="comment-action"
              onClick={handleShareComment}
              disabled={!currentUser?.id || isSharing}
              aria-label={`Share ${level > 0 ? "reply" : "comment"} by ${comment.author || "user"}`}
              title={`Share · costs ${ENGAGEMENT_EP_COSTS.share} EP`}
            >
              <Share2 size={fullEngagementPanel ? 16 : 13} />
            </button>
            <button
              type="button"
              className={`comment-action${saved ? " saved" : ""}`}
              onClick={handleSaveComment}
              disabled={!currentUser?.id}
              aria-label={`${saved ? "Unsave" : "Save"} ${level > 0 ? "reply" : "comment"} by ${comment.author || "user"}`}
              title={saved ? "Removing a save is free" : `Save · costs ${ENGAGEMENT_EP_COSTS.save} EP`}
            >
              <Bookmark
                size={fullEngagementPanel ? 16 : 13}
                fill={saved ? "#fbbf24" : "none"}
                color={saved ? "#fbbf24" : "currentColor"}
              />
            </button>
            <span
              className="comment-view-count"
              aria-label={`${viewCount} ${viewCount === 1 ? "view" : "views"}`}
              title="Unique viewers who opened this comment or reply"
            >
              <Eye size={fullEngagementPanel ? 16 : 13} aria-hidden="true" />
              <span>{viewCount}</span>
            </span>
            {fullEngagementPanel && hasReplies && (
              <button
                type="button"
                className="comment-action"
                onClick={() => setShowReplies(!showReplies)}
                aria-label={`${showReplies ? "Collapse" : "Expand"} ${comment.totalReplies} replies`}
              >
                {showReplies ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                <span>{comment.totalReplies}</span>
              </button>
            )}
            {!fullEngagementPanel && hasReplies && (
              <button
                type="button"
                className="comment-action"
                onClick={() => setShowReplies(!showReplies)}
                aria-label={`${showReplies ? "Collapse" : "Expand"} ${comment.totalReplies} replies`}
              >
                {showReplies ? (
                  <ChevronUp size={13} />
                ) : (
                  <ChevronDown size={13} />
                )}
                <span>
                  {comment.totalReplies}{" "}
                  {comment.totalReplies === 1 ? "reply" : "replies"}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
      {hasReplies && showReplies && canNest && (
        <div className="comment-replies">
          {comment.replies.map((reply) => (
            <CommentItem
              key={reply.id}
              comment={reply}
              contentType={contentType}
              parentContent={parentContent}
              currentUser={currentUser}
              onReply={onReply}
              onProfileClick={onProfileClick}
              fullEngagementPanel={fullEngagementPanel}
              level={level + 1}
              maxLevel={maxLevel}
            />
          ))}
        </div>
      )}
      {showShareModal && ReactDOM.createPortal(
        <ShareModal
          content={{
            ...parentContent,
            content: comment.text,
            caption: comment.text,
          }}
          contentType={contentType}
          currentUser={currentUser}
          shareLabel={level > 0 ? "reply" : "comment"}
          shareUrlOverride={`${typeof window !== "undefined" ? window.location.origin : ""}/${contentType}/${parentContent?.id}?comment=${encodeURIComponent(comment.id)}`}
          recordShare={false}
          onClose={() => setShowShareModal(false)}
        />,
        document.body,
      )}
      {showSaveModal && (
        <SaveFolderModal
          content={{ ...comment, id: comment.id, type: "comment" }}
          currentUser={currentUser}
          onClose={() => setShowSaveModal(false)}
          onSaved={() => {
            setSaved(true);
            setShowSaveModal(false);
          }}
        />
      )}
    </div>
  );
};

// ── Main Modal ────────────────────────────────────────────────────────────────
const CommentModal = ({
  content,
  onClose,
  currentUser,
  onProfileClick,
  isMobile = false,
  embedded = false,
  inlineThread = false,
  showEngagementPanel = false,
  onCommentPosted, // (delta: number) => void — fires instantly so count updates in feed
}) => {
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sortBy, setSortBy] = useState("recent");
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [epErr, setEpErr] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const errTimer = useRef(null);
  const textareaRef = useRef(null);
  const sortMenuRef = useRef(null);

  useEffect(() => {
    loadComments();
    return () => clearTimeout(errTimer.current);
  }, [content.id]);

  // Auto-focus textarea when switching to reply mode
  useEffect(() => {
    if (replyTo && textareaRef.current) textareaRef.current.focus();
  }, [replyTo]);

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    if (!newComment) {
      textarea.style.height = "";
      return;
    }
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 120)}px`;
  }, [newComment]);

  useEffect(() => {
    if (!showSortMenu) return undefined;
    const handlePointerDown = (event) => {
      if (!sortMenuRef.current?.contains(event.target)) setShowSortMenu(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setShowSortMenu(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showSortMenu]);

  const loadComments = async () => {
    try {
      setLoading(true);
      const fetched = await CommentModel.getComments(content.type, content.id);
      const visibleComments = fetched || [];
      setComments(visibleComments);
      const count = visibleComments.length;
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("xeevia:comment-count-updated", {
          detail: { contentType: content.type, contentId: content.id, count },
        }));
      }
    } catch (e) {
      console.error("Failed to load comments:", e);
    } finally {
      setLoading(false);
    }
  };

  const showErr = (m) => {
    setEpErr(m);
    clearTimeout(errTimer.current);
    errTimer.current = setTimeout(() => setEpErr(null), 3000);
  };

  const handleAddComment = async () => {
    if (!currentUser?.id || !newComment.trim() || submitting) return;

    setSubmitting(true);
    const savedText = newComment;
    const savedReplyTo = replyTo;
    // Clear input immediately for snappy UX
    setNewComment("");
    setReplyTo(null);

    try {
      const savedComment = await CommentModel.addComment(
        content.type,
        content.id,
        currentUser.id,
        savedText,
        savedReplyTo?.id || null,
      );

      // ── THE KEY FIX ───────────────────────────────────────────────────────
      // Fire BEFORE loadComments() — ReactionPanel sees +1 immediately.
      // Only top-level comments increment comments_count (not replies).
      if (onCommentPosted) {
        onCommentPosted(savedReplyTo ? 0 : 1, {
          isReply: Boolean(savedReplyTo),
          parentCommentId: savedReplyTo?.id || null,
          commentId: savedComment?.id || null,
        });
      }

      // Reload to show the real comment in the list
      await loadComments();
    } catch (e) {
      console.error("Failed to add comment:", e);
      showErr("Failed to post comment");
      // Restore the input so user doesn't lose their text
      setNewComment(savedText);
      setReplyTo(savedReplyTo);
      // Rollback the count we already fired
      if (!savedReplyTo && onCommentPosted) {
        onCommentPosted(-1);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const sortOptions = [
    { id: "recent", label: "Newest first", detail: "Fresh conversations", Icon: Clock3 },
    { id: "oldest", label: "Oldest first", detail: "Follow from the start", Icon: Clock3 },
    { id: "popular", label: "Most liked", detail: "Top reactions first", Icon: Heart },
    { id: "discussed", label: "Most discussed", detail: "Most replies first", Icon: MessagesSquare },
  ];
  const selectedSort = sortOptions.find((option) => option.id === sortBy) || sortOptions[0];
  const sorted = sortComments(comments, sortBy);

  return (
    <>
      {!embedded && <div className="comment-modal-overlay" onClick={onClose} />}

      <div
        className={`comment-modal${isMobile && !isFullscreen ? " comment-modal-mobile" : " comment-modal-desktop"}${embedded ? " comment-modal-embedded" : ""}${isFullscreen ? " comment-modal-fullscreen" : ""}${inlineThread ? " comment-modal-inline-thread" : ""}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="comment-modal-header"
          style={inlineThread ? { position: "relative" } : undefined}
        >
          <div className="comment-modal-title">
            <h3>Comments</h3>
            <span className="comment-count">{comments.length}</span>
          </div>
          <div className="comment-header-actions">
            <div className="comment-sort-menu-wrap" ref={sortMenuRef}>
              <button
                type="button"
                className={`comment-sort-trigger${showSortMenu ? " is-open" : ""}`}
                onClick={() => setShowSortMenu((open) => !open)}
                aria-label={`Sort comments: ${selectedSort.label}`}
                aria-haspopup="true"
                aria-expanded={showSortMenu}
              >
                <SlidersHorizontal size={14} aria-hidden="true" />
                <span>{selectedSort.label}</span>
                <ChevronDown size={13} aria-hidden="true" />
              </button>
              {showSortMenu && (
                <div className="comment-sort-popover" role="group" aria-label="Sort comments">
                  <div className="comment-sort-popover-heading">
                    <span>Sort comments</span>
                    <small>Choose what rises to the top</small>
                  </div>
                  {sortOptions.map(({ id, label, detail, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={sortBy === id}
                      className={`comment-sort-option${sortBy === id ? " selected" : ""}`}
                      onClick={() => {
                        setSortBy(id);
                        setShowSortMenu(false);
                      }}
                    >
                      <span className="comment-sort-option-icon"><Icon size={15} /></span>
                      <span className="comment-sort-option-copy">
                        <strong>{label}</strong>
                        <small>{detail}</small>
                      </span>
                      {sortBy === id && <Check className="comment-sort-option-check" size={16} />}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {isMobile && (
            <button
              className="comment-fullscreen-btn"
              onClick={() => setIsFullscreen((value) => !value)}
              aria-label={isFullscreen ? "Restore comments" : "Open comments full screen"}
            >
              {isFullscreen ? <Minimize2 size={20} /> : <Maximize2 size={20} />}
            </button>
            )}
            <button
              className="comment-close-btn"
              onClick={onClose}
              aria-label="Close"
            >
              <X size={22} />
            </button>
          </div>
        </div>

        {/* Comments list */}
        <div
          className="comments-list"
          style={inlineThread ? { flex: "none", overflowX: "visible", overflowY: "visible" } : undefined}
        >
          {loading ? (
            <div className="comments-loading">
              <div className="comments-spinner" />
              <span>Loading comments…</span>
            </div>
          ) : sorted.length === 0 ? (
            <div className="no-comments">
              <MessageCircle size={44} />
              <p>No comments yet</p>
              <span>
                Be first — costs {EP_COSTS.comment} EP, earns the creator more
              </span>
            </div>
          ) : (
            sorted.map((comment) => (
              <CommentItem
                key={comment.id}
                comment={comment}
                contentType={content.type}
                parentContent={content}
                currentUser={currentUser}
                onReply={setReplyTo}
                onProfileClick={onProfileClick}
                fullEngagementPanel={inlineThread || showEngagementPanel}
              />
            ))
          )}
        </div>

        {/* Input area */}
        <div
          className="comment-input-area"
          style={inlineThread ? { position: "sticky", bottom: 0, zIndex: 4 } : undefined}
        >
          {epErr && <div className="comment-ep-banner">⚡ {epErr}</div>}
          {replyTo && (
            <div className="reply-indicator">
              <span>
                Replying to {replyTo.author} · {EP_COSTS.reply} EP
              </span>
              <button
                onClick={() => setReplyTo(null)}
                aria-label="Cancel reply"
              >
                <X size={14} />
              </button>
            </div>
          )}
          <div className="comment-input-wrapper">
            <textarea
              ref={textareaRef}
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder={
                replyTo
                  ? `Reply to ${replyTo.author}... (${EP_COSTS.reply} EP)`
                  : `Add a comment... (${EP_COSTS.comment} EP)`
              }
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleAddComment();
                }
              }}
              rows={isMobile ? 2 : 1}
              disabled={submitting}
              maxLength={1000}
            />
            <button
              className="send-btn"
              onClick={handleAddComment}
              disabled={!newComment.trim() || submitting}
              aria-label="Post comment"
            >
              <Send size={18} />
            </button>
          </div>
          <div className="comment-footer-hint">
            {replyTo ? `${EP_COSTS.reply} EP` : `${EP_COSTS.comment} EP`} ·
            Creator earns 82%
          </div>
        </div>
      </div>

      <style>{`
        /* ── OVERLAY: nearly invisible — just a very faint tint ── */
        .comment-modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0, 0, 0, 0.18);
          backdrop-filter: blur(2px);
          -webkit-backdrop-filter: blur(2px);
          z-index: 100100;
        }

        /* ── MODAL PANEL ── */
        .comment-modal {
          position: fixed;
          z-index: 100101;
          background: #0a0a0a;
          border: 1px solid rgba(132, 204, 22, 0.3);
          border-radius: 20px;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          box-shadow:
            0 24px 80px rgba(0, 0, 0, 0.45),
            0 0 0 1px rgba(132, 204, 22, 0.08);
        }
        .comment-modal-desktop {
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          width: 70vw;
          min-width: 400px;
          max-width: 1100px;
          height: 90vh;
          max-height: 90vh;
          min-height: 0;
        }
        .comment-modal-fullscreen {
          width: 100vw;
          height: 100vh;
          max-height: 100vh;
          border-radius: 0;
        }
        .comment-modal-embedded {
          position: relative;
          inset: auto;
          top: auto;
          left: auto;
          transform: none;
          width: 100%;
          max-height: none;
          height: 100%;
          border: 0;
          border-radius: 0;
          box-shadow: none;
          background: transparent;
        }
        .comment-modal-inline-thread {
          position: relative;
          width: 100%;
          height: auto;
          max-height: none;
          min-height: 0;
          overflow: visible;
          border: 0;
          border-radius: 0;
          box-shadow: none;
          background: #000;
        }
        .comment-modal-inline-thread .comment-modal-header {
          position: relative;
          min-height: 48px;
          padding: 8px 12px;
          background: #080908;
        }
        .comment-modal-inline-thread .comment-close-btn,
        .comment-modal-inline-thread .comment-fullscreen-btn {
          display: none;
        }
        .comment-modal-inline-thread .comments-list {
          flex: none;
          overflow: visible;
          padding: 8px 12px 14px;
        }
        .comment-modal-inline-thread .comment-input-area {
          position: sticky;
          bottom: 0;
          z-index: 4;
          padding: 8px 16px calc(9px + env(safe-area-inset-bottom, 0px));
          border-top: 1px solid rgba(255, 255, 255, 0.12);
          background: #090a09;
        }
        .comment-modal-inline-thread .comment-input-wrapper textarea {
          height: 40px;
          min-height: 40px;
          padding: 8px 13px;
          border-radius: 22px;
        }
        .comment-modal-inline-thread .send-btn {
          width: 40px;
          height: 40px;
          border-radius: 50%;
        }
        .comment-modal-inline-thread .comment-footer-hint {
          margin-top: 3px;
        }
        .comment-modal-embedded.comment-modal-fullscreen {
          position: fixed;
          inset: 0;
          width: 100vw;
          height: 100dvh;
          max-height: 100dvh;
          border-radius: 0;
          background: #0a0a0a;
          z-index: 100101;
        }
        .comment-modal-mobile {
          bottom: 0;
          left: 0;
          right: 0;
          width: 100%;
          max-height: 92vh;
          border-radius: 20px 20px 0 0;
        }

        /* ── HEADER ── */
        .comment-modal-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 18px 20px;
          border-bottom: 1px solid rgba(132, 204, 22, 0.15);
          background: rgba(132, 204, 22, 0.04);
          flex-shrink: 0;
        }
        .comment-modal-title {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .comment-header-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-left: auto;
        }
        .comment-modal-title h3 {
          font-size: calc((17px) + 1px);
          font-weight: 700;
          color: #fff;
          margin: 0;
        }
        .comment-count {
          padding: 2px 9px;
          background: rgba(132, 204, 22, 0.18);
          border-radius: 12px;
          font-size: calc((12px) + 1px);
          color: #84cc16;
          font-weight: 700;
          transition: all 0.2s;
        }
        .comment-close-btn {
          background: rgba(255, 255, 255, 0.06);
          border: none;
          color: #fff;
          cursor: pointer;
          padding: 6px;
          border-radius: 10px;
          transition:
            background 0.2s,
            color 0.2s;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .comment-close-btn:hover {
          background: rgba(132, 204, 22, 0.15);
          color: #84cc16;
        }
        .comment-fullscreen-btn {
          display: none;
          background: rgba(255, 255, 255, 0.06);
          border: none;
          color: #f2f7ee;
          cursor: pointer;
          padding: 6px;
          border-radius: 10px;
          align-items: center;
          justify-content: center;
        }
        .comment-sort-menu-wrap {
          position: relative;
          display: flex;
          align-items: center;
        }
        .comment-sort-trigger {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 38px;
          max-width: 190px;
          padding: 0 12px;
          border: 1px solid rgba(255,255,255,.11);
          border-radius: 11px;
          background: linear-gradient(180deg,rgba(255,255,255,.075),rgba(255,255,255,.035));
          color: #e7e9e5;
          font-family: inherit;
          font-size: calc((12px) + 1px);
          font-weight: 600;
          cursor: pointer;
          transition: border-color .16s, background .16s, box-shadow .16s, transform .16s;
        }
        .comment-sort-trigger > svg:first-child { color: #a3e635; flex: 0 0 auto; }
        .comment-sort-trigger > svg:last-child { color: #8a8e86; flex: 0 0 auto; transition:transform .16s; }
        .comment-sort-trigger > span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .comment-sort-trigger:hover,
        .comment-sort-trigger.is-open {
          border-color:rgba(163,230,53,.42);
          background:linear-gradient(180deg,rgba(163,230,53,.12),rgba(255,255,255,.045));
          box-shadow:0 0 0 3px rgba(163,230,53,.06);
        }
        .comment-sort-trigger.is-open > svg:last-child { transform:rotate(180deg); }
        .comment-sort-trigger:focus-visible,
        .comment-sort-option:focus-visible {
          outline:2px solid rgba(163,230,53,.8);
          outline-offset:2px;
        }
        .comment-sort-popover {
          position:absolute;
          z-index:20;
          top:calc(100% + 9px);
          right:0;
          width:min(258px,calc(100vw - 32px));
          padding:7px;
          border:1px solid rgba(255,255,255,.12);
          border-radius:15px;
          background:rgba(17,18,16,.98);
          box-shadow:0 18px 48px rgba(0,0,0,.58),inset 0 1px rgba(255,255,255,.045);
          backdrop-filter:blur(18px);
          -webkit-backdrop-filter:blur(18px);
          animation:commentSortIn .14s ease-out both;
        }
        @keyframes commentSortIn {
          from { opacity:0; transform:translateY(-5px) scale(.985); }
          to { opacity:1; transform:translateY(0) scale(1); }
        }
        .comment-sort-popover-heading {
          display:flex;
          flex-direction:column;
          gap:3px;
          padding:9px 10px 10px;
        }
        .comment-sort-popover-heading span { color:#f4f5f2; font-size:calc((12px) + 1px); font-weight:750; }
        .comment-sort-popover-heading small { color:#858980; font-size:calc((10px) + 1px); }
        .comment-sort-option {
          display:flex;
          align-items:center;
          gap:10px;
          width:100%;
          min-height:48px;
          padding:7px 9px;
          border:1px solid transparent;
          border-radius:10px;
          background:transparent;
          color:#d9ddd5;
          text-align:left;
          cursor:pointer;
          transition:background .14s,border-color .14s,color .14s;
        }
        .comment-sort-option:hover { background:rgba(255,255,255,.055); }
        .comment-sort-option.selected {
          border-color:rgba(163,230,53,.16);
          background:rgba(163,230,53,.085);
          color:#f4f7ed;
        }
        .comment-sort-option-icon {
          display:grid;
          place-items:center;
          width:30px;
          height:30px;
          flex:0 0 auto;
          border:1px solid rgba(255,255,255,.08);
          border-radius:9px;
          background:rgba(255,255,255,.04);
          color:#a3a79f;
        }
        .comment-sort-option.selected .comment-sort-option-icon {
          border-color:rgba(163,230,53,.2);
          background:rgba(163,230,53,.12);
          color:#b4ef62;
        }
        .comment-sort-option-copy { display:flex; flex:1; flex-direction:column; gap:3px; min-width:0; }
        .comment-sort-option-copy strong { color:inherit; font-size:calc((11px) + 1px); font-weight:700; }
        .comment-sort-option-copy small { color:#858980; font-size:calc((10px) + 1px); }
        .comment-sort-option-check { color:#a3e635; flex:0 0 auto; }
        @media(max-width:768px) {
          .comment-sort-trigger { min-height:34px; max-width:164px; padding:0 9px; gap:6px; }
          .comment-sort-popover { width:min(250px,calc(100vw - 28px)); }
        }
        @media (max-width: 768px) {
          .comment-fullscreen-btn { display: flex; }
          .comment-modal-header { gap: 8px; min-width: 0; }
          .comment-modal-title { flex: 1 1 auto; min-width: 0; gap: 7px; }
          .comment-header-actions { flex: 0 0 auto; gap: 5px; }
        }

        /* ── SORT BAR ── */
        .comment-sort-bar {
          display: flex;
          gap: 8px;
          padding: 10px 20px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.06);
          flex-shrink: 0;
          box-sizing: border-box;
        }
        .sort-btn {
          padding: 5px 16px;
          background: none;
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 20px;
          color: #737373;
          font-size: calc((12px) + 1px);
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
        }
        .sort-btn.active {
          background: rgba(132, 204, 22, 0.18);
          border-color: #84cc16;
          color: #84cc16;
        }
        /* ── COMMENTS LIST ── */
        .comments-list {
          flex: 1;
          overflow-y: auto;
          padding: 14px 20px;
          overscroll-behavior: contain;
        }
        .comments-list::-webkit-scrollbar {
          width: 4px;
        }
        .comments-list::-webkit-scrollbar-track {
          background: transparent;
        }
        .comments-list::-webkit-scrollbar-thumb {
          background: rgba(132, 204, 22, 0.2);
          border-radius: 3px;
        }
        .comments-loading {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 12px;
          padding: 40px 20px;
          color: #737373;
          font-size: calc((13px) + 1px);
        }
        .comments-spinner {
          width: 26px;
          height: 26px;
          border: 2px solid rgba(132, 204, 22, 0.2);
          border-top-color: #84cc16;
          border-radius: 50%;
          animation: spin 0.75s linear infinite;
        }
        @keyframes spin {
          to {
            transform: rotate(360deg);
          }
        }
        .no-comments {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 36px 20px;
          color: #737373;
          text-align: center;
          gap: 10px;
        }
        .no-comments p {
          margin: 0;
          font-size: calc((15px) + 1px);
          font-weight: 600;
          color: #a3a3a3;
        }
        .no-comments span {
          font-size: calc((13px) + 1px);
        }

        /* ── COMMENT ITEM ── */
        .comment-thread {
          margin-bottom: 14px;
        }
        .ci-ep-err {
          color: #f87171;
          font-size: calc((11px) + 1px);
          margin-bottom: 4px;
        }
        .comment-item {
          display: flex;
          gap: 10px;
          padding: 10px 0;
        }
        .comment-avatar {
          width: 34px;
          height: 34px;
          border-radius: 50%;
          background: linear-gradient(135deg, #84cc16, #65a30d);
          display: flex;
          align-items: center;
          justify-content: center;
          color: #000;
          font-weight: 700;
          font-size: calc((13px) + 1px);
          flex-shrink: 0;
          overflow: hidden;
          border: 2px solid rgba(190, 255, 104, 0.78);
          box-shadow: 0 0 0 2px rgba(132, 204, 22, 0.18), 0 0 14px rgba(132, 204, 22, 0.3);
          cursor: pointer;
          padding: 0;
          transition: transform 0.16s ease, filter 0.16s ease, box-shadow 0.16s ease;
        }
        .comment-avatar:hover,
        .comment-avatar:focus-visible {
          transform: scale(1.08);
          filter: brightness(1.2);
          box-shadow: 0 0 0 3px rgba(190, 255, 104, 0.34), 0 0 18px rgba(132, 204, 22, 0.55);
          outline: none;
        }
        .comment-avatar img {
          display: block;
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: center;
        }
        .comment-content {
          flex: 1;
          min-width: 0;
        }
        .comment-header {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 3px;
        }
        .comment-author {
          font-size: calc((13px) + 1px);
          font-weight: 600;
          color: #fff;
        }
        .comment-time {
          font-size: calc((11px) + 1px);
          color: #737373;
        }
        .comment-text {
          font-size: calc((13px) + 1px);
          color: #e5e5e5;
          margin: 0 0 7px;
          line-height: 1.5;
          word-wrap: break-word;
        }
        .comment-actions {
          display: flex;
          align-items: center;
          gap: 14px;
        }
        .comment-action {
          display: flex;
          align-items: center;
          gap: 4px;
          background: none;
          border: none;
          color: #737373;
          font-size: calc((11px) + 1px);
          font-weight: 600;
          cursor: pointer;
          transition: color 0.2s;
          padding: 2px 0;
        }
        .comment-action:hover,
        .comment-action.active {
          color: #84cc16;
        }
        .comment-action.saved,
        .full-engagement-panel .comment-action.saved {
          color: #fbbf24;
        }
        .comment-action:disabled {
          cursor: not-allowed;
          opacity: .45;
        }
        .full-engagement-panel {
          justify-content: space-between;
          gap: 8px;
          width: 100%;
          padding: 5px 2px 0;
          border-top: 1px solid rgba(255,255,255,.07);
        }
        .full-engagement-panel .comment-action {
          justify-content: center;
          min-width: 44px;
          min-height: 36px;
          padding: 5px 8px;
          gap: 6px;
          border-radius: 18px;
          font-size: 12px;
          transition:color .16s ease,background-color .16s ease;
        }
        .full-engagement-panel .comment-action:hover {
          background:rgba(255,255,255,.06);
        }
        .full-engagement-panel .comment-action.active {
          color: #ef4444;
        }
        .full-engagement-panel .comment-action.saved {
          color: #fbbf24;
        }
        .comment-view-count {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          min-width: 44px;
          min-height: 36px;
          padding: 5px 8px;
          color: #777b73;
          font-size: 12px;
          font-weight: 600;
          font-variant-numeric: tabular-nums;
        }
        .comment-view-count svg {
          flex-shrink: 0;
        }
        .ep-hint {
          color: rgba(200, 245, 66, 0.45);
          font-size: calc((10px) + 1px);
        }
        .comment-replies {
          margin-top: 6px;
        }

        /* ── INPUT AREA ── */
        .comment-input-area {
          padding: 14px 20px;
          border-top: 1px solid rgba(132, 204, 22, 0.15);
          flex-shrink: 0;
          background: rgba(0, 0, 0, 0.3);
        }
        .comment-ep-banner {
          background: rgba(239, 68, 68, 0.08);
          border: 1px solid rgba(239, 68, 68, 0.22);
          border-radius: 8px;
          color: #f87171;
          font-size: calc((12px) + 1px);
          padding: 8px 12px;
          margin-bottom: 8px;
        }
        .reply-indicator {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 7px 11px;
          background: rgba(132, 204, 22, 0.08);
          border: 1px solid rgba(132, 204, 22, 0.15);
          border-radius: 8px;
          margin-bottom: 7px;
          font-size: calc((12px) + 1px);
          color: #84cc16;
        }
        .reply-indicator button {
          background: none;
          border: none;
          color: #ef4444;
          cursor: pointer;
          padding: 3px;
          border-radius: 4px;
          display: flex;
        }
        .comment-input-wrapper {
          display: flex;
          gap: 10px;
          align-items: center;
        }
        .comment-input-wrapper textarea {
          flex: 1;
          min-height: 40px;
          max-height: 120px;
          overflow-y: auto;
          padding: 11px 14px;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(132, 204, 22, 0.2);
          border-radius: 12px;
          color: #fff;
          font-size: calc((13px) + 1px);
          resize: none;
          font-family: inherit;
          transition: border-color 0.2s;
          line-height: 1.5;
        }
        .comment-input-wrapper textarea::placeholder {
          color: #525252;
        }
        .comment-input-wrapper textarea:focus {
          outline: none;
          border-color: #84cc16;
          background: rgba(255, 255, 255, 0.07);
        }
        .comment-input-wrapper textarea:disabled {
          opacity: 0.5;
        }
        .send-btn {
          width: 44px;
          height: 44px;
          border-radius: 12px;
          background: linear-gradient(135deg, #84cc16, #65a30d);
          border: none;
          color: #000;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition:
            transform 0.2s,
            opacity 0.2s;
          flex-shrink: 0;
        }
        .send-btn:hover:not(:disabled) {
          transform: scale(1.06);
        }
        .send-btn:active:not(:disabled) {
          transform: scale(0.95);
        }
        .send-btn:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }
        .comment-footer-hint {
          font-size: calc((11px) + 1px);
          color: #3f3f46;
          margin-top: 6px;
          padding-left: 2px;
        }
        @media(max-width:768px){
          .comment-modal-fullscreen{height:100dvh;max-height:100dvh;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}
          .comment-modal-header{padding:10px 14px;min-height:48px}
          .comment-sort-bar{padding:8px 14px;justify-content:flex-end}
          .comment-sort-bar .sort-btn{display:none}
          .comments-list{padding:12px 14px}
          .comment-input-area{padding:10px 14px calc(12px + env(safe-area-inset-bottom,0px))}
        }
        @media(max-width:420px) {
          .comment-modal-header { padding: 8px 10px; gap: 6px; }
          .comment-modal-title h3 { font-size: 16px; }
          .comment-count { padding: 2px 7px; font-size: 11px; }
          .comment-sort-trigger { width: 36px; min-width: 36px; max-width: 36px; height: 36px; padding: 0; }
          .comment-sort-trigger > span,
          .comment-sort-trigger > svg:last-child { display: none; }
          .comment-fullscreen-btn,
          .comment-close-btn { width: 34px; height: 34px; padding: 5px; }
        }
      `}</style>
    </>
  );
};

export default CommentModal;
