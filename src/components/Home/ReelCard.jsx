// ============================================================================
// src/components/Home/ReelCard.jsx  — FULL REDESIGN
// Supa-smart, production-grade reel card for PC + Mobile
// ============================================================================

import React, { useState, useRef, useEffect } from "react";
import ReactDOM from "react-dom";
import {
  MoreVertical,
  VolumeX,
  Volume2,
  Play,
  Pause,
  UserPlus,
  UserCheck,
  Maximize2,
} from "lucide-react";
import ReelProfilePreview from "../Shared/ReelProfilePreview";
import ReactionPanel from "../Shared/ReactionPanel";
import CommentModal from "../Modals/CommentModal";
import ShareModal from "../Modals/ShareModal";
import ActionMenu from "../Shared/ActionMenu";
import ParsedText from "../Shared/ParsedText";
import mediaUrlService from "../../services/shared/mediaUrlService";
import followService from "../../services/social/followService";
import useReelSoundtrack from "../../hooks/useReelSoundtrack";
import GlobalVideoState from "../../services/video/GlobalVideoState";

// ── Relative timestamp ────────────────────────────────────────────────────────
const relTime = (dateStr) => {
  if (!dateStr) return "";
  const diff = Date.now() - new Date(dateStr).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d`;
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
};
function safeVideoUrl(id) {
  if (typeof id === "string" && /^https?:\/\//i.test(id.trim())) return id.trim();
  try {
    const publicId = String(id || "").trim().replace(/\.(mp4|webm|mov|m4v)$/i, "");
    const raw = mediaUrlService.getVideoUrl(publicId, { quality: "auto", format: "mp4" });
    if (!raw) return null;
    const qIdx = raw.indexOf("?");
    const base = qIdx >= 0 ? raw.slice(0, qIdx) : raw;
    const query = qIdx >= 0 ? raw.slice(qIdx) : "";
    return base.replace(/\.mp4$/i, "") + ".mp4" + query;
  } catch {
    return null;
  }
}
// ── Category colors map ───────────────────────────────────────────────────────
const CATEGORY_COLORS = {
  entertainment: {
    bg: "rgba(132,204,22,0.12)",
    border: "rgba(132,204,22,0.3)",
    dot: "#84cc16",
    text: "#a3e635",
  },
  music: {
    bg: "rgba(168,85,247,0.12)",
    border: "rgba(168,85,247,0.3)",
    dot: "#a855f7",
    text: "#c084fc",
  },
  sports: {
    bg: "rgba(249,115,22,0.12)",
    border: "rgba(249,115,22,0.3)",
    dot: "#f97316",
    text: "#fb923c",
  },
  gaming: {
    bg: "rgba(59,130,246,0.12)",
    border: "rgba(59,130,246,0.3)",
    dot: "#3b82f6",
    text: "#60a5fa",
  },
  news: {
    bg: "rgba(236,72,153,0.12)",
    border: "rgba(236,72,153,0.3)",
    dot: "#ec4899",
    text: "#f472b6",
  },
  comedy: {
    bg: "rgba(234,179,8,0.12)",
    border: "rgba(234,179,8,0.3)",
    dot: "#eab308",
    text: "#fbbf24",
  },
  education: {
    bg: "rgba(20,184,166,0.12)",
    border: "rgba(20,184,166,0.3)",
    dot: "#14b8a6",
    text: "#2dd4bf",
  },
  default: {
    bg: "rgba(132,204,22,0.12)",
    border: "rgba(132,204,22,0.3)",
    dot: "#84cc16",
    text: "#a3e635",
  },
};
const getCategoryStyle = (cat) =>
  CATEGORY_COLORS[(cat || "").toLowerCase()] || CATEGORY_COLORS.default;

// ── Main Component ────────────────────────────────────────────────────────────
const ReelCard = ({
  reel,
  onProfileClick,
  onAuthorClick,
  onMusicClick,
  currentUser,
  onOpenFullScreen,
  onHashtagClick,
  onMentionClick,
  onReelDelete,
  onReelUpdate,
  index,
}) => {
  const [muted, setMuted] = useState(GlobalVideoState.getGlobalMuteState());
  const [playing, setPlaying] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedProgress, setBufferedProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showActionMenu, setShowActionMenu] = useState(false);
  const [actionMenuPos, setActionMenuPos] = useState({ x: 0, y: 0 });
  const [videoAspectRatio, setVideoAspectRatio] = useState(9 / 16);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [showFollowAnim, setShowFollowAnim] = useState(false);
  const [fullscreenActive, setFullscreenActive] = useState(false);

  const videoRef = useRef(null);
  const playbackId = `reel:${reel.id}`;
  const soundtrackError = useReelSoundtrack(videoRef, reel.video_metadata?.soundtrack, muted);
  const controlsTimeoutRef = useRef(null);
  const videoRetryRef = useRef({ attempts: 0, timer: null });
  const containerRef = useRef(null);
  const progressBarRef = useRef(null);
  const observerRef = useRef(null);
  const isTouching = useRef(false);

  useEffect(() => {
    const handleFullscreenOpened = () => {
      setFullscreenActive(true);
      GlobalVideoState.setFullscreenOpen(true);
      if (videoRef.current) videoRef.current.pause();
      setPlaying(false);
    };
    const handleFullscreenClosed = () => {
      setFullscreenActive(false);
      GlobalVideoState.setFullscreenOpen(false);
      if (isVisible && GlobalVideoState.globalPlayState && videoRef.current) {
        videoRef.current.play().catch(() => {});
        setPlaying(true);
      }
    };
    window.addEventListener("fullscreen-opened", handleFullscreenOpened);
    window.addEventListener("fullscreen-closed", handleFullscreenClosed);
    return () => {
      window.removeEventListener("fullscreen-opened", handleFullscreenOpened);
      window.removeEventListener("fullscreen-closed", handleFullscreenClosed);
    };
  }, [isVisible]);

  const isOwnReel =
    reel.user_id === currentUser?.id || reel.user_id === currentUser?.uid;

  const profile = {
    userId: reel.user_id,
    author: reel.profiles?.full_name || reel.author || "Unknown",
    username: reel.profiles?.username || reel.username || "unknown",
    avatar_id: reel.profiles?.avatar_id,
    avatar: null,
    verified: reel.profiles?.verified || reel.verified || false,
    createdAt: reel.created_at,
  };

  const reelWithType = { ...reel, type: "reel" };
  const videoUrl = reel.video_id ? safeVideoUrl(reel.video_id) : null;
  const thumbnailUrl = reel.thumbnail_id
    ? mediaUrlService.getVideoThumbnail(reel.thumbnail_id, {
        width: 640,
        height: 1138,
      })
    : null;
  const captionNeedsExpansion = reel.caption && reel.caption.length > 60;
  const catStyle = getCategoryStyle(reel.category);

  // Follow status
  useEffect(() => {
    if (!currentUser?.id || isOwnReel) {
      setIsFollowing(false);
      return undefined;
    }
    if (!isVisible) return undefined;
    let active = true;
    let changedAfterCheck = false;
    const handleFollowsChanged = (event) => {
      const detail = event.detail || {};
      if (String(detail.followerId) !== String(currentUser.id)
        || String(detail.followingId) !== String(reel.user_id)) return;
      changedAfterCheck = true;
      setIsFollowing(Boolean(detail.following));
    };
    window.addEventListener("xeevia:follows-changed", handleFollowsChanged);
    followService.isFollowing(currentUser.id, reel.user_id)
      .then((status) => {
        if (active && !changedAfterCheck) setIsFollowing(status);
      })
      .catch(() => {});
    return () => {
      active = false;
      window.removeEventListener("xeevia:follows-changed", handleFollowsChanged);
    };
  }, [reel.user_id, currentUser?.id, isOwnReel, isVisible]);

  const handleFollowToggle = async (e) => {
    e.stopPropagation();
    if (!currentUser?.id) return;
    const next = !isFollowing;
    setIsFollowing(next);
    if (next) {
      setShowFollowAnim(true);
      setTimeout(() => setShowFollowAnim(false), 800);
    }
    try {
      const result = next
        ? await followService.followUser(currentUser.id, reel.user_id)
        : await followService.unfollowUser(currentUser.id, reel.user_id);
      if (result?.success === false) setIsFollowing(!next);
    } catch {
      setIsFollowing(!next);
    }
  };

  // Global video state subscription
  useEffect(() => {
    const unsub = GlobalVideoState.subscribe(() => {
      setMuted(GlobalVideoState.globalMuteState);
      if (videoRef.current) {
        const shouldPlay = isVisible
          && GlobalVideoState.globalPlayState
          && GlobalVideoState.activeVideoId === playbackId
          && !fullscreenActive
          && !GlobalVideoState.fullscreenOpen;
        if (shouldPlay && !playing) {
          videoRef.current.play().catch(() => {});
          setPlaying(true);
        } else if (!shouldPlay && playing) {
          videoRef.current.pause();
          setPlaying(false);
        }
      }
    });
    return unsub;
  }, [isVisible, playing, fullscreenActive, playbackId]);

  useEffect(() => {
    if (!videoRef.current) return undefined;
    return GlobalVideoState.register(playbackId, videoRef.current);
  }, [playbackId]);

  // Intersection observer
  useEffect(() => {
    if (!containerRef.current) return;
    observerRef.current = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const visible =
            entry.isIntersecting && entry.intersectionRatio >= 0.75;
          setIsVisible(visible);
          if (visible && !fullscreenActive && !GlobalVideoState.fullscreenOpen) {
            GlobalVideoState.setCurrentlyVisibleVideo(playbackId);
            if (
              GlobalVideoState.globalPlayState &&
              GlobalVideoState.activeVideoId === playbackId &&
              videoRef.current &&
              !playing
            ) {
              videoRef.current.play().catch(() => {});
              setPlaying(true);
            }
          } else if (!visible && GlobalVideoState.currentlyVisibleVideo === playbackId) {
            GlobalVideoState.clearCurrentlyVisibleVideo(playbackId);
          }

          if (videoRef.current && playing && (!visible || fullscreenActive || GlobalVideoState.fullscreenOpen)) {
            videoRef.current.pause();
            setPlaying(false);
          }
        });
      },
      { threshold: [0, 0.25, 0.5, 0.75, 1], rootMargin: "-10% 0px -10% 0px" },
    );
    observerRef.current.observe(containerRef.current);
    return () => {
      if (observerRef.current) observerRef.current.disconnect();
    };
  }, [reel.id, playing, fullscreenActive, playbackId]);

  const resetControlsTimer = () => {
    setShowControls(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    controlsTimeoutRef.current = setTimeout(() => {
      if (!isTouching.current) setShowControls(false);
    }, 3000);
  };

  const togglePlay = (e) => {
    e.stopPropagation();
    if (!videoRef.current) return;
    const next = !playing;
    if (next) {
      GlobalVideoState.claimPlayback(playbackId);
      videoRef.current.play().catch((error) => {
        setPlaying(false);
        if (error?.name !== "NotAllowedError") {
          console.warn("[ReelCard] Playback could not start:", error?.message);
        }
      });
      setPlaying(true);
      resetControlsTimer();
    } else {
      GlobalVideoState.setGlobalPlayState(false);
      videoRef.current.pause();
      setPlaying(false);
      setShowControls(true);
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    }
  };

  const handleVideoClick = (e) => {
    if (
      e.target.closest("button") ||
      e.target.closest(".xv-reel-bottom-bar") ||
      e.target.closest(".xv-progress-wrap") ||
      e.target.closest(".xv-caption-section")
    )
      return;
    if (onOpenFullScreen) {
      if (videoRef.current && playing) {
        videoRef.current.pause();
        setPlaying(false);
      }
      onOpenFullScreen(reel);
    }
  };

  const handleTouchStart = (e) => {
    if (e.target.closest(".xv-caption-section") || e.target.closest("button"))
      return;
    isTouching.current = true;
    resetControlsTimer();
  };
  const handleTouchEnd = () => {
    isTouching.current = false;
  };
  const handleMouseEnter = () => {
    setIsHovered(true);
    resetControlsTimer();
  };
  const handleMouseMove = () => resetControlsTimer();
  const handleMouseLeave = () => {
    setIsHovered(false);
    isTouching.current = false;
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    setShowControls(false);
  };
  const handleMuteToggle = (e) => {
    e.stopPropagation();
    const next = !muted;
    setMuted(next);
    GlobalVideoState.setGlobalMuteState(next);
  };

  const handleActionMenuBtn = (e) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    setActionMenuPos({ x: rect.right, y: rect.bottom });
    setShowActionMenu(true);
  };

  const handleDelete = async (reelId) => {
    try {
      const { default: reelService } =
        await import("../../services/home/reelService");
      if (reelService?.deleteReel) await reelService.deleteReel(reelId);
      if (onReelDelete) onReelDelete(reelId);
    } catch (err) {
      throw err;
    }
  };

  const handleProgressBarClick = (e) => {
    e.stopPropagation();
    if (!videoRef.current || !progressBarRef.current) return;
    const rect = progressBarRef.current.getBoundingClientRect();
    videoRef.current.currentTime =
      ((e.clientX - rect.left) / rect.width) * duration;
    setCurrentTime(videoRef.current.currentTime);
  };
  const handleProgressBarDrag = (e) => {
    e.stopPropagation();
    if (!isDragging || !videoRef.current || !progressBarRef.current) return;
    const rect = progressBarRef.current.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    videoRef.current.currentTime = pct * duration;
    setCurrentTime(videoRef.current.currentTime);
  };
  const handleProgressBarMouseDown = (e) => {
    e.stopPropagation();
    setIsDragging(true);
    handleProgressBarClick(e);
  };
  const handleTimeUpdate = () => {
    if (videoRef.current && !isDragging)
      setCurrentTime(videoRef.current.currentTime);
  };
  const handleLoadedMetadata = () => {
    if (videoRef.current) {
      setDuration(videoRef.current.duration);
      setIsLoading(false);
      setVideoError(false);
      const { videoWidth: w, videoHeight: h } = videoRef.current;
      if (w && h) setVideoAspectRatio(w / h);
    }
  };

  useEffect(() => {
    clearTimeout(videoRetryRef.current.timer);
    videoRetryRef.current = { attempts: 0, timer: null };
    setPlaying(false);
    setVideoError(false);
    setIsLoading(true);
    setCurrentTime(0);
    setDuration(0);
    setBufferedProgress(0);
    if (videoRef.current) {
      videoRef.current.muted = muted;
      videoRef.current.currentTime = 0;
    }
    return () => clearTimeout(videoRetryRef.current.timer);
  }, [reel.video_id, muted]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = muted;
    }
  }, [muted]);
  const handleProgress = () => {
    if (videoRef.current?.buffered.length > 0) {
      const end = videoRef.current.buffered.end(
        videoRef.current.buffered.length - 1,
      );
      if (videoRef.current.duration > 0)
        setBufferedProgress((end / videoRef.current.duration) * 100);
    }
  };
  const formatTime = (s) => {
    if (!s || isNaN(s)) return "0:00";
    return `${Math.floor(s / 60)}:${Math.floor(s % 60)
      .toString()
      .padStart(2, "0")}`;
  };

  useEffect(() => {
    if (videoRef.current)
      videoRef.current.muted = GlobalVideoState.getGlobalMuteState();
  }, []);

  useEffect(() => {
    const onMouseMove = (e) => {
      if (isDragging) handleProgressBarDrag(e);
    };
    const onMouseUp = () => {
      if (isDragging) setIsDragging(false);
    };
    if (isDragging) {
      document.addEventListener("mousemove", onMouseMove);
      document.addEventListener("mouseup", onMouseUp);
    }
    return () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    };
  }, [isDragging]);

  const playedPct = duration > 0 ? (currentTime / duration) * 100 : 0;
  const getVideoFit = () => (videoAspectRatio > 9 / 16 ? "cover" : "contain");

  return (
    <>
      <div className={`xv-reel-card${isHovered ? " hovered" : ""}`}>
        {/* ── VIDEO CONTAINER ─────────────────────────── */}
        <div
          ref={containerRef}
          className="xv-reel-video-wrap"
          style={{ aspectRatio: videoAspectRatio }}
          onClick={handleVideoClick}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onMouseEnter={handleMouseEnter}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
        >
          {videoUrl && !videoError ? (
            <>
              <video
                ref={videoRef}
                className="xv-reel-video"
                src={videoUrl}
                poster={isVisible ? thumbnailUrl : undefined}
                loop
                playsInline
                muted={muted}
                preload={isVisible ? "auto" : "none"}
                style={{ objectFit: getVideoFit() }}
                onLoadStart={() => {
                  setIsLoading(true);
                  setVideoError(false);
                }}
                onCanPlay={() => {
                  setIsLoading(false);
                  setVideoError(false);
                  videoRetryRef.current.attempts = 0;
                  clearTimeout(videoRetryRef.current.timer);
                }}
                onLoadedMetadata={handleLoadedMetadata}
                onTimeUpdate={handleTimeUpdate}
                onProgress={handleProgress}
                onError={() => {
                  const errorCode = videoRef.current?.error?.code;
                  if (errorCode === 2 && videoRetryRef.current.attempts < 1) {
                    videoRetryRef.current.attempts += 1;
                    setIsLoading(true);
                    videoRetryRef.current.timer = setTimeout(() => videoRef.current?.load(), 900);
                    return;
                  }
                  setVideoError(true);
                  setIsLoading(false);
                }}
                onStalled={() => setIsLoading(true)}
                onWaiting={() => setIsLoading(true)}
                onEnded={() => setPlaying(false)}
                onPlay={() => GlobalVideoState.claimPlayback(playbackId)}
                onPause={() => {
                  if (GlobalVideoState.activeVideoId === playbackId) GlobalVideoState.setGlobalPlayState(false);
                }}
              />
              {soundtrackError && (
                <div role="status" style={{ position: "absolute", left: 12, right: 12, bottom: 58, padding: "7px 10px", borderRadius: 9, background: "rgba(0,0,0,.82)", color: "#f3c66d", fontSize: 12, textAlign: "center" }}>
                  {soundtrackError}
                </div>
              )}
              {isLoading && (
                <div className="xv-reel-loading">
                  <div className="xv-spinner" />
                </div>
              )}
            </>
          ) : (
            <div className="xv-reel-placeholder">
              {thumbnailUrl && videoError && (
                <img className="xv-reel-error-poster" src={thumbnailUrl} alt="" />
              )}
              <div className="xv-placeholder-letter">
                {profile.author?.charAt(0) || "R"}
              </div>
              {videoError && (
                <div className="xv-error-msg">Video unavailable</div>
              )}
            </div>
          )}

          {/* Cinematic gradient overlay */}
          <div className="xv-cinematic-overlay" />

          {/* Top controls */}
          <div className={`xv-top-controls${showControls ? " visible" : ""}`}>
            {!videoError && (
              <button
                className="xv-icon-btn"
                onClick={handleMuteToggle}
                aria-label="Toggle mute"
              >
                {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </button>
            )}
            {onOpenFullScreen && (
              <button
                className="xv-icon-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  if (videoRef.current && playing) {
                    videoRef.current.pause();
                    setPlaying(false);
                  }
                  onOpenFullScreen(reel);
                }}
                aria-label="Full screen"
              >
                <Maximize2 size={16} />
              </button>
            )}
          </div>

          {/* Centre play/pause */}
          {!videoError && (
            <div
              className={`xv-play-area${showControls ? " visible" : ""}`}
              onClick={togglePlay}
            >
              <div className="xv-play-ring">
                {playing ? <Pause size={26} /> : <Play size={26} />}
              </div>
            </div>
          )}

          {reel.category && (
            <div
              className="xv-category-pill"
              style={{
                background: catStyle.bg,
                borderColor: catStyle.border,
              }}
            >
              <span
                className="xv-category-dot"
                style={{ background: catStyle.dot }}
              />
              <span
                className="xv-category-label"
                style={{ color: catStyle.text }}
              >
                {reel.category.toUpperCase()}
              </span>
            </div>
          )}

          {/* Bottom bar inside video */}
          <div className="xv-reel-bottom-bar">
            {/* Progress */}
            <div
              className={`xv-progress-wrap${showControls ? " visible" : ""}`}
            >
              <div
                ref={progressBarRef}
                className="xv-progress-track"
                onClick={handleProgressBarClick}
                onMouseDown={handleProgressBarMouseDown}
              >
                <div
                  className="xv-progress-buffered"
                  style={{ width: `${bufferedProgress}%` }}
                />
                <div
                  className="xv-progress-played"
                  style={{ width: `${playedPct}%` }}
                >
                  <div className="xv-progress-thumb" />
                </div>
              </div>
              {!videoError && duration > 0 && (
                <span className="xv-time-badge">
                  {formatTime(currentTime)}
                  <span className="xv-time-sep">/</span>
                  {formatTime(duration)}
                </span>
              )}
            </div>

            {/* Profile row */}
            <div className="xv-bottom-row">
              <div className="xv-profile-area">
                <ReelProfilePreview
                  profile={profile}
                  music={reel.music}
                  onProfileClick={() => (onProfileClick || onAuthorClick)?.(profile)}
                  onMusicClick={onMusicClick}
                  size="medium"
                />
              </div>

              <div className="xv-bottom-actions">
                {reel.created_at && (
                  <span className="xv-timestamp">
                    {relTime(reel.created_at)}
                  </span>
                )}

                {!isOwnReel && currentUser?.id && (
                  <button
                    className={`xv-follow-btn${isFollowing ? " following" : ""}${showFollowAnim ? " pop" : ""}`}
                    onClick={handleFollowToggle}
                    aria-label={isFollowing ? "Unfollow" : "Follow"}
                  >
                    {isFollowing ? (
                      <>
                        <UserCheck size={12} />
                        <span>Following</span>
                      </>
                    ) : (
                      <>
                        <UserPlus size={12} />
                        <span>Follow</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  className="xv-icon-btn"
                  onClick={handleActionMenuBtn}
                  aria-label="Options"
                >
                  <MoreVertical size={16} />
                </button>
              </div>
            </div>
          </div>

          {/* Expanded caption overlay inside video */}
          {captionExpanded && reel.caption && (
            <div
              className="xv-caption-expanded-overlay"
              onClick={() => setCaptionExpanded(false)}
            >
              <div className="xv-caption-expanded-content">
                <ParsedText
                  text={reel.caption}
                  onHashtagClick={onHashtagClick}
                  onMentionClick={onMentionClick}
                />
              </div>
            </div>
          )}
        </div>

        {/* ── CAPTION BELOW VIDEO ─────────────────────── */}
        {reel.caption && (
          <div
            className={`xv-caption-section${captionNeedsExpansion ? " expandable" : ""}`}
            onClick={
              captionNeedsExpansion
                ? () => setCaptionExpanded(!captionExpanded)
                : undefined
            }
          >
            <p className="xv-caption-text">
              <ParsedText
                text={
                  captionExpanded ? reel.caption : reel.caption.substring(0, 60)
                }
                onHashtagClick={onHashtagClick}
                onMentionClick={onMentionClick}
              />
              {captionNeedsExpansion && !captionExpanded && (
                <span className="xv-caption-more"> ...more</span>
              )}
            </p>
          </div>
        )}

        {/* ── REACTIONS FOOTER ────────────────────────── */}
        <div className="xv-reel-footer">
          <ReactionPanel
            content={reelWithType}
            currentUser={currentUser}
            onComment={() => setShowComments(true)}
            onShare={() => setShowShare(true)}
            onProfileClick={onProfileClick}
            layout="horizontal"
            compact={true}
          />
        </div>

        {/* Hover shimmer accent */}
        <div className="xv-card-accent" />
      </div>

      {/* ── PORTALS ─────────────────────────────────────── */}
      {showActionMenu && (
        <ActionMenu
          position={actionMenuPos}
          isOwnPost={isOwnReel}
          content={reelWithType}
          contentType="reel"
          currentUser={currentUser}
          onClose={() => setShowActionMenu(false)}
          onEdit={() => setShowActionMenu(false)}
          onShare={() => {
            setShowActionMenu(false);
            setShowShare(true);
          }}
          onDelete={handleDelete}
          onSave={() => {}}
          onReport={() => {}}
        />
      )}

      {showComments &&
        ReactDOM.createPortal(
          <div style={{ position: "fixed", inset: 0, zIndex: 100002 }}>
            <CommentModal
              content={reelWithType}
              currentUser={currentUser}
              onProfileClick={onProfileClick}
              onClose={() => setShowComments(false)}
              isMobile={window.innerWidth <= 768}
            />
          </div>,
          document.body,
        )}

      {showShare &&
        ReactDOM.createPortal(
          <div style={{ position: "fixed", inset: 0, zIndex: 100002 }}>
            <ShareModal
              content={reelWithType}
              currentUser={currentUser}
              onClose={() => setShowShare(false)}
            />
          </div>,
          document.body,
        )}
    </>
  );
};

export default ReelCard;
