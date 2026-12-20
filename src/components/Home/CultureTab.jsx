import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { BadgeCheck, ChevronDown, ChevronUp, Compass, MapPin, Music2, Volume2, VolumeX } from "lucide-react";
import ProfilePreview from "../Shared/ProfilePreview";
import ReactionPanel from "../Shared/ReactionPanel";
import UnifiedLoader from "../Shared/UnifiedLoader";
import cultureService from "../../services/explore/cultureService";
import mediaUrlService from "../../services/shared/mediaUrlService";
import { CULTURE_AGRICULTURE_CATEGORIES } from "../../constants/agricultureCategories";
// src/components/Home/CultureTab.jsx — v1 AFRICA FIRST + WORLD CULTURE HUB
//
// ═══════════════════════════════════════════════════════════════════════════
// POWERFUL CULTURE DISCOVERY:
//
// [CULTURE-1]  Africa-first approach: categories prioritize African culture,
//              traditions, history, art, music, food, festivals, languages.
//
// [CULTURE-2]  World culture section: expands to global traditions after
//              African categories. Similar engagement-driven discovery.
//
// [CULTURE-3]  Beautiful category pills with emoji + name. Scroll arrows
//              on desktop for easy navigation.
//
// [CULTURE-4]  Each category shows infinite stream of posts/reels/stories
//              focused on that cultural theme.
//
// [CULTURE-5]  Trending section: most engaged culture content this week.
//              Shows cross-category trending topics.
// ═══════════════════════════════════════════════════════════════════════════

import FeedSeenObserver from "../Shared/FeedSeenObserver";
import { getFeedItemKey } from "../../services/home/feedUnreadService";

const CULTURE_CATEGORIES = [
  { id: "trending", emoji: "✦", name: "For you" },
  { id: "afro-music", emoji: "♫", name: "Afro music" },
  { id: "african-art", emoji: "✿", name: "African art" },
  { id: "west-africa", emoji: "◉", name: "West Africa" },
  { id: "east-africa", emoji: "◈", name: "East Africa" },
  { id: "south-africa", emoji: "◇", name: "South Africa" },
  { id: "north-africa", emoji: "☼", name: "North Africa" },
  { id: "african-food", emoji: "❋", name: "African food" },
  { id: "african-fashion", emoji: "✧", name: "African fashion" },
  { id: "african-festivals", emoji: "✺", name: "Festivals" },
  { id: "african-history", emoji: "⌘", name: "History" },
  { id: "african-languages", emoji: "Aa", name: "Languages" },
  { id: "african-spirituality", emoji: "☾", name: "Spirituality" },
  { id: "asian-culture", emoji: "⌂", name: "Asian culture" },
  { id: "european-culture", emoji: "⌖", name: "European culture" },
  { id: "americas-culture", emoji: "◎", name: "Americas" },
  { id: "middle-east", emoji: "☼", name: "Middle East" },
  { id: "indigenous", emoji: "❧", name: "Indigenous" },
  { id: "world-music", emoji: "♫", name: "World music" },
  { id: "global-food", emoji: "❋", name: "Global food" },
  ...CULTURE_AGRICULTURE_CATEGORIES,
];

const resolveItemType = (item) => item.type || (
  item.video_id ? "reel" : item.full_content ? "story" : "post"
);

