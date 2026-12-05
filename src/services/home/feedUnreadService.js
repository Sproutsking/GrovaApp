const MAX_KNOWN_ITEMS = 1200;

const memoryState = new Map();
const SECTION_ITEM_TYPES = {
  feed: new Set(["post", "reel"]),
  stories: new Set(["story"]),
  news: new Set(["news", "video"]),
  culture: new Set(["post", "reel", "story"]),
};

function getStorageKey(userId, section) {
  return `xeevia-feed-unread:v1:${userId}:${section}`;
}

function filterSectionKeys(section, keys = []) {
  const allowedTypes = SECTION_ITEM_TYPES[section];
  if (!allowedTypes) return keys;
  return keys.filter((key) => {
    if (typeof key !== "string") return false;
    return allowedTypes.has(key.slice(0, key.indexOf(":")));
  });
}

function readState(userId, section) {
  const key = getStorageKey(userId, section);
  try {
    const stored = JSON.parse(localStorage.getItem(key) || "null");
    if (stored && Array.isArray(stored.knownIds) && Array.isArray(stored.unreadIds)) {
      return {
        ...stored,
        knownIds: filterSectionKeys(section, stored.knownIds),
        unreadIds: filterSectionKeys(section, stored.unreadIds),
      };
    }
  } catch {}
  return memoryState.get(key) || {
    initialized: false,
    knownIds: [],
    unreadIds: [],
    watermark: 0,
  };
}

function writeState(userId, section, state) {
  const key = getStorageKey(userId, section);
  memoryState.set(key, state);
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {}
}

export function getFeedItemKey(item) {
  const id = item?.id || item?.videoId || item?.video_id || item?.url_hash;
  if (!id) return null;
  const type = item?.type || item?._type || (item?.videoId || item?.video_id ? "video" : "post");
  return `${type}:${id}`;
}

function getItemTimestamp(item) {
  const value = item?.created_at || item?.published_at || item?.publishedAt || item?.timestamp;
  const timestamp = value ? new Date(value).getTime() : 0;
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function getSectionItemKey(section, item) {
  const allowedTypes = SECTION_ITEM_TYPES[section];
  const type = item?.type || item?._type || (item?.videoId || item?.video_id ? "video" : "post");
  if (allowedTypes && !allowedTypes.has(type)) return null;
  return getFeedItemKey(item);
}

class FeedUnreadService {
  observeItems(userId, section, items = []) {
    if (!userId || !section) return 0;
    const contentItems = items.filter((item) => getSectionItemKey(section, item));
    const state = readState(userId, section);
    if (!state.initialized && contentItems.length === 0) return 0;
    const known = new Set(state.knownIds);
    const unread = new Set(state.unreadIds);

    if (!state.initialized) {
      for (const item of contentItems) {
        const key = getSectionItemKey(section, item);
        if (key) known.add(key);
      }
      state.initialized = true;
    } else {
      const previousWatermark = state.watermark || 0;
      let newestTimestamp = previousWatermark;
      for (const item of contentItems) {
        const key = getSectionItemKey(section, item);
        if (!key) continue;
        const timestamp = getItemTimestamp(item);
        if (!known.has(key) && timestamp > previousWatermark) unread.add(key);
        known.add(key);
        newestTimestamp = Math.max(newestTimestamp, timestamp);
      }
      state.watermark = newestTimestamp;
    }

    const newestItems = Array.from(known).slice(-MAX_KNOWN_ITEMS);
    const boundedUnread = Array.from(unread).slice(-MAX_KNOWN_ITEMS);
    state.knownIds = newestItems;
    state.unreadIds = boundedUnread;
    if (!state.watermark) {
      state.watermark = Math.max(0, ...contentItems.map(getItemTimestamp));
    }
    writeState(userId, section, state);
    return state.unreadIds.length;
  }

  markSeen(userId, section, itemKey) {
    if (!userId || !section || !itemKey) return 0;
    const state = readState(userId, section);
    state.knownIds = Array.from(new Set([...state.knownIds, itemKey])).slice(-MAX_KNOWN_ITEMS);
    state.unreadIds = state.unreadIds.filter((key) => key !== itemKey);
    writeState(userId, section, state);
    return state.unreadIds.length;
  }
}

const feedUnreadService = new FeedUnreadService();
export default feedUnreadService;
