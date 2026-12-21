import { supabase } from "../config/supabase";
import { getCategoryAffinity } from "../discovery/discoveryPersonalizationModel";

export const HOME_FEED_MODEL = {
  LATEST: "latest",
  FRESH_MIX: "fresh_mix",
  INTEREST: "interest",
};

export const DEFAULT_HOME_FEED_MODEL = HOME_FEED_MODEL.FRESH_MIX;

export const HOME_FEED_MODELS = [
  {
    id: HOME_FEED_MODEL.LATEST,
    name: "Latest First",
    description: "Strict newest-first ordering. No personalization or resurfacing.",
    formula: "created_at descending; stable ID tie-breaker.",
  },
  {
    id: HOME_FEED_MODEL.FRESH_MIX,
    name: "Fresh Mix",
    description: "Keeps the newest content dominant while regularly resurfacing older items.",
    formula: "Seven newest items, then one item from the older quarter; repeat until every item is shown.",
  },
  {
    id: HOME_FEED_MODEL.INTEREST,
    name: "Interest, Not Popularity",
    description: "Uses the viewer's recent category interests without ranking by likes or views.",
    formula: "Newest day first; within each day, gently prefer categories the viewer engages with.",
  },
];

const VALID_MODELS = new Set(HOME_FEED_MODELS.map(({ id }) => id));
const MODEL_CACHE_MS = 60_000;
let cachedModel = DEFAULT_HOME_FEED_MODEL;
let cachedAt = 0;
const listeners = new Set();

function isValidModel(model) {
  return VALID_MODELS.has(model);
}

function getTimestamp(item) {
  const timestamp = item?.created_at ? new Date(item.created_at).getTime() : 0;
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function compareNewestFirst(a, b) {
  const timeDifference = getTimestamp(b) - getTimestamp(a);
  if (timeDifference !== 0) return timeDifference;
  return String(b.id).localeCompare(String(a.id));
}

function uniqueFeedItems(items) {
  const ids = new Set();
  return (Array.isArray(items) ? items : []).filter((item) => {
    if (!item?.id) return false;
    const key = `${item.type || "post"}:${item.id}`;
    if (ids.has(key)) return false;
    ids.add(key);
    return true;
  });
}

function rankFreshMix(items) {
  const freshCount = Math.ceil(items.length * 0.75);
  const fresh = items.slice(0, freshCount);
  const resurfaced = items.slice(freshCount);
  const result = [];
  let freshIndex = 0;
  let resurfacedIndex = 0;

  while (freshIndex < fresh.length || resurfacedIndex < resurfaced.length) {
    for (let slot = 0; slot < 7 && freshIndex < fresh.length; slot += 1) {
      result.push(fresh[freshIndex]);
      freshIndex += 1;
    }
    if (resurfacedIndex < resurfaced.length) {
      result.push(resurfaced[resurfacedIndex]);
      resurfacedIndex += 1;
    }
  }

  return result;
}

function rankByInterestWithinDay(items, categoryAffinity) {
  const days = new Map();
  items.forEach((item) => {
    const day = new Date(getTimestamp(item)).toISOString().slice(0, 10);
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(item);
  });

  return [...days.keys()]
    .sort((a, b) => b.localeCompare(a))
    .flatMap((day) => days.get(day).sort((a, b) => {
      const affinityA = Math.max(0, Math.min(1, Number(categoryAffinity(a.category)) || 0));
      const affinityB = Math.max(0, Math.min(1, Number(categoryAffinity(b.category)) || 0));
      return affinityB - affinityA || compareNewestFirst(a, b);
    }));
}

export function rankHomeFeedItems(items, model = DEFAULT_HOME_FEED_MODEL, categoryAffinity = getCategoryAffinity) {
  const newestFirst = uniqueFeedItems(items).sort(compareNewestFirst);
  if (!isValidModel(model) || model === HOME_FEED_MODEL.LATEST) return newestFirst;
  if (model === HOME_FEED_MODEL.INTEREST) {
    return rankByInterestWithinDay(newestFirst, categoryAffinity);
  }
  return rankFreshMix(newestFirst);
}

function notifyModelChange(model) {
  listeners.forEach((listener) => listener(model));
}

export function subscribeToHomeFeedModel(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function getActiveHomeFeedModel({ force = false } = {}) {
  if (!force && Date.now() - cachedAt < MODEL_CACHE_MS) return cachedModel;

  const { data, error } = await supabase.rpc("get_active_home_feed_model");
  if (error) throw error;
  if (!isValidModel(data)) {
    throw new Error("The server returned an unsupported home feed model.");
  }

  cachedModel = data;
  cachedAt = Date.now();
  notifyModelChange(cachedModel);
  return cachedModel;
}

export async function setActiveHomeFeedModel(model) {
  if (!isValidModel(model)) throw new Error("Choose a valid home feed model.");

  const { data, error } = await supabase.rpc("set_active_home_feed_model", {
    p_model: model,
  });
  if (error) throw error;
  if (data !== model) throw new Error("The server did not confirm the selected feed model.");

  cachedModel = model;
  cachedAt = Date.now();
  notifyModelChange(cachedModel);
  return cachedModel;
}

export default {
  HOME_FEED_MODEL,
  DEFAULT_HOME_FEED_MODEL,
  HOME_FEED_MODELS,
  rankHomeFeedItems,
  getActiveHomeFeedModel,
  setActiveHomeFeedModel,
  subscribeToHomeFeedModel,
};
