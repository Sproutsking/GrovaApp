import { supabase } from "../config/supabase";

const VIEW_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const sessionSeen = new Map();

class ViewsService {
  constructor() {
    this.activeTrackers = new Map();
  }

  startTracking(contentType, contentId, userId, ownerId, options = {}) {
    const target = options.element;
    if (
      !userId
      || !contentId
      || userId === ownerId
      || !target
      || !["post", "reel", "story"].includes(contentType)
      || typeof IntersectionObserver !== "function"
    ) return () => {};

    const key = `${userId}:${contentType}:${contentId}`;
    if (Date.now() - (sessionSeen.get(key) || 0) < VIEW_COOLDOWN_MS) return () => {};

    const dwellMs = options.dwellMs ?? this._defaultDwell(contentType);
    let elapsedMs = 0;
    let visibleSince = null;
    let timer = null;
    let intersecting = false;
    let qualified = false;
    let finished = false;
    let observer;

    const clearTimer = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const stop = () => {
      pause();
      clearTimer();
      observer?.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      const trackers = this.activeTrackers.get(key);
      trackers?.delete(stop);
      if (trackers?.size === 0) this.activeTrackers.delete(key);
      if (qualified) finalize();
    };

    const finalize = async () => {
      if (finished || !qualified) return;
      finished = true;
      clearTimer();
      observer?.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      const trackers = this.activeTrackers.get(key);
      trackers?.delete(stop);
      if (trackers?.size === 0) this.activeTrackers.delete(key);
      try {
        const recorded = await this._recordView(
          contentType,
          contentId,
          Math.min(3600, Math.floor(elapsedMs / 1000)),
        );
        sessionSeen.set(key, Date.now());
        if (recorded) {
          options.onCounted?.();
        }
      } catch (error) {
        console.error("[Views] Qualified view could not be recorded:", error);
      }
    };

    const qualify = () => {
      timer = null;
      if (!intersecting || document.visibilityState === "hidden" || visibleSince === null) return;
      elapsedMs += performance.now() - visibleSince;
      visibleSince = performance.now();
      if (elapsedMs < dwellMs) {
        visibleSince = null;
        resume();
        return;
      }
      qualified = true;
    };

    const resume = () => {
      if (finished || visibleSince !== null || !intersecting || document.visibilityState === "hidden") return;
      visibleSince = performance.now();
      if (!qualified) timer = setTimeout(qualify, Math.max(0, dwellMs - elapsedMs));
    };

    const pause = () => {
      clearTimer();
      if (visibleSince !== null) {
        elapsedMs += performance.now() - visibleSince;
        visibleSince = null;
      }
      if (qualified) finalize();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") pause();
      else resume();
    };

    observer = new IntersectionObserver(([entry]) => {
      intersecting = Boolean(entry?.isIntersecting && entry.intersectionRatio >= 0.15);
      if (intersecting) resume();
      else pause();
    }, { threshold: [0, 0.15] });

    const trackers = this.activeTrackers.get(key) || new Set();
    trackers.add(stop);
    this.activeTrackers.set(key, trackers);
    observer.observe(target);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return stop;
  }

  _cancel(key) {
    this.activeTrackers.get(key)?.forEach((stop) => stop());
  }

  _defaultDwell(contentType) {
    return { post: 5000, reel: 5000, story: 4000 }[contentType] ?? 5000;
  }

  async _recordView(contentType, contentId, dwellSeconds) {
    const { data, error } = await supabase.rpc("record_qualified_content_view", {
      p_content_type: contentType,
      p_content_id: contentId,
      p_dwell_seconds: dwellSeconds,
    });
    if (error) throw error;
    return data === true;
  }

  resetSession() {
    sessionSeen.clear();
    this.activeTrackers.forEach((trackers) => trackers.forEach((stop) => stop()));
    this.activeTrackers.clear();
  }
}

const viewsService = new ViewsService();
export default viewsService;