function CultureClip({ item, currentUser, active, isMobile, onAuthorClick, onActionMenu, onVisible }) {
  const sectionRef = useRef(null);
  const videoRef = useRef(null);
  const type = resolveItemType(item);
  const videoId = type === "reel" ? item.video_id : item.video_ids?.[0];
  const imageId = item.thumbnail_id || item.cover_image_id || item.image_ids?.[0] || item.media_ids?.[0];
  const videoUrl = videoId ? mediaUrlService.getVideoUrl(videoId, { quality: "auto", format: "mp4" }) : null;
  const imageUrl = imageId ? mediaUrlService.getImageUrl(imageId, { width: 1200, height: 1600, quality: "auto", format: "auto" }) : null;
  const profile = {
    userId: item.user_id,
    author: item.profiles?.full_name || item.author || "Xeevia creator",
    username: item.profiles?.username || item.username || "creator",
    avatar: item.profiles?.avatar_id ? mediaUrlService.getAvatarUrl(item.profiles.avatar_id, 128) : null,
    verified: Boolean(item.profiles?.verified),
    createdAt: item.created_at,
  };
  const caption = item.caption || item.content || item.preview || item.title || "";
  const category = item.culture_category?.name || item.category || "Culture";
  const [muted, setMuted] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) onVisible(item.id);
    }, { threshold: 0.62 });
    observer.observe(section);
    return () => observer.disconnect();
  }, [item.id, onVisible]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;
    if (active) {
      video.muted = muted;
      video.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    } else {
      video.pause();
      setPlaying(false);
    }
    return undefined;
  }, [active, muted, videoUrl]);

  const toggleMute = (event) => {
    event.stopPropagation();
    setMuted((value) => !value);
  };

  return (
    <article ref={sectionRef} className="culture-clip" aria-label={`${category} by ${profile.author}`}>
      <div className="culture-visual">
        {videoUrl ? (
          <video
            ref={videoRef}
            src={videoUrl}
            poster={imageUrl || undefined}
            muted={muted}
            loop
            playsInline
            preload={active ? "metadata" : "none"}
            onClick={() => {
              const video = videoRef.current;
              if (!video) return;
              if (video.paused) video.play().then(() => setPlaying(true)).catch(() => {});
              else { video.pause(); setPlaying(false); }
            }}
            onEnded={() => setPlaying(false)}
          />
        ) : imageUrl ? (
          <img src={imageUrl} alt="" loading={active ? "eager" : "lazy"} />
        ) : (
          <div className="culture-art-fallback"><Compass size={48} /><span>Culture, carried forward.</span></div>
        )}
        <div className="culture-visual-shade" />
        <div className="culture-topline">
          <span className="culture-kicker"><Compass size={13} /> CULTURE</span>
          <span className="culture-category">{category}</span>
        </div>
        {videoUrl && (
          <button className="culture-mute" onClick={toggleMute} aria-label={muted ? "Unmute video" : "Mute video"}>
            {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </button>
        )}
        {!videoUrl && <span className="culture-still-label">CULTURE STORY</span>}
        <div className="culture-creator-copy">
          <ProfilePreview profile={profile} onClick={onAuthorClick} size="small" />
          {profile.verified && <BadgeCheck size={15} className="culture-verified" aria-label="Verified creator" />}
          {item.location && <span className="culture-location"><MapPin size={12} />{item.location}</span>}
          <p>{caption}</p>
          {(item.music || item.sound) && (
            <div className="culture-sound"><Music2 size={14} /><span>{item.music || item.sound}</span></div>
          )}
        </div>
        <div className="culture-actions">
          <ReactionPanel
            content={{ ...item, type }}
            currentUser={currentUser}
            layout="vertical"
            compact
            onProfileClick={onAuthorClick}
          />
          {onActionMenu && (
            <button
              className="culture-more"
              onClick={(event) => onActionMenu(event, { ...item, type }, item.user_id === currentUser?.id)}
              aria-label="More culture options"
            >
              <ChevronDown size={18} />
            </button>
          )}
        </div>
        {videoUrl && (
          <span className={`culture-play-state${playing ? " is-playing" : ""}`} aria-hidden="true">
            {playing ? "Playing" : "Tap to play"}
          </span>
        )}
      </div>
      <style>{`
        .culture-clip{position:relative;flex:none;width:min(100%,760px);height:100%;min-height:0;margin:0 auto;border:1px solid rgba(255,255,255,.1);border-radius:24px;overflow:hidden;background:#050705;scroll-snap-align:start;isolation:isolate}
        .culture-visual{position:absolute;inset:0;background:radial-gradient(ellipse at 68% 12%,rgba(163,230,53,.16),transparent 38%),linear-gradient(145deg,#172017,#080a08 55%,#11160e)}
        .culture-visual>video,.culture-visual>img{width:100%;height:100%;object-fit:cover;display:block}
        .culture-visual-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.4),transparent 26%,rgba(0,0,0,.08) 48%,rgba(0,0,0,.82) 100%);pointer-events:none}
        .culture-topline{position:absolute;top:18px;left:18px;right:18px;display:flex;align-items:center;justify-content:space-between;gap:12px}
        .culture-kicker,.culture-category{display:inline-flex;align-items:center;gap:7px;padding:7px 11px;border:1px solid rgba(255,255,255,.17);border-radius:999px;background:rgba(0,0,0,.32);backdrop-filter:blur(14px);color:#f4f4f4;font-size:10px;font-weight:800;letter-spacing:.11em}
        .culture-kicker svg{color:#b9f54f}.culture-category{font-size:11px;letter-spacing:.02em;text-transform:none}
        .culture-mute{position:absolute;right:18px;top:70px;width:40px;height:40px;display:grid;place-items:center;border:1px solid rgba(255,255,255,.2);border-radius:50%;background:rgba(0,0,0,.35);color:white;backdrop-filter:blur(12px)}
        .culture-creator-copy{position:absolute;left:22px;right:94px;bottom:22px;color:white}
        .culture-creator-copy .profile-preview{width:auto}.culture-creator-copy>svg{display:inline-block;vertical-align:middle;margin-left:5px;color:#b9f54f}
        .culture-creator-copy p{max-width:570px;margin:10px 0 0;font-size:15px;line-height:1.55;text-shadow:0 2px 12px rgba(0,0,0,.6);display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
        .culture-location,.culture-sound{display:inline-flex;align-items:center;gap:5px;color:rgba(255,255,255,.75);font-size:11px}
        .culture-location{margin-left:10px}.culture-sound{margin-top:10px;max-width:100%;padding:5px 9px;border-radius:999px;background:rgba(0,0,0,.35);backdrop-filter:blur(8px)}
        .culture-sound span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .culture-actions{position:absolute;right:16px;bottom:20px;display:flex;flex-direction:column;align-items:center;gap:9px}
        .culture-actions .rp-panel{padding:8px 5px;border:1px solid rgba(255,255,255,.16);border-radius:18px;background:rgba(0,0,0,.42);backdrop-filter:blur(14px)}
        .culture-actions .rp-panel--vertical{gap:4px}.culture-actions .rp-btn,.culture-actions .rp-stat{color:white;min-width:42px;justify-content:center;padding:7px 4px}
        .culture-actions .rp-count,.culture-actions .rp-stat span{font-size:10px}
        .culture-more{width:40px;height:40px;display:grid;place-items:center;border:1px solid rgba(255,255,255,.18);border-radius:50%;background:rgba(0,0,0,.4);color:white}
        .culture-play-state{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:10px 14px;border:1px solid rgba(255,255,255,.2);border-radius:999px;background:rgba(0,0,0,.35);color:white;font-size:12px;opacity:.85;pointer-events:none}
        .culture-play-state.is-playing{opacity:0;transition:opacity .25s}.culture-art-fallback{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;color:#c5e99a;background:radial-gradient(ellipse at 50% 35%,rgba(163,230,53,.18),transparent 38%),linear-gradient(135deg,#18241b,#070908 70%)}
        .culture-still-label{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);padding:8px 12px;border-radius:999px;background:rgba(0,0,0,.35);color:#fff;font-size:11px;letter-spacing:.12em}
        @media(max-width:699px){.culture-clip{width:100%;border:0;border-radius:0}.culture-topline{top:12px;left:14px;right:14px}.culture-mute{top:60px;right:14px}.culture-creator-copy{left:16px;right:84px;bottom:22px}.culture-creator-copy p{font-size:14px}.culture-actions{right:10px;bottom:16px}.culture-actions .rp-panel{padding:5px 2px}.culture-actions .rp-btn,.culture-actions .rp-stat{min-width:38px}}
        @media(prefers-reduced-motion:reduce){.culture-play-state{transition:none}}
      `}</style>
    </article>
  );
}

