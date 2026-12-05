// src/components/Home/StoryTab.jsx
// Per-tab new-story banner — portal, strictly gated by isActive prop.
// Mirrors the exact same pattern used in PostTab, ReelsTab, and NewsTab.

import React, { useState, useEffect, useRef, useCallback, useImperativeHandle } from "react";
import ReactDOM from "react-dom";
import { ArrowUp, BookOpen, Radio, Sparkles } from "lucide-react";
import StoryCard from "../Shared/StoryCard";
import JourneyStoryCard from "../Shared/JourneyStoryCard";
import mediaUrlService from "../../services/shared/mediaUrlService";
import FeedSeenObserver from "../Shared/FeedSeenObserver";
import { getFeedItemKey } from "../../services/home/feedUnreadService";

// ── Shared helper: measure the tallest fixed/sticky element ──────────────────
function getMeasuredSafeTop() {
  let max = 0;
  try {
    for (const el of document.querySelectorAll("*")) {
      const s = window.getComputedStyle(el), p = s.position;
      if (p !== "fixed" && p !== "sticky") continue;
      const r = el.getBoundingClientRect();
      if (r.top < 10 && r.bottom > max && r.width > 60) max = r.bottom;
    }
  } catch {}
  return Math.max(max, 56) + 10;
}

// ── NewStoryBanner — portal, rendered only when isActive===true ───────────────
const NewStoryBanner = ({ count, onShow, isActive }) => {
  const [topPx, setTopPx] = useState(() => getMeasuredSafeTop());

  useEffect(() => {
    const id = requestAnimationFrame(() => setTopPx(getMeasuredSafeTop()));
    const onR = () => setTopPx(getMeasuredSafeTop());
    window.addEventListener("resize", onR, { passive: true });
    return () => { cancelAnimationFrame(id); window.removeEventListener("resize", onR); };
  }, []);

  if (!isActive || !count) return null;

  return ReactDOM.createPortal(
    <>
      <button className="stb-pill" style={{ top: topPx }} onClick={onShow}>
        <ArrowUp size={13} />
        {count} new {count !== 1 ? "stories" : "story"}
      </button>
      <style>{`
        .stb-pill{
          position:fixed;left:50%;transform:translateX(-50%);z-index:9999;
          display:inline-flex;align-items:center;gap:7px;
          padding:9px 22px;border-radius:999px;
          background:rgba(236,72,153,0.97);
          border:1px solid rgba(255,255,255,0.22);
          color:#fff;font-size:calc((13px) + 1px);font-weight:700;cursor:pointer;
          white-space:nowrap;font-family:inherit;
          box-shadow:0 6px 30px rgba(236,72,153,0.5);
          backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);
          animation:stbIn .35s cubic-bezier(0.34,1.2,0.64,1) both;
        }
        .stb-pill:hover{background:rgba(219,39,119,1);transform:translateX(-50%) scale(1.04);}
        .stb-pill:active{transform:translateX(-50%) scale(0.97);}
        @keyframes stbIn{
          from{opacity:0;transform:translateX(-50%) translateY(-20px) scale(0.88);}
          to{opacity:1;transform:translateX(-50%) translateY(0) scale(1);}
        }
      `}</style>
    </>,
    document.body,
  );
};

