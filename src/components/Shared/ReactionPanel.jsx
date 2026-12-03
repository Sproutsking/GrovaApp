// src/components/Reactions/ReactionPanel.jsx
// ============================================================================
// REACTION PANEL — Fully optimistic UI with atomic EP economy
//
// EP FLOW PER ACTION:
//   Like on post/reel/story:
//     processEngagement(contentType='post|reel|story', type='like')
//     + toggleLike in DB  (both run in parallel for speed)
//
//   Comment on post/reel/story:
//     CommentModal handles submit → calls processEngagement(type='comment')
//     with contentType = post|reel|story, contentId = original content
//
//   Reply to a comment:
//     CommentModal handles submit → calls processEngagement(type='reply')
//     with contentType = 'comment', contentId = parent comment ID
//     (DB function resolves post owner automatically — chain reaction fires)
//
//   Share:
//     processEngagement(contentType, type='share') fires in background
//     Count bumped optimistically; rolled back if EP insufficient
//
//   Save: the saved_content insert is settled atomically by the database trigger.
//
// SELF-ENGAGEMENT:
//   processEngagement returns { selfEngagement: true } — the like/share is
//   still recorded in the DB but no EP moves in either direction.
// ============================================================================

import React, { useState, useEffect, useRef, useCallback } from 'react';
import ReactDOM from 'react-dom';
import { Heart, MessageCircle, Share2, Eye, Bookmark } from 'lucide-react';
import LikeModel from '../../models/LikeModel';
import CommentModal from '../Modals/CommentModal';
import ShareModal from '../Modals/ShareModal';
import SaveFolderModal from '../Modals/SaveFolderModal';
import LikeBurst from './LikeBurst';
import { supabase } from '../../services/config/supabase';
import {
  processEngagement,
  canAffordEngagement,
  invalidateEPCache,
  EP_COSTS,
  getDistributionBreakdown,
} from '../../services/economy/epEconomyService';

