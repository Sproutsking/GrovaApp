// src/components/Home/FeedPipelines.jsx — feed suggestion pipelines
//
// ═══════════════════════════════════════════════════════════════════════════
// Marketplace suggestions replace the feed's former Discovery strip. The
// standalone media-discovery feature remains separate and unchanged.
//
// INJECTION LAYOUT:
//   Marketplace → 2–5 | Follows → 10–15 | Reels → 20–28 | News → 30–43
//   Communities appear about once per two follow-pipeline cycles.
// ═══════════════════════════════════════════════════════════════════════════

import React, {
  useState, useEffect, useRef, useCallback, useMemo,
} from "react";
import {
  Users, Film, Newspaper, Store, UserPlus, Check, Play,
  ChevronLeft, ChevronRight,
} from "lucide-react";
import { supabase }      from "../../services/config/supabase";
import mediaUrlService   from "../../services/shared/mediaUrlService";
import reelService       from "../../services/home/reelService";
import followService     from "../../services/social/followService";
import communityService  from "../../services/community/communityService";
import marketplaceService from "../../services/marketplace/marketplaceService";
import { rankItems } from "../../services/discovery/discoveryPersonalizationModel";
import UserProfileModal  from "../Modals/UserProfileModal";

// ─── Pipeline type constants ──────────────────────────────────────────────────
export const PIPELINE = {
  FOLLOWS:   "follows",
  REELS:     "reels",
  NEWS:      "news",
  MARKETPLACE: "marketplace",
  COMMUNITIES: "communities",
};

// ─── Module-level cache (5 min TTL) ──────────────────────────────────────────
const _cache    = new Map();
const CACHE_TTL = 60_000;
const PIPELINE_TIMEOUT = 3_500;
const SESSION_CACHE_PREFIX = "grova:pipeline:";