// ── StoryTab ─────────────────────────────────────────────────────────────────
// Props that were present in the original call-sites are preserved.
// `isActive` is the new addition — pass true when the stories tab is selected.
const StoryTab = React.forwardRef(function StoryTab(
  {
    stories: initialStories = [],
    currentUser,
    onAuthorClick,
    onActionMenu,
    onUnlock,
    onOpenFull,
    isActive = false,       // <-- gating prop
    onItemsChange,
    onItemSeen,
    // Forward any additional props from the original implementation
    ...rest
  },
  ref,
) {
  const [localStories,  setLocalStories]  = useState(initialStories);
  const [pendingCount,  setPendingCount]  = useState(0);
  const [storyModel, setStoryModel] = useState("all");
  const pendingRef = useRef([]);

  // Keep in sync with parent
  useEffect(() => { setLocalStories(initialStories); }, [initialStories]);

  useEffect(() => {
    onItemsChange?.(
      [...pendingRef.current, ...localStories].map((story) => ({ ...story, type: "story" })),
    );
  }, [localStories, pendingCount, onItemsChange]);

  useEffect(() => {
    if (!localStories?.length) return;
    localStories.slice(0, 12).forEach((story) => {
      if (story.cover_image_id) {
        const url = mediaUrlService.getStoryImageUrl(story.cover_image_id, 800);
        if (url) mediaUrlService.preloadMediaUrl(url, { type: "image", priority: "high" });
      }
      const avatarId = story.profiles?.avatar_id;
      if (avatarId) {
        const avatarUrl = mediaUrlService.getAvatarUrl(avatarId, 128);
        if (avatarUrl) mediaUrlService.preloadMediaUrl(avatarUrl, { type: "image", priority: "low" });
      }
    });
  }, [localStories]);

  useImperativeHandle(ref, () => ({
    // Called by HomeView / realtime handlers
    prependStory: (story) => {
      if (isActive) {
        setLocalStories(prev =>
          prev.some(s => s.id === story.id) ? prev : [story, ...prev],
        );
      } else {
        if (!pendingRef.current.some(s => s.id === story.id)) {
          pendingRef.current = [story, ...pendingRef.current];
          setPendingCount(pendingRef.current.length);
        }
      }
    },
  }));

  // Also listen to the custom window event so HomeView doesn't need updating
  useEffect(() => {
    const handler = (e) => {
      const story = e.detail?.story;
      if (!story) return;
      if (isActive) {
        setLocalStories(prev =>
          prev.some(s => s.id === story.id) ? prev : [story, ...prev],
        );
      } else {
        if (!pendingRef.current.some(s => s.id === story.id)) {
          pendingRef.current = [story, ...pendingRef.current];
          setPendingCount(pendingRef.current.length);
        }
      }
    };
    window.addEventListener("grova:newStory", handler);
    return () => window.removeEventListener("grova:newStory", handler);
  }, [isActive]);

  const flushPending = useCallback(() => {
    if (!pendingRef.current.length) return;
    const toAdd = pendingRef.current;
    pendingRef.current = [];
    setPendingCount(0);
    setLocalStories(prev => {
      const ids = new Set(prev.map(s => s.id));
      return [...toAdd.filter(s => !ids.has(s.id)), ...prev];
    });
    const el = document.querySelector(".main-content-desktop, .main-content-mobile");
    if (el) el.scrollTo({ top: 0, behavior: "smooth" });
    else window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const visibleStories = [...localStories]
    .filter((story) => storyModel === "all" || (story.story_format || "article") === storyModel)
    .sort((a, b) => Number(b.story_format === "journey" && b.is_journey_live) - Number(a.story_format === "journey" && a.is_journey_live));

  return (
    <>
      {/* Banner — portal, only shown when stories tab is the active tab */}
      <NewStoryBanner count={pendingCount} onShow={flushPending} isActive={isActive} />

      {/* ── Your existing story-list rendering below ──
          Replace the block below with whatever StoryCard / StoryGrid
          implementation was in the original StoryTab body.
          All we are adding here is the banner wiring above.            */}
      {localStories.length === 0 ? (
        <div style={{
          display: "flex", flexDirection: "column", alignItems: "center",
          justifyContent: "center", padding: "80px 20px", textAlign: "center", gap: 16,
        }}>
          <div style={{ fontSize: 65, opacity: 0.3 }}>📖</div>
          <p style={{ color: "#a3a3a3", fontSize: 19, fontWeight: 600, margin: 0 }}>
            No stories yet
          </p>
          <span style={{ color: "#737373", fontSize: 15 }}>
            Be the first to share a story!
          </span>
        </div>
      ) : (
        <div className="story-tab-feed">
          <div className="story-model-switch" role="tablist" aria-label="Filter story formats">
            {[["all", "All stories"], ["article", "Standalone"], ["journey", "Journeys"]].map(([value, label]) => (
              <button key={value} role="tab" aria-selected={storyModel === value} className={storyModel === value ? "active" : ""} onClick={() => setStoryModel(value)}>
                {value === "journey" ? <Radio size={13} /> : value === "article" ? <BookOpen size={13} /> : <Sparkles size={13} />}
                {label}
              </button>
            ))}
          </div>
          {visibleStories.length ? visibleStories.map((story, index) => (
            <FeedSeenObserver
              key={story.id}
              itemKey={getFeedItemKey({ ...story, type: "story" })}
              viewerId={currentUser?.id}
              isActive={isActive}
              onSeen={onItemSeen}
            >
              {story.story_format === "journey" ? (
                <JourneyStoryCard
                  story={story}
                  currentUser={currentUser}
                  onAuthorClick={onAuthorClick}
                  onOpenFull={onOpenFull}
                  featured={index === 0}
                />
              ) : (
                <StoryCard
                  story={story}
                  currentUser={currentUser}
                  onAuthorClick={onAuthorClick}
                  onUnlock={onUnlock}
                  onOpenFull={onOpenFull}
                  onActionMenu={onActionMenu}
                  featured={index === 0}
                />
              )}
            </FeedSeenObserver>
          )) : <div className="story-model-empty">No {storyModel === "journey" ? "journeys" : "standalone stories"} yet. Try another view or share the first one.</div>}
        </div>
      )}
      <style>{`
        .story-model-switch{display:flex;gap:6px;overflow-x:auto;padding:0 0 10px;scrollbar-width:none}
        .story-model-switch button{display:inline-flex;align-items:center;justify-content:center;gap:6px;flex:none;min-height:28px;padding:4px 10px;border:1px solid #2a2e29;border-radius:999px;background:#070907;color:#939b91;font-size:11px;font-weight:700;white-space:nowrap}
        .story-model-switch button.active{border-color:rgba(185,245,79,.45);background:rgba(185,245,79,.09);color:#d8f6af}
        .story-model-empty{padding:42px 18px;border:1px dashed #30362e;border-radius:18px;color:#8f988c;text-align:center;font-size:13px}
      `}</style>
    </>
  );
});

export default StoryTab;