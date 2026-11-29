import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { decryptInstagramToken, refreshInstagramTokenIfNeeded } from "../_shared/instagram.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function providerJson(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.error) {
    throw new Error(body.error?.message || `Instagram returned HTTP ${response.status}.`);
  }
  return body;
}

function getPublicStatusMediaUrl(imageId: string, supabaseUrl: string) {
  if (/^https:\/\//i.test(imageId)) {
    const url = new URL(imageId);
    const base = new URL(supabaseUrl);
    if (url.origin !== base.origin || !url.pathname.includes("/storage/v1/object/public/status-media/")) {
      throw new Error("Instagram Stories can only use media stored in Xeevia’s status media library.");
    }
    return url.toString();
  }
  const base = new URL(supabaseUrl);
  return `${base.origin}/storage/v1/object/public/status-media/${imageId.split("/").map(encodeURIComponent).join("/")}`;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ error: "Instagram Story publishing is not configured on the server." }, 500);
  }

  try {
    const authHeader = req.headers.get("Authorization") || "";
    const bearer = authHeader.replace(/^Bearer\s+/i, "");
    if (!bearer) return json({ error: "Sign in before publishing an Instagram Story." }, 401);
    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${bearer}` } },
    });
    const { data: userData, error: authError } = await authClient.auth.getUser();
    if (authError || !userData.user) return json({ error: "Your session is invalid or expired. Sign in again." }, 401);

    const body = await req.json();
    const statusId = typeof body.statusId === "string" ? body.statusId : "";
    if (!statusId) return json({ error: "A saved Xeevia status ID is required." }, 400);

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const [{ data: status, error: statusError }, { data: connection, error: connectionError }] = await Promise.all([
      admin.from("status_updates").select("id,user_id,image_id,media_type,expires_at").eq("id", statusId).eq("user_id", userData.user.id).maybeSingle(),
      admin.from("connections").select("id,platform_user_id").eq("user_id", userData.user.id).eq("provider", "instagram").eq("auth_status", "active").maybeSingle(),
    ]);
    if (statusError) throw statusError;
    if (connectionError) throw connectionError;
    if (!status || !connection) return json({ error: "The status or linked Instagram account was not found." }, 404);
    if (!connection.platform_user_id) return json({ error: "Reconnect Instagram to refresh the Professional account identity." }, 409);
    if (!status.image_id) return json({ error: "Instagram Stories API publishing requires a photo or video. Text-only statuses remain available on Xeevia." }, 400);
    if (status.expires_at && Date.parse(status.expires_at) <= Date.now()) {
      return json({ error: "This Xeevia status has expired and cannot be published." }, 400);
    }

    const { data: tokenRow, error: tokenError } = await admin.from("tokens")
      .select("encrypted_token,expires_at,revoked")
      .eq("connection_id", connection.id)
      .eq("revoked", false)
      .maybeSingle();
    if (tokenError) throw tokenError;
    if (!tokenRow?.encrypted_token) return json({ error: "The Instagram credential is missing. Reconnect Instagram and try again." }, 409);
    let token = await decryptInstagramToken(tokenRow.encrypted_token);
    const tokenExpiresAt = tokenRow?.expires_at ? Date.parse(tokenRow.expires_at) : null;
    if (!token || tokenRow?.revoked || (tokenExpiresAt !== null && (!Number.isFinite(tokenExpiresAt) || tokenExpiresAt <= Date.now()))) {
      return json({ error: "The Instagram credential is missing or expired. Reconnect Instagram and try again." }, 409);
    }
    token = await refreshInstagramTokenIfNeeded(admin, connection.id, token, tokenRow?.expires_at || null);

    const mediaUrl = getPublicStatusMediaUrl(String(status.image_id), supabaseUrl);
    const isVideo = status.media_type === "video" || /\/video\/upload\//i.test(mediaUrl) || /\.(mp4|mov|webm|m4v)(?:$|\?)/i.test(mediaUrl);
    if (isVideo ? !/\.(mp4|mov)(?:$|\?)/i.test(mediaUrl) : !/\.(jpe?g)(?:$|\?)/i.test(mediaUrl)) {
      return json({ error: isVideo
        ? "Instagram Stories require an MP4 or MOV video."
        : "Instagram Stories API publishing accepts JPEG images only. Share this image manually or upload a JPEG." }, 400);
    }
    const mediaHead = await fetch(mediaUrl, { method: "HEAD" });
    if (!mediaHead.ok) throw new Error("Xeevia could not verify the saved media before publishing.");
    const mediaBytes = Number(mediaHead.headers.get("content-length") || 0);
    if (mediaBytes > (isVideo ? 100 : 8) * 1024 * 1024) {
      return json({ error: `Instagram Story media exceeds the ${isVideo ? "100" : "8"} MB platform limit.` }, 400);
    }
    const graphVersion = Deno.env.get("INSTAGRAM_GRAPH_VERSION") || "v27.0";
    const graphBase = `https://graph.instagram.com/${graphVersion}`;
    const containerPayload = new URLSearchParams({
      media_type: "STORIES",
      access_token: token,
      [isVideo ? "video_url" : "image_url"]: mediaUrl,
    });
    const container = await providerJson(await fetch(`${graphBase}/${encodeURIComponent(connection.platform_user_id)}/media`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: containerPayload,
    }));
    if (!container.id) throw new Error("Instagram did not create a Story media container.");

    if (isVideo) {
      let ready = false;
      for (let attempt = 0; attempt < 30; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const statusUrl = new URL(`${graphBase}/${encodeURIComponent(String(container.id))}`);
        statusUrl.search = new URLSearchParams({ fields: "status_code", access_token: token }).toString();
        const processing = await providerJson(await fetch(statusUrl));
        if (processing.status_code === "FINISHED") {
          ready = true;
          break;
        }
        if (processing.status_code === "ERROR" || processing.status_code === "EXPIRED") {
          throw new Error("Instagram could not process this video Story.");
        }
      }
      if (!ready) throw new Error("Instagram is still processing the video. Try publishing again shortly.");
    }

    const publishUrl = new URL(`${graphBase}/${encodeURIComponent(connection.platform_user_id)}/media_publish`);
    publishUrl.search = new URLSearchParams({ creation_id: String(container.id), access_token: token }).toString();
    const published = await providerJson(await fetch(publishUrl, { method: "POST" }));
    if (!published.id) throw new Error("Instagram returned no Story ID after publishing.");
    return json({ externalId: String(published.id) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Instagram Story publishing failed.";
    console.error("[publish-instagram-story]", message);
    return json({ error: message }, 502);
  }
});