function readSessionCache(key) {
  try {
    const raw = sessionStorage.getItem(`${SESSION_CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const entry = JSON.parse(raw);
    if (!entry || Date.now() - entry.ts > 15 * 60_000) {
      sessionStorage.removeItem(`${SESSION_CACHE_PREFIX}${key}`);
      return null;
    }
    return entry.data;
  } catch {
    return null;
  }
}

function getCached(key) {
  const e = _cache.get(key);
  if (e && Date.now() - e.ts <= CACHE_TTL) return e.data;
  if (e) _cache.delete(key);
  const sessionData = readSessionCache(key);
  if (sessionData) {
    _cache.set(key, { data: sessionData, ts: Date.now() });
    return sessionData;
  }
  return null;
}
function setCached(key, data) {
  const ts = Date.now();
  _cache.set(key, { data, ts });
  try {
    sessionStorage.setItem(`${SESSION_CACHE_PREFIX}${key}`, JSON.stringify({ data, ts }));
  } catch {}
}

function withTimeout(task, timeout = PIPELINE_TIMEOUT) {
  return Promise.race([
    task,
    new Promise((resolve) => setTimeout(() => resolve({ __timedOut: true }), timeout)),
  ]);
}

// ─── Seeded LCG RNG ──────────────────────────────────────────────────────────
function makeLCG(seed) {
  let s = Math.max(1, seed | 0);
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}
const _SESSION_SEED = Math.floor(Math.random() * 2147483646) + 1;
const _conn = navigator?.connection || navigator?.mozConnection || navigator?.webkitConnection;
const _ect = _conn?.effectiveType || "4g";
const _save = _conn?.saveData || false;
const THUMB_QUALITY = "auto:good";
const TOP_THUMB_QUALITY = "auto:good";

// ─── Pipeline reel thumbnail preloader ──────────────────────────────────────
const _pipelineReelThumbsPreloaded = new Set();
function preloadPipelineReelThumbs(reels) {
  if (!reels?.length) return;
  reels.forEach((reel, i) => {
    const thumbId = reel.thumbnail_id || reel.video_id;
    if (!thumbId) return;
    const cacheKey = `p_thumb_${thumbId}`;
    if (_pipelineReelThumbsPreloaded.has(cacheKey)) return;
    _pipelineReelThumbsPreloaded.add(cacheKey);
    try {
      const quality = i < 6 ? TOP_THUMB_QUALITY : THUMB_QUALITY;
      const url = reel.thumbnail_id
        ? mediaUrlService.getImageUrl(thumbId, { width: 240, quality, format: "webp" })
        : mediaUrlService.getVideoThumbnail(thumbId, { width: 240, height: 355 });
      if (url) {
        const img = new Image();
        img.fetchPriority = i < 3 ? "high" : "low";
        img.src = url;
      }
    } catch {}
  });
}

// ─── Per-reel category gradients ─────────────────────────────────────────────
const REEL_CAT_GRADIENTS = {
  Entertainment: "linear-gradient(160deg,#1a0a2e,#4c1d95)",
  Gaming:        "linear-gradient(160deg,#0c1445,#1d4ed8)",
  Sports:        "linear-gradient(160deg,#052e16,#166534)",
  Music:         "linear-gradient(160deg,#1c0a00,#7c2d12)",
  Comedy:        "linear-gradient(160deg,#1c1400,#92400e)",
  Education:     "linear-gradient(160deg,#0c2a4a,#0e7490)",
  Fashion:       "linear-gradient(160deg,#4a044e,#a21caf)",
  Food:          "linear-gradient(160deg,#1c0a00,#b45309)",
  Travel:        "linear-gradient(160deg,#0c1445,#0ea5e9)",
  General:       "linear-gradient(160deg,#1c1917,#44403c)",
};
function reelGrad(cat) { return REEL_CAT_GRADIENTS[cat] || REEL_CAT_GRADIENTS.General; }

// ─── Deterministic avatar gradient ───────────────────────────────────────────
const AVATAR_GRADS = [
  "linear-gradient(135deg,#1a4731,#166534)",
  "linear-gradient(135deg,#1e3a5f,#1d4ed8)",
  "linear-gradient(135deg,#3b0764,#7e22ce)",
  "linear-gradient(135deg,#431407,#b45309)",
  "linear-gradient(135deg,#0f4c5c,#0e7490)",
  "linear-gradient(135deg,#1c1917,#57534e)",
  "linear-gradient(135deg,#4a044e,#a21caf)",
  "linear-gradient(135deg,#052e16,#15803d)",
];
function avatarGrad(str = "") {
  const seed = str.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  return AVATAR_GRADS[seed % AVATAR_GRADS.length];
}

// ─── Safe avatar URL ──────────────────────────────────────────────────────────
function safeAvatarUrl(avatarId) {
  if (!avatarId) return null;
  try {
    if (typeof mediaUrlService.resolveAvatarUrl === "function")
      return mediaUrlService.resolveAvatarUrl(avatarId, 160);
    if (typeof mediaUrlService.getAvatarUrl === "function")
      return mediaUrlService.getAvatarUrl(avatarId, 160);
  } catch {}
  return null;
}

// ═══════════════════════════════════════════════════════════════════════════════
// useFeedInjections — seeded feed placements
// Marketplace 2-5 | Follows 10-15 | Reels 20-28 | News 30-43
// Community rows are placed about once per two follow-pipeline cycles.
// ═══════════════════════════════════════════════════════════════════════════════
export function useFeedInjections(postCount) {
  const mapRef     = useRef(new Map());
  const cursorRef  = useRef(0);
  const typeIdxRef = useRef(0);
  const communityCursorRef = useRef(0);

  const sessionOrder = useMemo(() => {
    const rng  = makeLCG(_SESSION_SEED);
    const rest = [PIPELINE.REELS, PIPELINE.NEWS];
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    return [PIPELINE.MARKETPLACE, PIPELINE.FOLLOWS, ...rest];
  }, []);

  useMemo(() => {
    if (postCount < 2) return;
    const rng = makeLCG(_SESSION_SEED ^ postCount);

    // The marketplace replaces only the feed's former Discovery card strip.
    if (cursorRef.current === 0 && postCount >= 6) {
      const firstPos = 2 + Math.floor(makeLCG(_SESSION_SEED)() * 4);
      if (!mapRef.current.has(firstPos)) {
        mapRef.current.set(firstPos, PIPELINE.MARKETPLACE);
        cursorRef.current  = firstPos;
        typeIdxRef.current = 1;
      }
    }

    while (cursorRef.current < postCount) {
      const ti = typeIdxRef.current;
      let gap;
      if      (ti % 4 === 0) gap = 45 + Math.floor(rng() * 11); // Re-marketplace ~50
      else if (ti === 1)      gap =  5 + Math.floor(rng() *  6); // Follows 10-15
      else if (ti === 2)      gap = 10 + Math.floor(rng() *  4); // Reels 20-28
      else if (ti === 3)      gap = 10 + Math.floor(rng() *  6); // News 30-43
      else                    gap = 10 + Math.floor(rng() * 11); // cycle 10-20

      const candidate = cursorRef.current + gap;
      if (candidate >= postCount) break;

      let pos = candidate;
      const clash = [...mapRef.current.keys()].some(k => Math.abs(k - pos) < 3);
      if (clash) pos += 3;
      if (pos >= postCount) break;

      if (!mapRef.current.has(pos)) {
        mapRef.current.set(pos, sessionOrder[ti % sessionOrder.length]);
        typeIdxRef.current++;
        cursorRef.current = pos;
      } else {
        cursorRef.current += 1;
      }
    }

    const communityRng = makeLCG(Math.abs(_SESSION_SEED ^ 0x5f3759df));
    if (communityCursorRef.current === 0) {
      const firstCommunityPosition = 140 + Math.floor(communityRng() * 41);
      if (firstCommunityPosition < postCount) {
        let position = firstCommunityPosition;
        while ([...mapRef.current.keys()].some((key) => Math.abs(key - position) < 3)) position++;
        if (position < postCount) {
          mapRef.current.set(position, PIPELINE.COMMUNITIES);
          communityCursorRef.current = position;
        }
      }
    }

    while (communityCursorRef.current > 0) {
      const nextPosition = communityCursorRef.current + 140 + Math.floor(communityRng() * 41);
      if (nextPosition >= postCount) break;
      let position = nextPosition;
      while ([...mapRef.current.keys()].some((key) => Math.abs(key - position) < 3)) position++;
      if (position >= postCount) break;
      mapRef.current.set(position, PIPELINE.COMMUNITIES);
      communityCursorRef.current = position;
    }
  }, [postCount, sessionOrder]);

  return mapRef.current;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PipelineShell
// ═══════════════════════════════════════════════════════════════════════════════
const PipelineShell = ({ Icon, label, badge, badgeBg, accentColor, children, stripRef }) => {
  const scroll = useCallback((dir) => {
    stripRef?.current?.scrollBy({ left: dir * 220, behavior: "smooth" });
  }, [stripRef]);

  return (
    <div className="fp-shell">
      <div className="fp-hdr">
        <div className="fp-hdr-l">
          <div className="fp-hdr-icon" style={accentColor ? { background: accentColor } : undefined}>
            <Icon size={13} />
          </div>
          <span className="fp-hdr-label">{label}</span>
          {badge && (
            <span className="fp-badge" style={{ background: badgeBg || "rgba(239,68,68,0.18)" }}>
              {badge}
            </span>
          )}
        </div>
        <div className="fp-hdr-r">
          <button className="fp-arr" onClick={() => scroll(-1)} aria-label="Scroll left">
            <ChevronLeft size={14} />
          </button>
          <button className="fp-arr" onClick={() => scroll(1)} aria-label="Scroll right">
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
      <div className="fp-strip" ref={stripRef}>{children}</div>
      <style>{FP_CSS}</style>
    </div>
  );
};

// Skeleton — tinted, never black
const Skel = ({ w, h, tint = "rgba(255,255,255,0.06)" }) => (
  <div className="fp-skel" style={{ width: w, minWidth: w, height: h, background: tint }} aria-hidden />
);

function useDeferredEmpty(loading, length, delay = 400) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!loading) {
      const t = setTimeout(() => setReady(true), delay);
      return () => clearTimeout(t);
    }
    setReady(false);
  }, [loading, delay]);
  return ready && length === 0;
}

// ═══════════════════════════════════════════════════════════════════════════════
// [PIPELINE-FOLLOWS]
// ═══════════════════════════════════════════════════════════════════════════════
const FollowCard = React.memo(({ user, currentUserId }) => {
  const [btnState,  setBtnState]  = useState("idle");
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  const avatarUrl = safeAvatarUrl(user.avatar_id);
  const initials  = (user.full_name || user.username || "?")
    .split(" ").map(w => w[0] || "").join("").slice(0, 2).toUpperCase();
  const grad = avatarGrad(user.username || user.id || "");

  const handleFollow = useCallback(async (e) => {
    e.stopPropagation();
    if (!currentUserId || btnState !== "idle") return;
    setBtnState("pending");
    try {
      await followService.followUser(currentUserId, user.id);
      setBtnState("done");
    } catch { setBtnState("idle"); }
  }, [currentUserId, user.id, btnState]);

  const showImg = avatarUrl && !imgFailed;

  return (
    <div className="fp-fc" onClick={() => setShowProfile(true)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setShowProfile(true); }}>
      {/* Cover: gradient always as base, image fades over it */}
      <div className="fp-fc-cover" style={{ background: grad }}>
        {showImg && (
          <img
            src={avatarUrl} alt="" className="fp-fc-img" loading="eager" fetchPriority="high" decoding="async"
            style={{ opacity: imgLoaded ? 1 : 0, transition: "opacity 0.22s" }}
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgFailed(true)}
          />
        )}
        <div
          className="fp-fc-initials"
          style={{ opacity: (imgLoaded && showImg) ? 0 : 1, transition: "opacity 0.22s" }}
        >
          {initials}
        </div>
        {user.verified && <span className="fp-fc-tick">✓</span>}
      </div>
      <div className="fp-fc-body">
        <div className="fp-fc-name">{user.full_name || user.username}</div>
        <div className="fp-fc-user">@{user.username}</div>
        {user.mutual_count > 0 && (
          <div className="fp-fc-mutual">
            {user.mutual_count} mutual{user.mutual_count !== 1 ? "s" : ""}
          </div>
        )}
        <button
          className={`fp-fc-btn${btnState === "done" ? " fp-fc-btn--done" : ""}`}
          onClick={handleFollow}
          disabled={btnState !== "idle"}
        >
          {btnState === "done"    ? <><Check size={11} /> Following</>
           : btnState === "pending" ? <span className="fp-fc-spin" />
           : <><UserPlus size={11} /> Follow</>}
        </button>
      </div>
      {showProfile && (
        <UserProfileModal
          user={user}
          currentUser={{ id: currentUserId }}
          onClose={() => setShowProfile(false)}
        />
      )}
    </div>
  );
});
FollowCard.displayName = "FollowCard";

export const FollowsPipeline = ({ currentUser }) => {
  const [users,   setUsers]   = useState([]);
  const [loading, setLoading] = useState(true);
  const stripRef   = useRef(null);
  const fetchedRef = useRef(false);
  const fetchedUserRef = useRef(null);
  const cacheKey = `${PIPELINE.FOLLOWS}:${currentUser?.id || "anonymous"}`;

  useEffect(() => {
    if (!currentUser?.id) {
      fetchedRef.current = false;
      fetchedUserRef.current = null;
      setLoading(false);
      return undefined;
    }
    if (fetchedRef.current && fetchedUserRef.current === currentUser.id) return undefined;
    fetchedRef.current = true;
    fetchedUserRef.current = currentUser.id;
    let cancelled = false;
    const cached = getCached(cacheKey);
    if (cached) { setUsers(cached); setLoading(false); return; }

    const load = async () => {
      try {
        const { data: mine } = await supabase
          .from("follows").select("following_id")
          .eq("follower_id", currentUser.id).limit(40);
        if (cancelled) return;
        const myIds = (mine || []).map(f => f.following_id);
        let suggestions = [];

        if (myIds.length > 0) {
          const excl = [currentUser.id, ...myIds].join(",");
          const { data: deg2 } = await supabase
            .from("follows")
            .select("following_id, profiles!follows_following_id_fkey(id,full_name,username,avatar_id,verified)")
            .in("follower_id", myIds.slice(0, 15))
            .not("following_id", "in", `(${excl})`).limit(60);
          if (cancelled) return;
          const mutMap = new Map();
          (deg2 || []).forEach(r => {
            if (r.following_id) mutMap.set(r.following_id, (mutMap.get(r.following_id) || 0) + 1);
          });
          const seen = new Set();
          suggestions = (deg2 || [])
            .filter(r => r.profiles && !seen.has(r.following_id) && seen.add(r.following_id))
            .map(r => ({ ...r.profiles, mutual_count: mutMap.get(r.following_id) || 0 }))
            .sort((a, b) => b.mutual_count - a.mutual_count).slice(0, 15);
        }

        if (suggestions.length < 6) {
          const excl2 = [currentUser.id, ...suggestions.map(u => u.id)].join(",") || currentUser.id;
          const { data: pop } = await supabase.from("profiles")
            .select("id,full_name,username,avatar_id,verified")
            .is("deleted_at", null).eq("account_status", "active")
            .not("id", "in", `(${excl2})`).order("created_at", { ascending: false }).limit(12);
          if (cancelled) return;
          suggestions = [...suggestions, ...(pop || []).map(u => ({ ...u, mutual_count: 0 }))];
        }

        const result = suggestions.slice(0, 12);
        setCached(cacheKey, result);
        if (!cancelled) setUsers(result);
      } catch {
        if (!cancelled) { setUsers([]); fetchedRef.current = false; }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    withTimeout(load()).then((result) => {
      if (result?.__timedOut && !cancelled) {
        setLoading(false);
        fetchedRef.current = false;
      }
    });
    return () => { cancelled = true; };
  }, [cacheKey, currentUser?.id]);

  const isEmpty = useDeferredEmpty(loading, users.length);
  if (isEmpty) return null;

  return (
    <PipelineShell Icon={Users} label="People you might know" stripRef={stripRef}>
      {loading
        ? [1,2,3,4,5].map(i => <Skel key={i} w={148} h={218} tint="rgba(132,204,22,0.07)" />)
        : users.map(u => <FollowCard key={u.id} user={u} currentUserId={currentUser?.id} />)}
    </PipelineShell>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// [PIPELINE-REELS] — [FIX-3] gradient base, thumbnail fades over it
// ═══════════════════════════════════════════════════════════════════════════════
const ReelThumb = React.memo(({ reel, index = 0, onNavigate }) => {
  const [loaded, setLoaded] = useState(false);
  const [imgErr, setImgErr] = useState(false);
  const isHighPriority = index <= 3;

  const thumbUrl = (() => {
    try {
      if (reel.thumbnail_id)
        return mediaUrlService.getImageUrl(reel.thumbnail_id, {
          width: 220, height: 320, crop: "fill", gravity: "auto",
          quality: isHighPriority ? TOP_THUMB_QUALITY : THUMB_QUALITY, format: "webp",
        });
      if (reel.video_id && typeof mediaUrlService.getVideoThumbnail === "function")
        return mediaUrlService.getVideoThumbnail(reel.video_id, { width: 220, height: 320, time: "0" });
    } catch {}
    return null;
  })();

  const fmt = n =>
    n >= 1e6 ? `${(n/1e6).toFixed(1)}M` : n >= 1e3 ? `${(n/1e3).toFixed(1)}K` : String(n || 0);

  const handleClick = useCallback(() => {
    if (onNavigate) onNavigate("reels", reel.id);
  }, [onNavigate, reel.id]);

  const grad = reelGrad(reel.category);

  return (
    <button className="fp-rt" onClick={handleClick} aria-label={reel.caption || "Reel"}>
      {/* [FIX-3] gradient always shows as base */}
      <div className="fp-rt-wrap" style={{ background: grad }}>
        {thumbUrl && !imgErr && (
          <img
            src={thumbUrl} alt="" className="fp-rt-img"
            loading={isHighPriority ? "eager" : "lazy"}
            fetchPriority={isHighPriority ? "high" : "auto"}
            decoding="async"
            style={{ opacity: loaded ? 1 : 0, transition: "opacity 0.22s" }}
            onLoad={() => setLoaded(true)}
            onError={() => setImgErr(true)}
          />
        )}
        <div className="fp-rt-grad" />
        <div className="fp-rt-play"><Play size={14} fill="#fff" color="#fff" /></div>
        {/* Category label visible when no thumb yet */}
        {(!loaded || imgErr) && (
          <div className="fp-rt-cat-lbl">{reel.category || "Reel"}</div>
        )}
        {reel.views > 0 && <div className="fp-rt-views">{fmt(reel.views)}</div>}
        {reel.duration > 0 && (
          <div className="fp-rt-dur">
            {Math.floor(reel.duration/60)}:{String(Math.floor(reel.duration%60)).padStart(2,"0")}
          </div>
        )}
      </div>
      <div className="fp-rt-cap">{reel.caption || reel.category || "Trending"}</div>
    </button>
  );
});
ReelThumb.displayName = "ReelThumb";

export const ReelsPipeline = ({ onNavigate }) => {
  const [reels,   setReels]   = useState([]);
  const [loading, setLoading] = useState(true);
  const stripRef   = useRef(null);
  const fetchedRef = useRef(false);

  useEffect(() => {
    if (fetchedRef.current) return;
    fetchedRef.current = true;
    let cancelled = false;
    const cached = getCached(PIPELINE.REELS);
    if (cached) { setReels(cached); setLoading(false); return; }

    const load = async () => {
      try {
        const data   = await reelService.getReels({ limit: 24 });
        if (cancelled) return;
        const items  = Array.isArray(data) ? data : [];
        const result = rankItems(items.sort((a,b) => (b.views||0)-(a.views||0)), "reels").slice(0, 16);
        setCached(PIPELINE.REELS, result);
        setReels(result);
        // Preload reel thumbnails ahead of user click
        preloadPipelineReelThumbs(result);
      } catch {
        if (!cancelled) { setReels([]); fetchedRef.current = false; }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    withTimeout(load()).then((result) => {
      if (result?.__timedOut && !cancelled) {
        setLoading(false);
        fetchedRef.current = false;
      }
    });
    return () => { cancelled = true; };
  }, []);

  const isEmpty = useDeferredEmpty(loading, reels.length);
  if (isEmpty) return null;

  return (
    <PipelineShell
      Icon={Film} label="Trending Reels"
      badge="HOT" badgeBg="rgba(168,85,247,0.85)"
      stripRef={stripRef}
    >
      {loading
        ? [1,2,3,4,5].map(i => <Skel key={i} w={120} h={190} tint="rgba(168,85,247,0.07)" />)
        : reels.map((r, i) => <ReelThumb key={r.id} reel={r} index={i} onNavigate={onNavigate} />)}
    </PipelineShell>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// [PIPELINE-NEWS] — lazy NewsVideoStrip, single fetch
// ═══════════════════════════════════════════════════════════════════════════════
const LazyNewsVideoStrip = React.lazy(() => import("./NewsVideoStrip"));

export const NewsPipeline = () => (
  <div className="fp-news-bridge">
    <div className="fp-news-label">
      <div className="fp-hdr-icon" style={{
        background:"rgba(239,68,68,0.8)",width:26,height:26,borderRadius:8,
        display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",flexShrink:0,
      }}>
        <Newspaper size={13} />
      </div>
      <span className="fp-hdr-label">Breaking Now</span>
      <span className="fp-badge" style={{ background:"rgba(239,68,68,0.85)" }}>LIVE</span>
    </div>
    <React.Suspense fallback={
      <div style={{ height:180, background:"rgba(239,68,68,0.04)", margin:"4px 0", borderRadius:12 }} />
    }>
      <LazyNewsVideoStrip />
    </React.Suspense>
    <style>{`.fp-news-bridge{width:100%;overflow:hidden;background:rgba(255,255,255,0.018);border-top:1px solid rgba(255,255,255,0.05);border-bottom:1px solid rgba(255,255,255,0.05);margin:6px 0;}.fp-news-label{display:flex;align-items:center;gap:8px;padding:10px 14px 2px;}`}</style>
  </div>
);

// ═══════════════════════════════════════════════════════════════════════════════
// Marketplace and community suggestions
// ═══════════════════════════════════════════════════════════════════════════════
const formatNaira = (minor) => `₦${(Number(minor || 0) / 100).toLocaleString("en-NG", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}`;

const MarketplaceStoreCard = ({ store, onNavigate }) => {
  const product = store.products?.[0];
  const image = product?.image_urls?.[0] || store.banner_url;
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <article className="fp-market-card">
      <button
        type="button"
        className="fp-market-image"
        onClick={() => onNavigate?.("marketplace", store.id)}
        aria-label={`Visit ${store.name}`}
      >
        {image && !imageFailed
          ? <img src={image} alt="" loading="lazy" decoding="async" onError={() => setImageFailed(true)} />
          : <div className="fp-market-placeholder">{store.name?.slice(0, 1)?.toUpperCase() || "X"}</div>}
        <span className="fp-market-category">{store.category || "Shop"}</span>
      </button>
      <div className="fp-market-body">
        <strong title={store.name}>{store.name}</strong>
        <span className="fp-market-product" title={product?.name || "Explore the shop"}>
          {product?.name || "Explore the shop"}
        </span>
        <div className="fp-market-bottom">
          <span>{product ? formatNaira(product.price_minor) : "Shop now"}</span>
          <button type="button" onClick={() => onNavigate?.("marketplace", store.id)}>Visit</button>
        </div>
      </div>
    </article>
  );
};

export const MarketplacePipeline = ({ onNavigate }) => {
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const stripRef = useRef(null);
  const fetchedRef = useRef(false);

  useEffect(() => {
    if (fetchedRef.current) return;
    fetchedRef.current = true;
    let cancelled = false;
    const cacheKey = PIPELINE.MARKETPLACE;
    const cached = getCached(cacheKey);
    if (cached) {
      setStores(cached);
      setLoading(false);
      return undefined;
    }

    marketplaceService.getFeaturedStores()
      .then((result) => {
        if (cancelled) return;
        setCached(cacheKey, result);
        setStores(result);
      })
      .catch((loadError) => {
        console.error("[Marketplace] Could not load feed stores:", loadError);
        if (!cancelled) {
          setError("Shops are temporarily unavailable.");
          fetchedRef.current = false;
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const isEmpty = useDeferredEmpty(loading, stores.length);
  if (isEmpty && !error) return null;

  return (
    <PipelineShell
      Icon={Store}
      label="Shops to explore"
      badge="MARKET"
      badgeBg="linear-gradient(90deg,#a3e635,#65a30d)"
      accentColor="linear-gradient(135deg,#a3e635,#65a30d)"
      stripRef={stripRef}
    >
      {loading
        ? [1, 2, 3, 4, 5].map((index) => <Skel key={index} w={158} h={224} tint="rgba(132,204,22,0.06)" />)
        : error
          ? <p className="fp-inline-error">{error}</p>
          : stores.map((store) => <MarketplaceStoreCard key={store.id} store={store} onNavigate={onNavigate} />)}
    </PipelineShell>
  );
};

const CommunitySuggestionCard = ({ community, currentUserId, onJoined }) => {
  const [joining, setJoining] = useState(false);
  const [joined, setJoined] = useState(false);
  const [error, setError] = useState("");
  const icon = typeof community.icon === "string" ? community.icon : "";
  const isImage = /^https?:\/\//i.test(icon);

  const handleJoin = async () => {
    if (!currentUserId || joining || joined) return;
    setJoining(true);
    setError("");
    try {
      await communityService.joinCommunity(community.id, currentUserId);
      setJoined(true);
      onJoined?.(community.id);
    } catch (joinError) {
      console.error("[Community] Could not join suggested community:", joinError);
      setError(joinError.message || "Could not join. Try again.");
    } finally {
      setJoining(false);
    }
  };

  return (
    <article className="fp-community-card">
      <div className="fp-community-avatar" style={{ background: community.banner_gradient || "linear-gradient(135deg,#365314,#166534)" }}>
        {isImage ? <img src={icon} alt="" loading="lazy" /> : <span>{icon || community.name?.slice(0, 1) || "C"}</span>}
      </div>
      <div className="fp-community-body">
        <strong title={community.name}>{community.name}</strong>
        <span>{Number(community.member_count || 0).toLocaleString()} members</span>
        <p>{community.description || "Meet people and join the conversation."}</p>
        <button type="button" onClick={handleJoin} disabled={joining || joined || !currentUserId}>
          {joining ? "Joining…" : joined ? "Joined" : "Join community"}
        </button>
        {error && <small role="alert">{error}</small>}
      </div>
    </article>
  );
};

export const CommunitiesPipeline = ({ currentUser }) => {
  const [communities, setCommunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const stripRef = useRef(null);
  const fetchedRef = useRef(false);
  const cacheKey = `${PIPELINE.COMMUNITIES}:${currentUser?.id}`;

  const handleJoined = useCallback((communityId) => {
    setCommunities((current) => current.filter((community) => community.id !== communityId));
    setCached(cacheKey, (getCached(cacheKey) || []).filter((community) => community.id !== communityId));
  }, [cacheKey]);

  useEffect(() => {
    if (!currentUser?.id || fetchedRef.current) {
      if (!currentUser?.id) setLoading(false);
      return undefined;
    }
    fetchedRef.current = true;
    let cancelled = false;
    const cached = getCached(cacheKey);
    if (cached) {
      setCommunities(cached);
      setLoading(false);
      return undefined;
    }

    Promise.all([
      communityService.fetchCommunities(currentUser.id),
      communityService.fetchUserCommunities(currentUser.id),
    ])
      .then(([available, memberships]) => {
        if (cancelled) return;
        const joinedIds = new Set((memberships || []).map((community) => String(community.id)));
        const suggestions = (available || [])
          .filter((community) => !community.is_private
            && String(community.owner_id) !== String(currentUser.id)
            && !joinedIds.has(String(community.id)))
          .sort((a, b) => Number(b.trending_score || b.member_count || 0) - Number(a.trending_score || a.member_count || 0))
          .slice(0, 12);
        setCached(cacheKey, suggestions);
        setCommunities(suggestions);
      })
      .catch((loadError) => {
        console.error("[Community] Could not load join suggestions:", loadError);
        if (!cancelled) {
          setError("Community suggestions are temporarily unavailable.");
          fetchedRef.current = false;
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [currentUser?.id]);

  const isEmpty = useDeferredEmpty(loading, communities.length);
  if (isEmpty && !error) return null;

  return (
    <PipelineShell
      Icon={Users}
      label="Communities to join"
      badge="COMMUNITY"
      badgeBg="linear-gradient(90deg,#22d3ee,#2563eb)"
      accentColor="linear-gradient(135deg,#22d3ee,#2563eb)"
      stripRef={stripRef}
    >
      {loading
        ? [1, 2, 3, 4].map((index) => <Skel key={index} w={148} h={218} tint="rgba(34,211,238,0.06)" />)
        : error
          ? <p className="fp-inline-error">{error}</p>
          : communities.map((community) => (
            <CommunitySuggestionCard key={community.id} community={community} currentUserId={currentUser?.id} onJoined={handleJoined} />
          ))}
    </PipelineShell>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
// FeedPipeline — dispatcher
// ═══════════════════════════════════════════════════════════════════════════════
export const FeedPipeline = ({ type, currentUser, onNavigate }) => {
  switch (type) {
    case PIPELINE.FOLLOWS:   return <FollowsPipeline  currentUser={currentUser} />;
    case PIPELINE.REELS:     return <ReelsPipeline    onNavigate={onNavigate} />;
    case PIPELINE.NEWS:      return <NewsPipeline />;
    case PIPELINE.MARKETPLACE: return <MarketplacePipeline onNavigate={onNavigate} />;
    case PIPELINE.COMMUNITIES: return <CommunitiesPipeline currentUser={currentUser} />;
    default:                 return null;
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// CSS
// ═══════════════════════════════════════════════════════════════════════════════
const FP_CSS = `
/* Shell */
.fp-shell{width:100%;background:rgba(255,255,255,0.018);border-top:1px solid rgba(255,255,255,0.05);border-bottom:1px solid rgba(255,255,255,0.05);margin:6px 0;overflow:hidden;}
.fp-hdr{display:flex;align-items:center;justify-content:space-between;padding:10px 14px 6px;}
.fp-hdr-l{display:flex;align-items:center;gap:8px;}
.fp-hdr-icon{width:26px;height:26px;border-radius:8px;background:rgba(255,255,255,0.055);border:1px solid rgba(255,255,255,0.08);display:flex;align-items:center;justify-content:center;color:#000;flex-shrink:0;}
.fp-hdr-label{font-size:calc((11.5px) + 1px);font-weight:800;color:rgba(255,255,255,0.5);letter-spacing:.05em;text-transform:uppercase;}
.fp-badge{font-size:calc((8.5px) + 1px);font-weight:900;letter-spacing:.07em;padding:2px 8px;border-radius:999px;color:#fff;}
.fp-hdr-r{display:flex;gap:4px;}
.fp-arr{width:24px;height:24px;border-radius:7px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.07);color:rgba(255,255,255,0.28);display:flex;align-items:center;justify-content:center;cursor:pointer;transition:all .15s;}
.fp-arr:hover{background:rgba(255,255,255,0.09);color:rgba(255,255,255,0.6);}
.fp-strip{display:flex;align-items:flex-start;gap:10px;padding:4px 14px 14px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;-webkit-overflow-scrolling:touch;}
.fp-strip::-webkit-scrollbar{display:none;}
@keyframes fpSkel{0%,100%{opacity:.7}50%{opacity:.3}}
.fp-skel{border-radius:14px;flex-shrink:0;scroll-snap-align:start;animation:fpSkel 1.5s ease-in-out infinite;}

/* Follow cards */
.fp-fc{width:148px;min-width:148px;display:flex;flex-direction:column;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);border-radius:14px;overflow:hidden;flex-shrink:0;scroll-snap-align:start;transition:border-color .2s,transform .2s;}
.fp-fc:hover{border-color:rgba(132,204,22,0.2);transform:translateY(-2px);}
.fp-fc-cover{position:relative;width:100%;height:120px;overflow:hidden;flex-shrink:0;}
.fp-fc-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;z-index:2;}
.fp-fc-initials{position:absolute;inset:0;width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:calc((32px) + 1px);font-weight:800;color:rgba(255,255,255,0.9);z-index:1;}
.fp-fc-tick{position:absolute;bottom:6px;right:6px;width:18px;height:18px;background:#3b82f6;border-radius:50%;border:2px solid #080808;display:flex;align-items:center;justify-content:center;font-size:calc((9px) + 1px);color:#fff;font-weight:900;z-index:3;}
.fp-fc-body{padding:10px 10px 12px;display:flex;flex-direction:column;gap:4px;}
.fp-fc-name{font-size:calc((12.5px) + 1px);font-weight:700;color:rgba(255,255,255,0.85);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.fp-fc-user{font-size:calc((10px) + 1px);color:rgba(255,255,255,0.3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.fp-fc-mutual{font-size:calc((10px) + 1px);color:rgba(132,204,22,0.65);font-weight:600;}
.fp-fc-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;padding:6px 0;border-radius:8px;font-size:calc((11px) + 1px);font-weight:700;cursor:pointer;font-family:inherit;background:rgba(132,204,22,0.12);border:1px solid rgba(132,204,22,0.28);color:#a3e635;width:100%;transition:all .18s;margin-top:4px;}
.fp-fc-btn:hover:not(:disabled){background:rgba(132,204,22,0.22);border-color:rgba(132,204,22,0.5);}
.fp-fc-btn--done{background:rgba(255,255,255,0.05);border-color:rgba(255,255,255,0.1);color:rgba(255,255,255,0.4);}
.fp-fc-btn:disabled{opacity:.6;cursor:default;}
@keyframes fpSpin{to{transform:rotate(360deg)}}
.fp-fc-spin{width:12px;height:12px;border:2px solid rgba(132,204,22,0.2);border-top-color:#84cc16;border-radius:50%;animation:fpSpin .7s linear infinite;}

/* Reel thumbs */
.fp-rt{width:118px;min-width:118px;display:flex;flex-direction:column;gap:6px;background:transparent;border:none;padding:0;cursor:pointer;text-align:left;scroll-snap-align:start;flex-shrink:0;-webkit-tap-highlight-color:transparent;transition:transform .18s;}
.fp-rt:hover{transform:scale(1.04);}
.fp-rt:active{transform:scale(0.97);}
/* [FIX-3] no background:#0a0a0a — gradient set inline */
.fp-rt-wrap{position:relative;width:118px;height:188px;border-radius:12px;overflow:hidden;border:1px solid rgba(255,255,255,0.07);}
.fp-rt:hover .fp-rt-wrap{border-color:rgba(168,85,247,0.3);}
.fp-rt-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;z-index:1;}
.fp-rt-cat-lbl{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font-size:calc((10px) + 1px);font-weight:800;color:rgba(255,255,255,0.7);text-align:center;letter-spacing:.04em;text-transform:uppercase;text-shadow:0 1px 4px rgba(0,0,0,0.8);pointer-events:none;padding:0 8px;z-index:2;}
.fp-rt-grad{position:absolute;inset:0;z-index:2;background:linear-gradient(to bottom,transparent 40%,rgba(0,0,0,0.82) 100%);pointer-events:none;}
.fp-rt-play{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:34px;height:34px;border-radius:50%;background:rgba(0,0,0,0.55);border:1.5px solid rgba(255,255,255,0.4);display:flex;align-items:center;justify-content:center;backdrop-filter:blur(6px);opacity:0;transition:opacity .2s;z-index:3;}
.fp-rt:hover .fp-rt-play{opacity:1;}
.fp-rt-views{position:absolute;bottom:6px;left:7px;font-size:calc((9px) + 1px);font-weight:700;color:rgba(255,255,255,0.7);text-shadow:0 1px 4px rgba(0,0,0,0.8);z-index:3;}
.fp-rt-dur{position:absolute;bottom:6px;right:7px;font-size:calc((9px) + 1px);font-weight:700;color:rgba(255,255,255,0.7);background:rgba(0,0,0,0.6);padding:1px 5px;border-radius:4px;z-index:3;}
.fp-rt-cap{font-size:calc((11px) + 1px);font-weight:700;color:rgba(255,255,255,0.62);line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;padding:0 2px;}

/* Marketplace store cards */
.fp-market-card{width:158px;min-width:158px;height:224px;display:flex;flex-direction:column;overflow:hidden;border:1px solid rgba(255,255,255,.09);border-radius:13px;background:#10140f;scroll-snap-align:start;flex-shrink:0;transition:transform .18s,border-color .18s;}
.fp-market-card:hover{transform:translateY(-2px);border-color:rgba(163,230,53,.38);}
.fp-market-image{position:relative;width:100%;height:112px;flex-shrink:0;padding:0;overflow:hidden;border:0;background:linear-gradient(135deg,#182716,#10150f);cursor:pointer;}
.fp-market-image img{width:100%;height:100%;object-fit:cover;display:block;}
.fp-market-placeholder{width:100%;height:100%;display:grid;place-items:center;background:radial-gradient(circle at 30% 20%,rgba(163,230,53,.18),transparent 50%),linear-gradient(135deg,#172315,#10150f);color:#c4f28e;font-size:34px;font-weight:900;}
.fp-market-category{position:absolute;left:7px;bottom:7px;max-width:calc(100% - 14px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:4px 7px;border-radius:12px;background:rgba(0,0,0,.62);color:#e5f7d1;font-size:8px;font-weight:800;text-transform:uppercase;letter-spacing:.06em;}
.fp-market-body{display:flex;flex:1;min-height:0;flex-direction:column;padding:8px 9px;}
.fp-market-body>strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#f1f5ed;font-size:11px;}
.fp-market-product{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:4px;color:#899382;font-size:9px;}
.fp-market-bottom{display:flex;align-items:center;justify-content:space-between;gap:4px;margin-top:auto;padding-top:7px;}
.fp-market-bottom>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#d4f4aa;font-size:10px;font-weight:800;}
.fp-market-bottom button{padding:5px 8px;border:1px solid rgba(163,230,53,.3);border-radius:7px;background:rgba(163,230,53,.1);color:#c8f89b;font:800 9px inherit;cursor:pointer;}
.fp-market-bottom button{font-family:inherit;font-size:9px;font-weight:800;}

/* Community suggestions */
.fp-community-card{width:148px;min-width:148px;height:218px;display:flex;flex-direction:column;overflow:hidden;border:1px solid rgba(255,255,255,.08);border-radius:13px;background:rgba(255,255,255,.03);scroll-snap-align:start;flex-shrink:0;}
.fp-community-avatar{height:66px;flex-shrink:0;display:grid;place-items:center;overflow:hidden;color:#e3f7cf;font-size:25px;font-weight:900;}
.fp-community-avatar img{width:100%;height:100%;object-fit:cover;}
.fp-community-body{display:flex;flex:1;flex-direction:column;padding:9px;}
.fp-community-body>strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#f1f5ed;font-size:11px;}
.fp-community-body>span{margin-top:3px;color:#79dcd7;font-size:9px;}
.fp-community-body>p{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin:6px 0;color:#8d9788;font-size:9px;line-height:1.4;}
.fp-community-body>button{margin-top:auto;padding:6px 4px;border:1px solid rgba(34,211,238,.25);border-radius:7px;background:rgba(34,211,238,.08);color:#8de8eb;font:800 9px inherit;cursor:pointer;}
.fp-community-body>button{font-family:inherit;font-size:9px;font-weight:800;}
.fp-community-body>button:disabled{opacity:.55;cursor:default;}
.fp-community-body>small{margin-top:4px;color:#fca5a5;font-size:8px;}
.fp-inline-error{align-self:center;margin:auto;padding:12px;color:#fca5a5;font-size:12px;}

@media(max-width:768px){
  .fp-strip{padding:4px 12px 12px;gap:9px;}
  .fp-hdr{padding:8px 12px 5px;}
  .fp-arr{display:none;}
  .fp-market-card{width:148px;min-width:148px;height:210px;}
  .fp-market-image{height:104px;}
}
`;