const CultureTab = React.forwardRef(({
  currentUser,
  onAuthorClick,
  onActionMenu,
  onComment,
  isActive = false,
  onItemsChange,
  onItemSeen,
  onUnlock,
  onOpenFull,
}, ref) => {
  const [selectedCategory, setSelectedCategory] = useState("trending");
  const [content, setContent] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [offset, setOffset] = useState(0);
  const [activeId, setActiveId] = useState(null);
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const scrollRef = useRef(null);
  const pickerRef = useRef(null);
  const requestId = useRef(0);
  const selected = CULTURE_CATEGORIES.find((category) => category.id === selectedCategory);

  useEffect(() => {
    onItemsChange?.(content);
  }, [content, onItemsChange]);

  useEffect(() => {
    if (!categoryMenuOpen) return undefined;
    const handlePointerDown = (event) => {
      if (!pickerRef.current?.contains(event.target)) setCategoryMenuOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setCategoryMenuOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [categoryMenuOpen]);

  const loadCultureContent = useCallback(async (category, nextOffset = 0) => {
    const request = ++requestId.current;
    setLoading(true);
    setLoadError("");
    try {
      let items = [];
      if (category === "trending") {
        items = await cultureService.getTrendingContent("week", 20);
      } else {
        const categories = await cultureService.getCategories();
        const match = categories.find((item) => item.slug === category);
        if (!match) throw new Error(`The ${category} Culture category is unavailable.`);
        const result = await cultureService.getCategoryContent(match.id, nextOffset, 20);
        items = [
          ...(result.posts || []).map((item) => ({ ...item, type: "post", culture_category: match })),
          ...(result.reels || []).map((item) => ({ ...item, type: "reel", culture_category: match })),
          ...(result.stories || []).map((item) => ({ ...item, type: "story", culture_category: match })),
        ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      }
      if (request !== requestId.current) return;
      setContent((previous) => nextOffset === 0 ? items : [
        ...previous,
        ...items.filter((item) => !previous.some((existing) => existing.id === item.id)),
      ]);
      setOffset(nextOffset + 20);
      setHasMore(category !== "trending" && items.length === 20);
      setActiveId(items[0]?.id || null);
    } catch (error) {
      if (request === requestId.current) {
        console.error("[CultureTab] Load failed:", error.message);
        setLoadError(error.message || "Culture content could not be loaded.");
      }
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const handlePublishedCulture = (event) => {
      const { item, type, metadata } = event.detail || {};
      if (type !== "culture" || metadata.categorySlug !== selectedCategory || !item?.id) return;
      const category = CULTURE_CATEGORIES.find((entry) => entry.id === selectedCategory);
      const publishedItem = { ...item, type: "post", culture_category: category };
      setContent((previous) => [publishedItem, ...previous.filter((existing) => existing.id !== item.id)]);
      setActiveId(item.id);
    };
    window.addEventListener("grova:publish", handlePublishedCulture);
    return () => window.removeEventListener("grova:publish", handlePublishedCulture);
  }, [selectedCategory]);

  useEffect(() => {
    setContent([]);
    setOffset(0);
    if (scrollRef.current) scrollRef.current.scrollTo({ top: 0 });
    loadCultureContent(selectedCategory, 0);
    return () => { requestId.current += 1; };
  }, [selectedCategory, loadCultureContent]);

  useEffect(() => {
    if (isActive && scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [isActive]);

  const openCategory = useCallback((category) => {
    if (!CULTURE_CATEGORIES.some((item) => item.id === category)) return;
    setCategoryMenuOpen(false);
    if (category === selectedCategory) loadCultureContent(category, 0);
    else setSelectedCategory(category);
  }, [loadCultureContent, selectedCategory]);

  useImperativeHandle(ref, () => ({ openCategory }), [openCategory]);

  const onVisible = useCallback((id) => setActiveId(id), []);
  const activeIndex = Math.max(0, content.findIndex((item) => item.id === activeId));
  const step = (direction) => {
    const index = Math.max(0, Math.min(content.length - 1, activeIndex + direction));
    const target = scrollRef.current?.querySelectorAll(".culture-clip")[index];
    target?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  return (
    <section className={`culture-experience${isActive ? " is-active" : ""}`}>
      <header className="culture-experience-head">
        <div className="culture-title"><span><Compass size={18} /></span><h2>Culture</h2></div>
        <div className="culture-picker" ref={pickerRef}>
          <button className="culture-picker-button" onClick={() => setCategoryMenuOpen((open) => !open)} aria-expanded={categoryMenuOpen}>
            <span>{selected?.emoji}</span>{selected?.name}<ChevronDown size={15} />
          </button>
          {categoryMenuOpen && (
            <div className="culture-picker-menu">
              {CULTURE_CATEGORIES.map((category) => (
                <button key={category.id} className={selectedCategory === category.id ? "selected" : ""} onClick={() => openCategory(category.id)}>
                  <span>{category.emoji}</span>{category.name}{selectedCategory === category.id && <i>•</i>}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>
      <div className="culture-layout">
        <div className="culture-scroll" ref={scrollRef}>
          {loading && !content.length ? <div className="culture-loading"><UnifiedLoader type="section" message={`Discovering ${selected?.name || "culture"}…`} /></div> : null}
          {loadError && !content.length ? (
            <div className="culture-empty culture-error" role="alert">
              <Compass size={36} />
              <h3>Culture could not be loaded.</h3>
              <p>{loadError}</p>
              <button className="culture-load-more" onClick={() => loadCultureContent(selectedCategory, 0)}>Try again</button>
            </div>
          ) : !loading && !content.length ? (
            <div className="culture-empty"><Compass size={36} /><h3>Your next discovery starts here.</h3><p>There are no posts in this category yet. Try another category or come back soon.</p></div>
          ) : content.map((item) => (
            <FeedSeenObserver
              key={`${resolveItemType(item)}-${item.id}`}
              itemKey={getFeedItemKey({ ...item, type: resolveItemType(item) })}
              viewerId={currentUser?.id}
              isActive={isActive}
              onSeen={onItemSeen}
            >
              <CultureClip
                item={item}
                currentUser={currentUser}
                active={isActive && item.id === activeId}
                isMobile={typeof window !== "undefined" && window.innerWidth < 700}
                onAuthorClick={onAuthorClick}
                onActionMenu={onActionMenu}
                onVisible={onVisible}
              />
            </FeedSeenObserver>
          ))}
          {loadError && content.length > 0 && <p className="culture-load-error" role="alert">{loadError}</p>}
          {hasMore && (
            <button className="culture-load-more" disabled={loading} onClick={() => loadCultureContent(selectedCategory, offset)}>
              {loading ? "Finding more…" : "Discover more"}
            </button>
          )}
        </div>
        {content.length > 1 && (
          <div className="culture-navigator">
            <button onClick={() => step(-1)} disabled={activeIndex === 0} aria-label="Previous culture post"><ChevronUp size={18} /></button>
            <span>{activeIndex + 1}<i>/</i>{content.length}</span>
            <button onClick={() => step(1)} disabled={activeIndex >= content.length - 1} aria-label="Next culture post"><ChevronDown size={18} /></button>
          </div>
        )}
      </div>
      <style>{`
        .culture-experience{--culture-accent:#b9f54f;color:#f2f4ef;padding:0 0 12px}
        .culture-experience-head{position:relative;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:3px 0 7px}
        .culture-title{display:flex;align-items:center;gap:9px;min-width:0}.culture-title>span{width:34px;height:34px;display:grid;place-items:center;border:1px solid rgba(185,245,79,.35);border-radius:11px;background:rgba(185,245,79,.08);color:var(--culture-accent)}
        .culture-title h2{font-size:17px;line-height:1.2;font-weight:800;letter-spacing:-.02em}
        .culture-picker{position:relative}.culture-picker-button{height:38px;display:flex;align-items:center;gap:8px;padding:0 12px;border:1px solid #2b302a;border-radius:12px;background:#090b09;color:#e5e9e2;font-weight:700;font-size:12px;white-space:nowrap}
        .culture-picker-button>span{color:var(--culture-accent)}.culture-picker-button svg{color:#8e978b}
        .culture-picker-menu{position:absolute;right:0;top:calc(100% + 8px);display:grid;gap:2px;width:min(270px,calc(100vw - 32px));max-height:55vh;overflow:auto;padding:6px;border:1px solid #343a32;border-radius:16px;background:rgba(9,11,9,.98);box-shadow:0 24px 60px rgba(0,0,0,.7);backdrop-filter:blur(18px)}
        .culture-picker-menu button{display:flex;align-items:center;gap:10px;width:100%;padding:10px 11px;border:1px solid transparent;border-radius:10px;background:rgba(255,255,255,.025);color:#aab1a7;text-align:left;font-size:12px;transition:background .16s,border-color .16s,color .16s}.culture-picker-menu button:hover,.culture-picker-menu button.selected{border-color:rgba(185,245,79,.2);background:rgba(185,245,79,.1);color:#d8f6af}.culture-picker-menu button span{width:18px;text-align:center;color:var(--culture-accent)}.culture-picker-menu button i{margin-left:auto;color:var(--culture-accent)}
        .culture-layout{position:relative;display:flex;justify-content:center;min-height:420px}
        .culture-scroll{display:flex;flex-direction:column;align-items:center;gap:14px;width:100%;height:min(760px,calc(100dvh - 190px));min-height:500px;overflow-y:auto;overscroll-behavior:contain;scroll-snap-type:y mandatory;scrollbar-width:thin;scrollbar-color:#4b6233 transparent}
        .culture-loading,.culture-empty{width:min(100%,760px);height:100%;min-height:340px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center;border:1px solid #252a24;border-radius:24px;background:radial-gradient(ellipse at 50% 25%,rgba(185,245,79,.1),transparent 45%),#080a08;color:#a9b19f}
        .culture-empty svg{color:var(--culture-accent)}.culture-empty h3{margin:0;color:#ecf0e9;font-size:17px}.culture-empty p{max-width:350px;margin:0;color:#8d958a;font-size:13px;line-height:1.6}
        .culture-load-more{flex:none;padding:11px 20px;border:1px solid rgba(185,245,79,.34);border-radius:999px;background:rgba(185,245,79,.08);color:#d7f2b4;font-weight:700}
        .culture-navigator{position:absolute;top:50%;right:max(12px,calc((100% - 820px)/2));transform:translateY(-50%);display:flex;flex-direction:column;align-items:center;gap:9px;padding:8px;border:1px solid rgba(255,255,255,.12);border-radius:999px;background:rgba(4,5,4,.72);backdrop-filter:blur(12px);z-index:3}
        .culture-navigator button{width:34px;height:34px;display:grid;place-items:center;border-radius:50%;color:#e8ede3}.culture-navigator button:hover:not(:disabled){background:rgba(185,245,79,.12);color:var(--culture-accent)}.culture-navigator button:disabled{opacity:.3;cursor:default}
        .culture-navigator span{font-family:ui-monospace,monospace;font-size:10px;color:#cbd2c8}.culture-navigator i{margin:0 3px;color:#646b63}
        @media(max-width:699px){.culture-experience{padding:0 0 6px}.culture-experience-head{padding:0 10px 4px;gap:8px}.culture-title{gap:7px}.culture-title>span{width:30px;height:30px}.culture-title h2{font-size:16px}.culture-picker-button{height:32px;max-width:132px;padding:0 8px;gap:6px;font-size:11px}.culture-picker-button svg{width:13px;height:13px}.culture-picker-button{overflow:hidden}.culture-layout{min-height:0}.culture-scroll{height:calc(100dvh - var(--mobile-header-row-height) - var(--mobile-home-tabs-height) - 56px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px) - 42px);min-height:0;gap:0}.culture-loading,.culture-empty{border-radius:0;border-left:0;border-right:0}.culture-navigator{display:none}}
      `}</style>
    </section>
  );
});

CultureTab.displayName = "CultureTab";

export default CultureTab;
