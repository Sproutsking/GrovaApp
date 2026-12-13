import { supabase } from "../config/supabase";

export const PROFILE_VIEW_DEDUP_WINDOW_MS = 10 * 60 * 1000;

const recentProfileViews = new Map();

export async function recordProfileViewOnce(viewerId, profileId) {
  if (!viewerId || !profileId || viewerId === profileId) {
    return { recorded: false };
  }

  const key = `${viewerId}:${profileId}`;
  const now = Date.now();
  for (const [entryKey, entry] of recentProfileViews) {
    if (!entry.promise && now - entry.recordedAt >= PROFILE_VIEW_DEDUP_WINDOW_MS) {
      recentProfileViews.delete(entryKey);
    }
  }

  const existing = recentProfileViews.get(key);
  if (existing?.promise) {
    await existing.promise;
    return { recorded: false };
  }
  if (existing && now - existing.recordedAt < PROFILE_VIEW_DEDUP_WINDOW_MS) {
    return { recorded: false };
  }

  const request = supabase.from("profile_views").insert({
    profile_id: profileId,
    viewer_id: viewerId,
  });
  recentProfileViews.set(key, { promise: request, recordedAt: now });

  try {
    const { error } = await request;
    if (error) throw error;
    recentProfileViews.set(key, { recordedAt: now });
    return { recorded: true };
  } catch (error) {
    if (recentProfileViews.get(key)?.promise === request) {
      recentProfileViews.delete(key);
    }
    throw error;
  }
}
