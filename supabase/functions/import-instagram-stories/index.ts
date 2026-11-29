import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const MAX_STORY_BYTES = 100 * 1024 * 1024;
const MAX_STORIES_PER_IMPORT = 30;
const STATUS_LIMITS: Record<string, number> = { free: 5, silver: 10, gold: 18, diamond: 30 };

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function decodeStoredToken(value: unknown): string {
  if (typeof value !== "string" || !value) return "";
  const bytea = value.match(/^\\x([0-9a-f]+)$/i);
  if (!bytea) return value;
  return new TextDecoder().decode(new Uint8Array(bytea[1].match(/.{2}/g)?.map((part) => parseInt(part, 16)) || []));
}

async function providerJson(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.error) throw new Error(body.error?.message || `Instagram returned HTTP ${response.status}.`);
  return body;
}

function isInstagramMediaUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (
      /(^|\.)cdninstagram\.com$/i.test(url.hostname)
      || /(^|\.)fbcdn\.net$/i.test(url.hostname)
    );
  } catch {
    return false;
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ error: "Instagram Story import is not configured on the server." }, 500);
  }

  try {
    const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!bearer) return json({ error: "Sign in before importing Instagram Stories." }, 401);
    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${bearer}` } },
    });
    const { data: userData, error: authError } = await authClient.auth.getUser();
    if (authError || !userData.user) return json({ error: "Your session is invalid or expired. Sign in again." }, 401);

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const [{ data: boost, error: boostError }, { count: activeCount, error: countError }] = await Promise.all([
      admin.from("profile_boosts").select("boost_tier").eq("user_id", userData.user.id).eq("status", "active")
        .order("created_at", { ascending: false }).limit(1).maybeSingle(),
      admin.from("status_updates").select("id", { count: "exact", head: true })
        .eq("user_id", userData.user.id).gt("expires_at", new Date().toISOString()),
    ]);
    if (boostError) throw boostError;
    if (countError) throw countError;
    const tier = boost?.boost_tier || "free";
    const remainingSlots = (STATUS_LIMITS[tier] || STATUS_LIMITS.free) - (activeCount || 0);
    if (remainingSlots <= 0) return json({ error: "Your Xeevia status limit is full. Delete an active status or upgrade before importing." }, 409);

    const [{ data: instagramConnection, error: instagramConnectionError }, { data: facebookConnection, error: facebookConnectionError }] = await Promise.all([
      admin.from("connections").select("platform_user_id").eq("user_id", userData.user.id)
        .eq("provider", "instagram").eq("auth_status", "active").maybeSingle(),
      admin.from("connections").select("id").eq("user_id", userData.user.id)
        .eq("provider", "facebook").eq("auth_status", "active").maybeSingle(),
    ]);
    if (instagramConnectionError) throw instagramConnectionError;
    if (facebookConnectionError) throw facebookConnectionError;
    if (!instagramConnection?.platform_user_id) return json({ error: "Connect an Instagram Professional account first." }, 409);
    if (!facebookConnection) {
      return json({ error: "To import your own Instagram Stories, also connect Facebook and authorize Instagram access. Your Professional account must be linked to a Facebook Page." }, 409);
    }

    const { data: tokenRow, error: tokenError } = await admin.from("tokens")
      .select("encrypted_token,expires_at,revoked")
      .eq("connection_id", facebookConnection.id)
      .eq("revoked", false)
      .maybeSingle();
    if (tokenError) throw tokenError;
    const token = decodeStoredToken(tokenRow?.encrypted_token);
    const tokenExpiresAt = tokenRow?.expires_at ? Date.parse(tokenRow.expires_at) : null;
    if (!token || tokenRow?.revoked || (tokenExpiresAt !== null && (!Number.isFinite(tokenExpiresAt) || tokenExpiresAt <= Date.now()))) {
      return json({ error: "The Instagram credential is missing or expired. Reconnect Instagram and try again." }, 409);
    }

    const graphVersion = Deno.env.get("INSTAGRAM_GRAPH_VERSION") || "v27.0";
    const pagesUrl = new URL(`https://graph.facebook.com/${graphVersion}/me/accounts`);
    pagesUrl.search = new URLSearchParams({
      fields: "id,instagram_business_account{id}",
      access_token: token,
    }).toString();
    const pagesResponse = await providerJson(await fetch(pagesUrl));
    const hasLinkedPage = Array.isArray(pagesResponse.data) && pagesResponse.data.some((page: Record<string, unknown>) => {
      const instagramAccount = page.instagram_business_account as Record<string, unknown> | undefined;
      return String(instagramAccount?.id || "") === String(instagramConnection.platform_user_id);
    });
    if (!hasLinkedPage) {
      return json({ error: "The linked Instagram Professional account is not attached to a Facebook Page accessible to this Facebook account." }, 409);
    }

    const storyUrl = new URL(`https://graph.facebook.com/${graphVersion}/${encodeURIComponent(instagramConnection.platform_user_id)}/stories`);
    storyUrl.search = new URLSearchParams({ fields: "id,media_type,media_url,timestamp", access_token: token }).toString();
    const storyResponse = await providerJson(await fetch(storyUrl));
    const stories = Array.isArray(storyResponse.data) ? storyResponse.data.slice(0, MAX_STORIES_PER_IMPORT) : [];
    const errors: string[] = [];
    let imported = 0;
    let skipped = 0;

    for (const story of stories) {
      const storyId = typeof story.id === "string" ? story.id : "";
      const isVideo = story.media_type === "VIDEO";
      if (!storyId || !["IMAGE", "VIDEO"].includes(story.media_type) || !isInstagramMediaUrl(story.media_url)) {
        skipped += 1;
        continue;
      }

      const path = `${userData.user.id}/instagram-import/${encodeURIComponent(storyId)}.${isVideo ? "mp4" : "jpg"}`;
      const { data: duplicate, error: duplicateError } = await admin.from("status_updates")
        .select("id")
        .eq("user_id", userData.user.id)
        .eq("image_id", path)
        .limit(1)
        .maybeSingle();
      if (duplicateError) throw duplicateError;
      if (duplicate) {
        skipped += 1;
        continue;
      }
      if (imported >= remainingSlots) break;

      try {
        const mediaResponse = await fetch(story.media_url, { redirect: "error" });
        if (!mediaResponse.ok) throw new Error(`Instagram media returned HTTP ${mediaResponse.status}.`);
        if (!isInstagramMediaUrl(mediaResponse.url)) throw new Error("Instagram returned a media URL outside its trusted media domains.");
        const contentLength = Number(mediaResponse.headers.get("content-length") || 0);
        if (contentLength > MAX_STORY_BYTES) throw new Error("The Story media exceeds Xeevia’s 100 MB import limit.");
        const blob = await mediaResponse.blob();
        if (blob.size > MAX_STORY_BYTES) throw new Error("The Story media exceeds Xeevia’s 100 MB import limit.");

        const contentType = blob.type || (isVideo ? "video/mp4" : "image/jpeg");
        if (isVideo ? !/^video\/(mp4|quicktime)$/i.test(contentType) : !/^image\/jpeg$/i.test(contentType)) {
          throw new Error("This Story uses a media format that Xeevia cannot import.");
        }
        const { error: uploadError } = await admin.storage.from("status-media").upload(path, blob, {
          contentType,
          cacheControl: "86400",
          upsert: false,
        });
        if (uploadError && !/already exists|duplicate/i.test(uploadError.message)) throw uploadError;
        const uploadedHere = !uploadError;

        const now = new Date();
        const row = {
          user_id: userData.user.id,
          text: null,
          bg: null,
          text_color: "#ffffff",
          duration_h: 24,
          expires_at: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
          views: 0,
          likes: 0,
          image_id: path,
          media_type: isVideo ? "video" : "image",
        };
        let { error: insertError } = await admin.from("status_updates").insert(row);
        if (insertError && /media_type|schema cache|does not exist/i.test(insertError.message)) {
          const { media_type: _mediaType, ...baseRow } = row;
          ({ error: insertError } = await admin.from("status_updates").insert(baseRow));
        }
        if (insertError) {
          if (uploadedHere) await admin.storage.from("status-media").remove([path]);
          throw insertError;
        }
        imported += 1;
      } catch (error) {
        errors.push(`${storyId}: ${error instanceof Error ? error.message : "Import failed."}`);
      }
    }

    return json({ imported, skipped, errors });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Instagram Story import failed.";
    console.error("[import-instagram-stories]", message);
    return json({ error: message }, 502);
  }
});