// ── Number formatter ──────────────────────────────────────────────────────────
function fmt(n) {
  if (!n) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

// ── View tracking: 3 s dwell, once per session, never own views ───────────────
const _viewedThisSession = new Set();

function startViewTimer(contentType, contentId, userId) {
  const key = `${contentType}:${contentId}`;
  if (_viewedThisSession.has(key)) return null;

  const timer = setTimeout(async () => {
    if (_viewedThisSession.has(key)) return;
    _viewedThisSession.add(key);
    try {
      const tableMap = { post: 'posts', reel: 'reels', story: 'stories' };
      const table    = tableMap[contentType];
      if (!table) return;

      const { data: row } = await supabase
        .from(table)
        .select('views, user_id')
        .eq('id', contentId)
        .single();

      if (!row || row.user_id === userId) return; // never count own view
      await supabase
        .from(table)
        .update({ views: (row.views || 0) + 1 })
        .eq('id', contentId);
    } catch {
      /* silent — view tracking must never disrupt the UI */
    }
  }, 3_000);

  return () => clearTimeout(timer);
}

// ── Saved-content helpers ─────────────────────────────────────────────────────
async function checkSaved(contentType, contentId, userId) {
  try {
    const { data } = await supabase
      .from('saved_content')
      .select('id')
      .eq('user_id',      userId)
      .eq('content_type', contentType)
      .eq('content_id',   contentId)
      .limit(1)
      .maybeSingle();
    return !!data;
  } catch {
    return false;
  }
}

async function removeSaved(contentType, contentId, userId) {
  const { error } = await supabase
    .from('saved_content')
    .delete()
    .eq('user_id',      userId)
    .eq('content_type', contentType)
    .eq('content_id',   contentId);
  if (error) throw error;
}

// =============================================================================
const ReactionPanel = ({
  content,          // { id, type, user_id, likes, comments_count, shares, views }
  currentUser,      // { id, username }
  layout    = 'horizontal',
  showSave  = true,
  showViews = true,
  compact   = false,
  className = '',
  onComment,        // optional: open custom comment UI instead of built-in modal
  onProfileClick,   // optional: open a commenter profile from the modal
  onShare,          // optional: open custom share UI instead of built-in modal
  onCommented,      // (updatedContent) → notify parent of comment count change
  onContentUpdate,  // (updatedContent) → generic parent patch
}) => {
  const [liked,          setLiked]          = useState(false);
  const [saved,          setSaved]          = useState(false);
  const [likeCount,      setLikeCount]      = useState(content.likes          ?? 0);
  const [commentCount,   setCommentCount]   = useState(content.comments_count ?? 0);
  const [shareCount,     setShareCount]     = useState(content.shares         ?? 0);
  const [viewCount,      setViewCount]      = useState(content.views          ?? 0);
  const [showComments,   setShowComments]   = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showSaveModal,  setShowSaveModal]  = useState(false);
  const [epError,        setEpError]        = useState(null);
  const [isLiking,       setIsLiking]       = useState(false);
  const [isSaving,       setIsSaving]       = useState(false);
  const [isSharing,      setIsSharing]      = useState(false);
  const [likeBurst,      setLikeBurst]      = useState(null);

  const likeRef     = useRef(null);
  const saveRef     = useRef(null);
  const epErrTimer  = useRef(null);
  const viewCleanup = useRef(null);
  const likeBurstId = useRef(0);
  const shareAttempt = useRef(null);

  const burstLike = useCallback(({ x, y }) => {
    likeBurstId.current += 1;
    setLikeBurst({
      id: likeBurstId.current,
      x,
      y,
    });
  }, []);

  // ── Mount: resolve liked/saved, start view timer ──────────────────────────
  useEffect(() => {
    if (!currentUser?.id) return;
    let mounted = true;

    LikeModel.checkIfLiked(content.type, content.id, currentUser.id)
      .then(v  => { if (mounted) setLiked(v); })
      .catch(() => {});

    checkSaved(content.type, content.id, currentUser.id)
      .then(v  => { if (mounted) setSaved(v); })
      .catch(() => {});

    viewCleanup.current = startViewTimer(content.type, content.id, currentUser.id);

    return () => {
      mounted = false;
      if (viewCleanup.current) viewCleanup.current();
    };
  }, [content.id, content.type, currentUser?.id]);

  // ── Sync counts when parent re-renders with fresh DB data ─────────────────
  useEffect(() => { setLikeCount(content.likes          ?? 0); }, [content.likes]);
  useEffect(() => { setCommentCount(content.comments_count ?? 0); }, [content.comments_count]);
  useEffect(() => { setShareCount(content.shares         ?? 0); }, [content.shares]);
  useEffect(() => { setViewCount(content.views           ?? 0); }, [content.views]);

  useEffect(() => {
    const handleCommentCountUpdate = (event) => {
      const { contentType, contentId, count } = event.detail || {};
      if (contentType !== content.type || contentId !== content.id || !Number.isFinite(count)) return;
      setCommentCount(count);
      const updated = { ...content, comments_count: count };
      onCommented?.(updated);
      onContentUpdate?.(updated);
    };
    window.addEventListener('xeevia:comment-count-updated', handleCommentCountUpdate);
    return () => window.removeEventListener('xeevia:comment-count-updated', handleCommentCountUpdate);
  }, [content, onCommented, onContentUpdate]);

  // ── EP error toast (auto-dismisses after 3 s) ─────────────────────────────
  const showEpError = useCallback((msg) => {
    setEpError(msg);
    clearTimeout(epErrTimer.current);
    epErrTimer.current = setTimeout(() => setEpError(null), 3_000);
  }, []);

  // ── Ripple pop animation ──────────────────────────────────────────────────
  const ripple = (ref) => {
    if (!ref.current) return;
    ref.current.classList.remove('rp-pop');
    void ref.current.offsetWidth;
    ref.current.classList.add('rp-pop');
  };

  // ══════════════════════════════════════════════════════════════════════════
  // LIKE
  // ══════════════════════════════════════════════════════════════════════════
  const handleLike = useCallback(async (e) => {
    e.stopPropagation();
    if (!currentUser?.id || isLiking) return;
    const rect = e.currentTarget?.getBoundingClientRect?.();
    const hasPointer = Number.isFinite(e.clientX) && Number.isFinite(e.clientY) && (e.clientX !== 0 || e.clientY !== 0);
    const burstPosition = {
      x: hasPointer ? e.clientX : rect ? rect.left + rect.width / 2 : window.innerWidth / 2,
      y: hasPointer ? e.clientY : rect ? rect.top + rect.height / 2 : window.innerHeight / 2,
    };
    setIsLiking(true);

    // ── Unlike: no EP cost, just remove the like ─────────────────────────
    if (liked) {
      burstLike(burstPosition);
      setLiked(false);
      setLikeCount(c => Math.max(0, c - 1));

      LikeModel.toggleLike(content.type, content.id, currentUser.id)
        .then(result => {
          if (typeof result?.newCount === 'number') setLikeCount(result.newCount);
        })
        .catch(() => {
          // Rollback
          setLiked(true);
          setLikeCount(c => c + 1);
        })
        .finally(() => setIsLiking(false));
      return;
    }

    // ── Like: pre-flight EP check (uses 30 s cache, no extra DB hit) ─────
    const affordable = await canAffordEngagement(currentUser.id, 'like');
    if (!affordable) {
      showEpError(`Need ${EP_COSTS.like} EP to like.`);
      setIsLiking(false);
      return;
    }

    // Show the response immediately, but persist before settling EP.
    burstLike(burstPosition);
    setLiked(true);
    setLikeCount(c => c + 1);

    let persistedLike = false;
    try {
      const likeResult = await LikeModel.toggleLike(content.type, content.id, currentUser.id, { notify: false });
      persistedLike = likeResult.liked;

      const epResult = await processEngagement({
        actorId:        currentUser.id,
        contentType:    content.type,
        contentId:      content.id,
        engagementType: 'like',
      });

      if (!epResult.success && !epResult.selfEngagement) {
        await LikeModel.toggleLike(content.type, content.id, currentUser.id, { notify: false });
        persistedLike = false;
        setLiked(false);
        setLikeCount(c => Math.max(0, c - 1));
        invalidateEPCache(currentUser.id);
        showEpError(epResult.error ?? `Need ${EP_COSTS.like} EP to like.`);
        return;
      }

      if (typeof likeResult.newCount === 'number') setLikeCount(likeResult.newCount);
    } catch (error) {
      if (persistedLike) {
        try {
          const rollback = await LikeModel.toggleLike(content.type, content.id, currentUser.id, { notify: false });
          setLiked(false);
          if (typeof rollback.newCount === 'number') setLikeCount(rollback.newCount);
          invalidateEPCache(currentUser.id);
          showEpError(error?.message || 'Like failed. Please try again.');
          return;
        } catch {
          setLiked(true);
          showEpError('The like was saved, but could not be rolled back. Refresh to sync.');
          return;
        }
      }
      setLiked(false);
      setLikeCount(c => Math.max(0, c - 1));
      showEpError(error?.message || 'Like failed. Please try again.');
      invalidateEPCache(currentUser.id);
    } finally {
      setIsLiking(false);
    }
  }, [currentUser?.id, liked, isLiking, content, showEpError, burstLike]);

  // ══════════════════════════════════════════════════════════════════════════
  // COMMENT
  // CommentModal is responsible for calling processEngagement on submit:
  //   top-level comment → contentType = content.type, type = 'comment'
  //   reply             → contentType = 'comment',    type = 'reply', contentId = parentCommentId
  // It calls back via onCommentPosted(delta, meta) when done.
  // ══════════════════════════════════════════════════════════════════════════
  const handleComment = useCallback((e) => {
    e.stopPropagation();
    if (onComment) {
      onComment(content);
    } else {
      setShowComments(true);
    }
  }, [onComment, content]);

  /**
   * Called by CommentModal:
   *   delta = +1 on successful post, -1 on rollback
   *   meta  = { isReply: boolean, parentCommentId?: string }
   *
   * EP is processed here (not inside the modal) so this component stays in
   * control of all EP side-effects and rollback logic.
   */
  const handleCommentPosted = useCallback(async (delta, meta = {}) => {
    // Update local count and bubble to parent
    setCommentCount(c => {
      const next    = Math.max(0, c + delta);
      const updated = { ...content, comments_count: next };
      if (onCommented)     onCommented(updated);
      if (onContentUpdate) onContentUpdate(updated);
      return next;
    });

    // Top-level comments increment the counter; replies still settle as
    // economic events even though they do not change that counter.
    if ((delta !== 1 && !meta.isReply) || !currentUser?.id) return;

    const { isReply, parentCommentId, commentId } = meta;

    const epResult = await processEngagement({
      actorId:        currentUser.id,
      contentType:    isReply ? 'comment'      : content.type,
      contentId:      isReply ? parentCommentId : content.id,
      engagementType: isReply ? 'reply'         : 'comment',
      idempotencyKey: commentId ? `comment:${commentId}` : null,
    });

    if (!epResult.success && !epResult.selfEngagement) {
      // EP failed after comment was recorded — show info toast (don't undo comment)
      showEpError(epResult.error ?? `Need ${EP_COSTS.comment} EP to comment.`);
    }
  }, [content, currentUser?.id, onCommented, onContentUpdate, showEpError]);

  // ══════════════════════════════════════════════════════════════════════════
  // SHARE
  // ══════════════════════════════════════════════════════════════════════════
  const handleShare = useCallback(async (e) => {
    e.stopPropagation();
    if (!currentUser?.id || isSharing) return;
    setIsSharing(true);
    try {
      if (shareAttempt.current?.contentId !== content.id) {
        shareAttempt.current = {
          contentId: content.id,
          idempotencyKey: typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `${currentUser.id}:${content.id}:share:${Date.now()}`,
        };
      }
      const result = await processEngagement({
        actorId: currentUser.id,
        contentType: content.type,
        contentId: content.id,
        engagementType: 'share',
        idempotencyKey: shareAttempt.current.idempotencyKey,
      });
      if (!result.success && !result.selfEngagement) {
        showEpError(result.error ?? `Need ${EP_COSTS.share} EP to share.`);
        return;
      }

      shareAttempt.current = null;
      setShareCount(c => c + 1);
      if (onShare) onShare(content);
      else setShowShareModal(true);
    } catch (error) {
      showEpError(error?.message ?? 'Could not settle the share. Please try again.');
    } finally {
      setIsSharing(false);
    }
  }, [currentUser?.id, content, isSharing, onShare, showEpError]);

  // ══════════════════════════════════════════════════════════════════════════
  // SAVE (new saves are charged atomically by the saved_content trigger)
  // ══════════════════════════════════════════════════════════════════════════
  const handleSave = useCallback(async (e) => {
    e.stopPropagation();
    if (!currentUser?.id || isSaving) return;

    if (saved) {
      setIsSaving(true);
      setSaved(false);
      removeSaved(content.type, content.id, currentUser.id)
        .catch(() => setSaved(true))
        .finally(() => setIsSaving(false));
    } else {
      setShowSaveModal(true);
    }
  }, [currentUser?.id, saved, isSaving, content]);

  // ── Build like tooltip from distribution breakdown ────────────────────────
  const likeBreakdown = getDistributionBreakdown(content.type, 'like');
  const likeTooltip   = likeBreakdown.lines.join(' · ');

  // ══════════════════════════════════════════════════════════════════════════
  // RENDER
  // ══════════════════════════════════════════════════════════════════════════
  return (
    <>
      {/* EP error toast */}
      {epError && (
        <div className="rp-ep-toast" role="alert">
          <span style={{ color: '#f87171', marginRight: 6 }}>⚡</span>
          {epError}
        </div>
      )}
      {likeBurst && <LikeBurst key={likeBurst.id} x={likeBurst.x} y={likeBurst.y} onDone={() => setLikeBurst(null)} />}

      <div
        className={[
          'rp-panel',
          `rp-panel--${layout}`,
          compact   ? 'rp-panel--compact' : '',
          className,
        ].filter(Boolean).join(' ')}
      >
        {/* ── LIKE ── */}
        <button
          ref={likeRef}
          className={`rp-btn${liked ? ' rp-btn--liked' : ''}`}
          onClick={e => { ripple(likeRef); handleLike(e); }}
          disabled={isLiking}
          aria-label={liked ? 'Unlike' : `Like · costs ${EP_COSTS.like} EP`}
          title={likeTooltip}
        >
          <Heart
            size={compact ? 16 : 18}
            fill={liked ? '#ef4444' : 'none'}
            color={liked ? '#ef4444' : '#a3a3a3'}
            className={liked ? 'rp-heart-beat' : ''}
          />
          <span className="rp-count">{fmt(likeCount)}</span>
          {!compact && <span className="rp-ep-label">·{EP_COSTS.like}EP</span>}
        </button>

        {/* ── COMMENT ── */}
        <button
          className="rp-btn"
          onClick={handleComment}
          aria-label={`Comment · costs ${EP_COSTS.comment} EP`}
          title={`Commenting costs ${EP_COSTS.comment} EP`}
        >
          <MessageCircle size={compact ? 16 : 18} color="#a3a3a3" />
          <span className="rp-count">{fmt(commentCount)}</span>
          {!compact && <span className="rp-ep-label">·{EP_COSTS.comment}EP</span>}
        </button>

        {/* ── SHARE ── */}
        <button
          className="rp-btn"
          onClick={handleShare}
          disabled={isSharing}
          aria-label={`Share · costs ${EP_COSTS.share} EP`}
          title={`Sharing costs ${EP_COSTS.share} EP`}
        >
          <Share2 size={compact ? 16 : 18} color="#a3a3a3" />
          <span className="rp-count">{fmt(shareCount)}</span>
          {!compact && <span className="rp-ep-label">·{EP_COSTS.share}EP</span>}
        </button>

        {/* ── SAVE ── */}
        {showSave && (
          <button
            ref={saveRef}
            className={`rp-btn${saved ? ' rp-btn--saved' : ''}`}
            onClick={e => { ripple(saveRef); handleSave(e); }}
            disabled={isSaving}
            aria-label={saved ? 'Unsave (free)' : `Save · costs ${EP_COSTS.save} EP`}
            title={saved ? 'Removing a save is free' : `Saving costs ${EP_COSTS.save} EP`}
          >
            <Bookmark
              size={compact ? 16 : 18}
              fill={saved  ? '#fbbf24' : 'none'}
              color={saved ? '#fbbf24' : '#a3a3a3'}
            />
            {!compact && <span className="rp-ep-label">·{EP_COSTS.save}EP</span>}
          </button>
        )}

        {/* ── VIEWS (display only) ── */}
        {showViews && (
          <span className="rp-stat" aria-label={`${viewCount} views`}>
            <Eye size={compact ? 14 : 16} color="#525252" />
            <span>{fmt(viewCount)}</span>
          </span>
        )}
      </div>

      {/* ── Portalled modals ── */}
      {showComments && ReactDOM.createPortal(
        <CommentModal
          content={content}
          currentUser={currentUser}
          onProfileClick={onProfileClick}
          onClose={() => setShowComments(false)}
          isMobile={typeof window !== 'undefined' && window.innerWidth <= 768}
          onCommentPosted={handleCommentPosted}
        />,
        document.body,
      )}

      {showShareModal && ReactDOM.createPortal(
        <ShareModal
          content={content}
          currentUser={currentUser}
          onClose={() => setShowShareModal(false)}
          onShared={() => { /* count already bumped optimistically */ }}
        />,
        document.body,
      )}

      {showSaveModal && ReactDOM.createPortal(
        <SaveFolderModal
          content={content}
          currentUser={currentUser}
          onClose={() => setShowSaveModal(false)}
          onSaved={() => { setSaved(true); setShowSaveModal(false); }}
        />,
        document.body,
      )}

      <style>{`
        .rp-panel {
          width: 100%;
          max-width: 100%;
          min-width: 0;
          box-sizing: border-box;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 6px 10px;
          margin-top: 4px;
          gap: 2px;
        }
        .rp-panel--horizontal { flex-direction: row; }
        .rp-panel--vertical   { flex-direction: column; gap: 8px; }
        .rp-panel--compact    { padding: 4px 8px; }

        .rp-btn {
          position: relative;
          box-sizing: border-box;
          display: flex;
          align-items: center;
          gap: 5px;
          padding: 7px 10px;
          border-radius: 12px;
          background: transparent;
          border: none;
          color: var(--text-secondary);
          font-size: calc((13px) + 1px);
          font-weight: 600;
          cursor: pointer;
          transition: color 0.15s, background 0.15s, transform 0.1s;
          -webkit-tap-highlight-color: transparent;
          touch-action: manipulation;
          outline: none;
          flex: 1 1 0;
          min-width: 0;
          justify-content: center;
        }
        .rp-panel--compact .rp-btn { padding: 5px 8px; font-size: calc((12px) + 1px); border-radius: 10px; }
        .rp-btn:hover:not(:disabled)  { background: var(--surface-highlight); color: var(--text); }
        .rp-btn:active:not(:disabled) { transform: scale(0.93); }
        .rp-btn:disabled { opacity: 0.6; cursor: default; }

        .rp-btn--liked { color: var(--danger) !important; }
        .rp-btn--liked:hover { background: var(--danger-bg) !important; }
        .rp-btn--saved { color: var(--brand-warning) !important; }
        .rp-btn--saved:hover { background: var(--brand-warning-bg) !important; }

        .rp-pop svg {
          animation: rpBtnPop 0.35s cubic-bezier(0.34,1.56,0.64,1) forwards;
        }
        @keyframes rpBtnPop {
          0%   { transform: scale(1); }
          40%  { transform: scale(1.35); }
          70%  { transform: scale(0.9); }
          100% { transform: scale(1.1); }
        }

        .rp-heart-beat {
          animation: rpHeartBeat 0.4s cubic-bezier(0.34,1.56,0.64,1) forwards;
        }
        @keyframes rpHeartBeat {
          0%   { transform: scale(1); }
          30%  { transform: scale(1.4); }
          60%  { transform: scale(0.95); }
          100% { transform: scale(1.1); }
        }

        .rp-count {
          font-variant-numeric: tabular-nums;
          min-width: 18px;
          text-align: left;
          transition: all 0.15s;
        }
        .rp-ep-label {
          font-size: calc((10px) + 1px);
          opacity: 0.42;
          margin-left: 1px;
          font-weight: 500;
        }

        .rp-stat {
          display: flex;
          align-items: center;
          gap: 4px;
          padding: 6px 8px;
          border-radius: 10px;
          color: var(--text-muted);
          font-size: calc((12px) + 1px);
          font-weight: 600;
          flex: 0 1 auto;
          min-width: 0;
        }

        .rp-ep-toast {
          position: fixed;
          bottom: 80px;
          left: 50%;
          transform: translateX(-50%);
          background: var(--surface-elevated);
          border: 1px solid var(--danger-border);
          color: var(--text);
          padding: 8px 18px;
          border-radius: 10px;
          font-size: calc((13px) + 1px);
          font-weight: 600;
          z-index: 99999;
          white-space: nowrap;
          pointer-events: none;
          animation: rpToastIn 0.2s cubic-bezier(0.34,1.56,0.64,1);
        }
        @keyframes rpToastIn {
          from { opacity: 0; transform: translateX(-50%) translateY(8px) scale(0.95); }
          to   { opacity: 1; transform: translateX(-50%) translateY(0)   scale(1); }
        }

        .rp-panel--horizontal > .rp-btn:nth-child(1),
        .rp-panel--horizontal > .rp-btn:nth-child(2),
        .rp-panel--horizontal > .rp-btn:nth-child(3) { flex: 1; }
        .rp-panel--horizontal > .rp-btn--saved,
        .rp-panel--horizontal > .rp-stat { flex: 0 1 auto; }

        @media (max-width: 768px) {
          .rp-panel { padding: 5px 6px; }
          .rp-btn   { padding: 7px 6px; font-size: calc((12px) + 1px); }
        }

        @media (max-width: 420px) {
          .rp-panel--horizontal .rp-btn {
            gap: 3px;
            padding-left: 4px;
            padding-right: 4px;
          }
          .rp-panel--horizontal .rp-ep-label { display: none; }
          .rp-panel--horizontal .rp-stat { padding-left: 4px; padding-right: 4px; }
        }
      `}</style>
    </>
  );
};

export default ReactionPanel;