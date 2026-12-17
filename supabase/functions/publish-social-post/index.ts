import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  decryptSocialToken,
  refreshInstagramTokenIfNeeded,
  refreshSocialOAuthTokenIfNeeded,
} from "../_shared/instagram.ts";

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const graphVersion = Deno.env.get("META_GRAPH_VERSION") || "v27.0";
const linkedInVersion = Deno.env.get("LINKEDIN_VERSION") || "202611";
const supportedPlatforms = new Set(["x", "facebook", "instagram", "linkedin"]);
const maxVideoBytes = 100 * 1024 * 1024;
const maxImageBytes = 10 * 1024 * 1024;
const maxXImageBytes = 5 * 1024 * 1024;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json" },
});

class ProviderResponseError extends Error {
  status: number;
  code: number | null;

  constructor(message: string, status: number, code: number | null = null) {
    super(message);
    this.name = "ProviderResponseError";
    this.status = status;
    this.code = code;
  }
}

async function readProviderResponse(response: Response) {
  const text = await response.text();
  let body: Record<string, unknown> = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = {};
  }
  if (!response.ok) {
    const providerError = body.error as Record<string, unknown> | undefined;
    throw new ProviderResponseError(
      String(providerError?.message || body.message || `Provider returned HTTP ${response.status}`),
      response.status,
      Number.isFinite(Number(providerError?.code)) ? Number(providerError?.code) : null,
    );
  }
  return body;
}

async function markConnectionRequiresReconnect(admin: SupabaseClient<any>, connectionId: string) {
  const { error: tokenError } = await admin.from("tokens")
    .update({ revoked: true })
    .eq("connection_id", connectionId);
  if (tokenError) throw new Error(`The provider rejected the credential, but Xeevia could not update its status: ${tokenError.message}`);
  const { error: connectionError } = await admin.from("connections")
    .update({ auth_status: "expired" })
    .eq("id", connectionId);
  if (connectionError) throw new Error(`The provider rejected the credential, but Xeevia could not update the linked account status: ${connectionError.message}`);
}

function postText(post: Record<string, unknown>) {
  return String(post.content || post.card_caption || post.caption || "").trim();
}

function mediaUrl(value: unknown): string {
  const rawUrl = typeof value === "string"
    ? value
    : value && typeof value === "object"
      ? String((value as Record<string, unknown>).url || (value as Record<string, unknown>).secure_url || "")
      : "";
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("Media must have a valid public URL.");
  }
  const allowedHosts = new Set([
    new URL(supabaseUrl).hostname.toLowerCase(),
    "res.cloudinary.com",
    ...(Deno.env.get("MEDIA_ALLOWED_HOSTS") || "").split(",").map((host) => host.trim().toLowerCase()).filter(Boolean),
  ]);
  if (url.protocol !== "https:" || url.username || url.password || !allowedHosts.has(url.hostname.toLowerCase())) {
    throw new Error("Media must be hosted on Xeevia's trusted HTTPS storage before distribution.");
  }
  return url.toString();
}

function imageUrls(post: Record<string, unknown>) {
  const metadata = Array.isArray(post.image_metadata) ? post.image_metadata : [];
  return metadata.map((item) => mediaUrl(item));
}

function videoAssets(post: Record<string, unknown>) {
  const metadata = Array.isArray(post.video_metadata)
    ? post.video_metadata
    : post.video_metadata && typeof post.video_metadata === "object"
      ? [post.video_metadata]
      : [];
  return metadata.map((item) => {
    const url = mediaUrl(item);
    const details = item && typeof item === "object" ? item as Record<string, unknown> : {};
    return { url, format: String(details.format || details.mime_type || "").toLowerCase() };
  });
}

function sleep(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function downloadMedia(url: string, maximumBytes: number) {
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`Could not retrieve media from Xeevia storage (HTTP ${response.status}).`);
  const declaredLength = Number(response.headers.get("content-length") || 0);
  if (!declaredLength) throw new Error("Media storage did not provide a verifiable file size.");
  if (declaredLength > maximumBytes) throw new Error("Media exceeds the publishing size limit.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.byteLength) throw new Error("Media file is empty.");
  if (bytes.byteLength > maximumBytes) throw new Error("Media exceeds the publishing size limit.");
  return { bytes, contentType: (response.headers.get("content-type") || "").split(";")[0].toLowerCase() };
}

function isMp4(asset: { url: string; format: string }, contentType: string) {
  return asset.format === "mp4" || asset.format === "video/mp4" || contentType === "video/mp4"
    || new URL(asset.url).pathname.toLowerCase().endsWith(".mp4");
}

async function readXMediaResponse(response: Response) {
  try {
    return await readProviderResponse(response);
  } catch (error) {
    if (response.status === 403) {
      const code = error instanceof ProviderResponseError ? error.code : null;
      throw new ProviderResponseError(
        "X denied the media upload. Reconnect X and grant the media permission, then retry.",
        response.status,
        code,
      );
    }
    throw error;
  }
}

async function uploadXImage(token: string, url: string) {
  const { bytes, contentType } = await downloadMedia(url, maxXImageBytes);
  if (!contentType.startsWith("image/")) throw new Error("X image publishing requires a supported image file.");
  const form = new FormData();
  form.append("media", new Blob([bytes], { type: contentType }), "xeevia-image");
  const body = await readXMediaResponse(await fetch("https://api.x.com/2/media/upload", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  }));
  const id = (body.data as Record<string, unknown> | undefined)?.id || body.media_id;
  if (!id) throw new Error("X accepted no media ID in its image upload response.");
  return String(id);
}

async function uploadXVideo(token: string, asset: { url: string; format: string }) {
  const { bytes, contentType } = await downloadMedia(asset.url, maxVideoBytes);
  if (!isMp4(asset, contentType)) throw new Error("X video publishing currently requires an MP4 video.");
  const initialized = await readXMediaResponse(await fetch("https://api.x.com/2/media/upload/initialize", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ media_type: "video/mp4", total_bytes: bytes.byteLength, media_category: "tweet_video" }),
  }));
  const mediaId = (initialized.data as Record<string, unknown> | undefined)?.id || initialized.media_id;
  if (!mediaId) throw new Error("X did not initialize a video upload.");
  const chunkSize = 5 * 1024 * 1024;
  for (let offset = 0, segmentIndex = 0; offset < bytes.byteLength; offset += chunkSize, segmentIndex += 1) {
    const form = new FormData();
    form.append("media", new Blob([bytes.slice(offset, Math.min(offset + chunkSize, bytes.byteLength))], { type: "video/mp4" }), "video.mp4");
    const appendUrl = new URL(`https://api.x.com/2/media/upload/${encodeURIComponent(String(mediaId))}/append`);
    appendUrl.searchParams.set("segment_index", String(segmentIndex));
    await readXMediaResponse(await fetch(appendUrl, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    }));
  }
  const finalized = await readXMediaResponse(await fetch(
    `https://api.x.com/2/media/upload/${encodeURIComponent(String(mediaId))}/finalize`,
    { method: "POST", headers: { Authorization: `Bearer ${token}` } },
  ));
  let processing = (finalized.data as Record<string, unknown> | undefined)?.processing_info as Record<string, unknown> | undefined;
  for (let attempt = 0; processing && attempt < 30; attempt += 1) {
    const state = String(processing.state || "").toLowerCase();
    if (state === "succeeded") return String(mediaId);
    if (state === "failed") throw new Error(String(processing.error || "X could not process this video."));
    await sleep(Math.min(Number(processing.check_after_secs || 2), 5) * 1000);
    const statusUrl = new URL("https://api.x.com/2/media/upload");
    statusUrl.searchParams.set("media_id", String(mediaId));
    const status = await readXMediaResponse(await fetch(statusUrl, { headers: { Authorization: `Bearer ${token}` } }));
    processing = (status.data as Record<string, unknown> | undefined)?.processing_info as Record<string, unknown> | undefined;
  }
  if (processing) throw new Error("X video processing did not finish in time. Retry distribution later.");
  return String(mediaId);
}

function validateXPost(post: Record<string, unknown>) {
  const text = postText(post);
  if (!text) throw new Error("X distribution currently requires text; media-only posts are not supported yet.");
  const images = imageUrls(post);
  const videos = videoAssets(post);
  if (images.length > 4 || videos.length > 1 || (images.length && videos.length)) {
    throw new Error("X supports up to four images or one video per post; mixed image/video posts are not supported.");
  }
  return text;
}

async function publishX(token: string, post: Record<string, unknown>) {
  const text = validateXPost(post);
  const images = imageUrls(post);
  const videos = videoAssets(post);
  const mediaIds = videos.length
    ? [await uploadXVideo(token, videos[0])]
    : await Promise.all(images.map((url) => uploadXImage(token, url)));
  const body = await readProviderResponse(await fetch("https://api.x.com/2/tweets", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ text, ...(mediaIds.length ? { media: { media_ids: mediaIds } } : {}) }),
  }));
  const id = (body.data as Record<string, unknown> | undefined)?.id;
  if (!id) throw new Error("X accepted no post ID in its response.");
  return String(id);
}

async function getFacebookPages(token: string) {
  const query = new URLSearchParams({
    fields: "id,name,access_token,instagram_business_account",
    access_token: token,
  });
  const body = await readProviderResponse(await fetch(`https://graph.facebook.com/${graphVersion}/me/accounts?${query}`));
  return Array.isArray(body.data) ? body.data as Record<string, unknown>[] : [];
}

function chooseTarget<T extends Record<string, unknown>>(
  targets: T[],
  linkedTargetId: string | null,
  label: string,
): T {
  const exact = linkedTargetId ? targets.find((target) => String(target.id) === linkedTargetId) : null;
  if (exact) return exact;
  if (targets.length === 1) return targets[0];
  if (!targets.length) throw new Error(`No authorized ${label} was found. Reconnect with the required publishing permissions.`);
  throw new Error(`More than one ${label} is authorized. Link a specific ${label} before publishing.`);
}

async function publishFacebook(token: string, platformUserId: string | null, post: Record<string, unknown>, contentType: string) {
  const pages = await getFacebookPages(token);
  const page = chooseTarget(pages, platformUserId, "Facebook Page");
  if (!page.access_token || !page.id) throw new Error("The selected Facebook Page did not return a publishing token.");
  const text = postText(post);
  const images = imageUrls(post);
  const videos = videoAssets(post);
  if (images.length > 1 || videos.length > 1 || (images.length && videos.length)) {
    throw new Error("Facebook supports text, one image, or one video per post; multi-image and mixed-media posts are not supported.");
  }
  if (videos.length) {
    if (!text) throw new Error("Facebook requires a caption for video publishing.");
    if (contentType === "reel") {
      const start = await readProviderResponse(await fetch(`https://graph.facebook.com/${graphVersion}/${page.id}/video_reels`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ upload_phase: "start", access_token: String(page.access_token) }),
      }));
      if (!start.video_id) throw new Error("Facebook did not initialize the Reel upload.");
      const { url } = videos[0];
      await readProviderResponse(await fetch(`https://rupload.facebook.com/video-upload/${encodeURIComponent(String(start.video_id))}`, {
        method: "POST",
        headers: { Authorization: `OAuth ${String(page.access_token)}`, file_url: url },
      }));
      const finish = await readProviderResponse(await fetch(`https://graph.facebook.com/${graphVersion}/${page.id}/video_reels`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          access_token: String(page.access_token),
          video_id: String(start.video_id),
          upload_phase: "finish",
          video_state: "PUBLISHED",
          description: text,
        }),
      }));
      if (finish.success !== true) throw new Error("Facebook did not confirm Reel publishing.");
      return String(start.video_id);
    }
    const payload = new URLSearchParams({
      access_token: String(page.access_token),
      file_url: videos[0].url,
      description: text,
    });
    const result = await readProviderResponse(await fetch(`https://graph-video.facebook.com/${graphVersion}/${page.id}/videos`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: payload,
    }));
    if (!result.id) throw new Error("Facebook accepted no video ID in its response.");
    return String(result.id);
  }
  const payload = new URLSearchParams({ access_token: String(page.access_token) });
  let endpoint = `https://graph.facebook.com/${graphVersion}/${page.id}/feed`;
  if (images.length === 1) {
    endpoint = `https://graph.facebook.com/${graphVersion}/${page.id}/photos`;
    payload.set("url", images[0]);
    payload.set("caption", text);
  } else {
    if (!text) throw new Error("Facebook requires post text or an image.");
    payload.set("message", text);
  }
  const result = await readProviderResponse(await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: payload,
  }));
  if (!result.id) throw new Error("Facebook accepted no post ID in its response.");
  return String(result.id);
}

async function publishInstagram(token: string, platformUserId: string | null, post: Record<string, unknown>) {
  if (!platformUserId) throw new Error("Reconnect Instagram to refresh the Professional account identity.");
  const images = imageUrls(post);
  const videos = videoAssets(post);
  if ((images.length && videos.length) || images.length > 1 || videos.length > 1 || (!images.length && !videos.length)) {
    throw new Error("Instagram supports one image or one video per post; text-only, multi-image, and mixed-media posts are not supported.");
  }

  const containerPayload = new URLSearchParams({ caption: postText(post), access_token: token });
  if (videos.length) {
    containerPayload.set("media_type", "REELS");
    containerPayload.set("video_url", videos[0].url);
  } else {
    containerPayload.set("image_url", images[0]);
  }
  const instagramVersion = Deno.env.get("INSTAGRAM_GRAPH_VERSION") || "v27.0";
  const graphBase = `https://graph.instagram.com/${instagramVersion}`;
  const container = await readProviderResponse(await fetch(
    `${graphBase}/${encodeURIComponent(platformUserId)}/media`,
    { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: containerPayload },
  ));
  if (!container.id) throw new Error("Instagram did not create a media container.");

  if (videos.length) {
    let statusCode = "";
    for (let attempt = 0; attempt < 30; attempt += 1) {
      await sleep(2000);
      const statusQuery = new URLSearchParams({ fields: "status_code", access_token: token });
      const status = await readProviderResponse(await fetch(
        `${graphBase}/${encodeURIComponent(String(container.id))}?${statusQuery}`,
      ));
      statusCode = String(status.status_code || "").toUpperCase();
      if (statusCode === "FINISHED") break;
      if (statusCode === "ERROR" || statusCode === "EXPIRED") {
        throw new Error(`Instagram could not process this video (container status: ${statusCode}).`);
      }
    }
    if (statusCode !== "FINISHED") throw new Error("Instagram video processing did not finish in time. Retry distribution later.");
  }

  const publishPayload = new URLSearchParams({ creation_id: String(container.id), access_token: token });
  const published = await readProviderResponse(await fetch(
    `${graphBase}/${encodeURIComponent(platformUserId)}/media_publish`,
    { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: publishPayload },
  ));
  if (!published.id) throw new Error("Instagram accepted no post ID in its response.");
  return String(published.id);
}

async function publishLinkedIn(token: string, platformUserId: string | null, post: Record<string, unknown>) {
  const commentary = postText(post);
  if (!commentary) throw new Error("LinkedIn distribution currently requires text; media-only posts are not supported yet.");
  if (!platformUserId) throw new Error("Reconnect LinkedIn to refresh the publishing identity.");
  const author = platformUserId.startsWith("urn:") ? platformUserId : `urn:li:person:${platformUserId}`;
  const images = imageUrls(post);
  const videos = videoAssets(post);
  if (images.length > 1 || videos.length > 1 || (images.length && videos.length)) {
    throw new Error("LinkedIn supports one image or one video per post; multi-image and mixed-media posts are not supported.");
  }
  let media: Record<string, unknown> | null = null;
  if (images.length || videos.length) {
    const asset = images.length ? images[0] : videos[0].url;
    const { bytes, contentType } = await downloadMedia(asset, images.length ? maxImageBytes : maxVideoBytes);
    if (videos.length && !isMp4(videos[0], contentType)) {
      throw new Error("LinkedIn video publishing currently requires an MP4 video.");
    }
    if (images.length && !contentType.startsWith("image/")) throw new Error("LinkedIn image publishing requires an image file.");
    if (images.length) {
      const initialized = await readProviderResponse(await fetch("https://api.linkedin.com/rest/images?action=initializeUpload", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "LinkedIn-Version": linkedInVersion,
          "X-Restli-Protocol-Version": "2.0.0",
        },
        body: JSON.stringify({ initializeUploadRequest: { owner: author } }),
      }));
      const value = initialized.value as Record<string, unknown> | undefined;
      if (!value?.uploadUrl || !value?.image) throw new Error("LinkedIn did not initialize an image upload.");
      await readProviderResponse(await fetch(String(value.uploadUrl), {
        method: "PUT",
        headers: { "Content-Type": contentType },
        body: bytes,
      }));
      media = { title: "Xeevia post", id: String(value.image) };
    } else {
      const initialized = await readProviderResponse(await fetch("https://api.linkedin.com/rest/videos?action=initializeUpload", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "LinkedIn-Version": linkedInVersion,
          "X-Restli-Protocol-Version": "2.0.0",
        },
        body: JSON.stringify({
          initializeUploadRequest: {
            owner: author,
            fileSizeBytes: bytes.byteLength,
          },
        }),
      }));
      const value = initialized.value as Record<string, unknown> | undefined;
      const instructions = Array.isArray(value?.uploadInstructions) ? value.uploadInstructions as Record<string, unknown>[] : [];
      if (!value?.video || !value.uploadToken || !instructions.length) {
        throw new Error("LinkedIn did not return valid video upload instructions.");
      }
      const uploadedPartIds: string[] = [];
      for (const instruction of instructions) {
        const firstByte = Number(instruction.firstByte);
        const lastByte = Number(instruction.lastByte);
        const uploadUrl = String(instruction.uploadUrl || "");
        if (!Number.isInteger(firstByte) || !Number.isInteger(lastByte) || firstByte < 0 || lastByte < firstByte || lastByte >= bytes.byteLength || !uploadUrl) {
          throw new Error("LinkedIn returned invalid video upload instructions.");
        }
        const uploaded = await fetch(uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": "application/octet-stream" },
          body: bytes.slice(firstByte, lastByte + 1),
        });
        if (!uploaded.ok) await readProviderResponse(uploaded);
        const etag = uploaded.headers.get("etag");
        if (!etag) throw new Error("LinkedIn video upload returned no part identifier.");
        uploadedPartIds.push(etag.replace(/^"|"$/g, ""));
      }
      await readProviderResponse(await fetch("https://api.linkedin.com/rest/videos?action=finalizeUpload", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "LinkedIn-Version": linkedInVersion,
          "X-Restli-Protocol-Version": "2.0.0",
        },
        body: JSON.stringify({
          finalizeUploadRequest: {
            video: String(value.video),
            uploadToken: String(value.uploadToken),
            uploadedPartIds,
          },
        }),
      }));
      let videoStatus = "";
      for (let attempt = 0; attempt < 30; attempt += 1) {
        const status = await readProviderResponse(await fetch(
          `https://api.linkedin.com/rest/videos/${encodeURIComponent(String(value.video))}?fields=status,processingFailureReason`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
              "LinkedIn-Version": linkedInVersion,
              "X-Restli-Protocol-Version": "2.0.0",
            },
          },
        ));
        videoStatus = String(status.status || "").toUpperCase();
        if (videoStatus === "AVAILABLE") break;
        if (videoStatus === "PROCESSING_FAILED") {
          throw new Error(String(status.processingFailureReason || "LinkedIn could not process this video."));
        }
        await sleep(2000);
      }
      if (videoStatus !== "AVAILABLE") throw new Error("LinkedIn video processing did not finish in time. Retry distribution later.");
      media = { title: "Xeevia video", id: String(value.video) };
    }
  }
  const response = await fetch("https://api.linkedin.com/rest/posts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "LinkedIn-Version": linkedInVersion,
      "X-Restli-Protocol-Version": "2.0.0",
    },
    body: JSON.stringify({
      author,
      commentary,
      visibility: "PUBLIC",
      distribution: {
        feedDistribution: "MAIN_FEED",
        targetEntities: [],
        thirdPartyDistributionChannels: [],
      },
      lifecycleState: "PUBLISHED",
      isReshareDisabledByAuthor: false,
      ...(media ? { content: { media } } : {}),
    }),
  });
  const id = response.headers.get("x-restli-id");
  await readProviderResponse(response);
  if (!id) throw new Error("LinkedIn accepted no post ID in its response.");
  return id;
}

async function loadSource(admin: SupabaseClient<any>, userId: string, contentType: string, contentId: string) {
  if (contentType === "post") {
    const { data, error } = await admin.from("posts").select("*").eq("id", contentId).eq("user_id", userId).is("deleted_at", null).maybeSingle();
    if (error) throw error;
    if (!data) throw new Error("The post was not found or does not belong to the signed-in user.");
    return data as Record<string, unknown>;
  }
  const tableByType: Record<string, string> = { reel: "reels", story: "stories" };
  const table = tableByType[contentType];
  if (!table) throw new Error(`Unsupported content type: ${contentType}`);
  const { data, error } = await admin.from(table).select("*").eq("id", contentId).eq("user_id", userId).maybeSingle();
  if (error) throw error;
  const source = data as Record<string, unknown> | null;
  if (!source) throw new Error(`The ${contentType} was not found or does not belong to the signed-in user.`);
  if (contentType === "reel") {
    const videoMetadata = source.video_metadata as Record<string, unknown> | null;
    return {
      ...source,
      content: String(source.caption || ""),
      image_metadata: [],
      video_metadata: videoMetadata?.url ? [videoMetadata] : [],
    };
  }
  const coverImageMetadata = source.cover_image_metadata as Record<string, unknown> | null;
  return {
    ...source,
    content: [source.title, source.preview].filter(Boolean).join("\n\n"),
    image_metadata: coverImageMetadata?.url ? [coverImageMetadata] : [],
    video_metadata: [],
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  if (!supabaseUrl || !serviceRoleKey || !anonKey) return json({ error: "The publishing function is not configured." }, 500);

  try {
    const authorization = req.headers.get("Authorization") || "";
    const accessToken = authorization.replace(/^Bearer\s+/i, "");
    if (!accessToken) return json({ error: "Sign in before distributing content." }, 401);
    const authClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: `Bearer ${accessToken}` } } });
    const { data: userData, error: authError } = await authClient.auth.getUser();
    if (authError || !userData.user) return json({ error: "Your session is invalid or expired. Sign in again." }, 401);

    const body = await req.json();
    const contentType = String(body.contentType || "post");
    const contentId = String(body.contentId || "");
    const platform = String(body.platform || "");
    if (!contentId || !supportedPlatforms.has(platform)) return json({ error: "A content ID and supported platform are required." }, 400);

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const post = await loadSource(admin, userData.user.id, contentType, contentId);
    const providerFallbacks: Record<string, string[]> = {
      x: ["twitter"],
      linkedin: ["linkedin_oidc"],
    };
    let { data: connection, error: connectionError } = await admin
      .from("connections")
      .select("id,platform_user_id,auth_status")
      .eq("user_id", userData.user.id)
      .eq("provider", platform)
      .eq("auth_status", "active")
      .maybeSingle();
    if (connectionError) throw connectionError;
    if (!connection && providerFallbacks[platform]?.length) {
      const fallback = await admin
        .from("connections")
        .select("id,platform_user_id,auth_status")
        .eq("user_id", userData.user.id)
        .in("provider", providerFallbacks[platform])
        .eq("auth_status", "active")
        .limit(1)
        .maybeSingle();
      connection = fallback.data;
      connectionError = fallback.error;
      if (connectionError) throw connectionError;
    }
    if (!connection) return json({ error: `No active ${platform} publishing connection was found. Reconnect the platform and try again.` }, 409);

    const { data: tokenRow, error: tokenError } = await admin
      .from("tokens")
      .select("encrypted_token,refresh_token,expires_at,revoked")
      .eq("connection_id", connection.id)
      .eq("revoked", false)
      .maybeSingle();
    if (tokenError) throw tokenError;
    let token = tokenRow?.encrypted_token ? await decryptSocialToken(tokenRow.encrypted_token) : "";
    const expiresAt = tokenRow?.expires_at ? Date.parse(tokenRow.expires_at) : null;
    let refreshToken = tokenRow?.refresh_token ? await decryptSocialToken(tokenRow.refresh_token) : null;
    if (!token || tokenRow?.revoked) {
      return json({ error: `The ${platform} publishing credential is missing or expired. Reconnect the platform with publishing permissions.` }, 409);
    }
    if (platform === "instagram") {
      if (tokenRow?.expires_at && (expiresAt === null || !Number.isFinite(expiresAt) || expiresAt <= Date.now())) {
        await markConnectionRequiresReconnect(admin, connection.id);
        return json({ error: "The Instagram credential is expired. Reconnect Instagram and try again." }, 409);
      }
      try {
        token = await refreshInstagramTokenIfNeeded(admin, connection.id, token, tokenRow?.expires_at || null);
      } catch (error) {
        if (error instanceof Error && /Instagram (?:credential is expired|credential has no recorded expiry|could not refresh|refreshed without returning)/i.test(error.message)) {
          await markConnectionRequiresReconnect(admin, connection.id);
        }
        throw error;
      }
    } else if (platform === "facebook" && tokenRow?.expires_at
      && (expiresAt === null || !Number.isFinite(expiresAt) || expiresAt <= Date.now())) {
      await markConnectionRequiresReconnect(admin, connection.id);
      return json({ error: "The Facebook credential is expired. Reconnect Facebook and try again." }, 409);
    } else if (platform === "x" || platform === "linkedin") {
      if (tokenRow?.expires_at && (!Number.isFinite(expiresAt) || (expiresAt as number) <= Date.now()) && !refreshToken) {
        await markConnectionRequiresReconnect(admin, connection.id);
        return json({ error: `The ${platform} authorization expired. Reconnect the account to continue publishing.` }, 409);
      }
      try {
        const refreshed = await refreshSocialOAuthTokenIfNeeded(
          admin,
          connection.id,
          platform,
          token,
          refreshToken,
          tokenRow?.expires_at || null,
        );
        token = refreshed.accessToken;
        refreshToken = refreshed.refreshToken;
      } catch (error) {
        if (error instanceof Error && /authorization (?:was )?revoked or expired|cannot be refreshed|invalid expiry|without returning a credential expiry/i.test(error.message)) {
          await markConnectionRequiresReconnect(admin, connection.id);
        }
        throw error;
      }
    }

    let externalId: string;
    const publishWithRefresh = async (publish: () => Promise<string>) => {
      try {
        return await publish();
      } catch (error) {
        const credentialRejected = error instanceof ProviderResponseError
          && (error.status === 401 || error.code === 190);
        if (!credentialRejected) throw error;
        if ((platform !== "x" && platform !== "linkedin") || !refreshToken) {
          await markConnectionRequiresReconnect(admin, connection.id);
          throw error;
        }
        try {
          const refreshed = await refreshSocialOAuthTokenIfNeeded(
            admin,
            connection.id,
            platform,
            token,
            refreshToken,
            tokenRow?.expires_at || null,
            true,
          );
          token = refreshed.accessToken;
          refreshToken = refreshed.refreshToken;
        } catch (refreshError) {
          if (refreshError instanceof Error && /authorization (?:was )?revoked or expired|cannot be refreshed|invalid expiry|without returning a credential expiry/i.test(refreshError.message)) {
            await markConnectionRequiresReconnect(admin, connection.id);
          }
          throw error;
        }
        try {
          return await publish();
        } catch (retryError) {
          if (retryError instanceof ProviderResponseError
            && (retryError.status === 401 || retryError.code === 190)) {
            await markConnectionRequiresReconnect(admin, connection.id);
          }
          throw retryError;
        }
      }
    };

    if (platform === "x") {
      const requestId = crypto.randomUUID();

      const text = validateXPost(post);
      const { data: quote, error: quoteError } = await admin.rpc("get_x_publish_quote", { p_text: text });
      if (quoteError) throw new Error(`Could not calculate the X publishing fee: ${quoteError.message}`);
      const feeEp = Number(quote?.feeEp);
      if (!Number.isInteger(feeEp) || feeEp < 1) throw new Error("The X publishing fee could not be calculated.");

      const { data: reservation, error: reservationError } = await admin.rpc("reserve_x_publish_ep", {
        p_request_id: requestId,
        p_user_id: userData.user.id,
        p_content_type: contentType,
        p_content_id: contentId,
        p_text: text,
      });
      if (reservationError) throw new Error(`Could not reserve EP for X publishing: ${reservationError.message}`);
      if (!reservation?.success) {
        return json({
          error: reservation?.error || "X publishing could not be funded.",
          required: reservation?.required ?? feeEp,
          balance: reservation?.balance,
        }, 402);
      }
      if (reservation.status === "charged" && reservation.externalId) {
        return json({
          externalId: reservation.externalId,
          feeEp: reservation.feeEp,
          billingStatus: "charged",
          replayed: true,
        });
      }
      if (reservation.status === "refunded") {
        return json({ error: "This X publish attempt was refunded. Start a new attempt to retry." }, 409);
      }
      if (reservation.replayed || reservation.status === "unknown") {
        return json({
          error: `X may already have accepted this post. Check the X account before retrying. Support reference: ${requestId}.`,
          deliveryStatus: "unknown",
          requestId,
          feeEp: reservation.feeEp ?? feeEp,
          billingStatus: reservation.status,
        }, 202);
      }

      try {
        externalId = await publishWithRefresh(() => publishX(token, post));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const definitelyRejected = error instanceof ProviderResponseError
          && error.status >= 400 && error.status < 500;
        const outcome = definitelyRejected ? "refunded" : "unknown";
        const { data: settlement, error: settlementError } = await admin.rpc("settle_x_publish_ep", {
          p_request_id: requestId,
          p_outcome: outcome,
        });

        if (definitelyRejected && (settlementError || !settlement?.success)) {
          return json({
            error: `${message} EP refund failed; contact support with request ID ${requestId}.`,
            feeEp,
            billingStatus: "refund_pending",
          }, 502);
        }
        if (definitelyRejected) {
          const status = error instanceof ProviderResponseError ? error.status : 502;
          return json({ error: message, feeEp, billingStatus: "refunded" }, status);
        }

        console.error("[publish-social-post] X delivery outcome is uncertain", { requestId, settlementError });
        return json({
          error: `X did not confirm the response. The post may have been accepted; check X before retrying. Support reference: ${requestId}.`,
          deliveryStatus: "unknown",
          requestId,
          feeEp,
          billingStatus: settlementError || !settlement?.success ? "settlement_pending" : "unknown",
        }, 202);
      }

      const { data: settlement, error: settlementError } = await admin.rpc("settle_x_publish_ep", {
        p_request_id: requestId,
        p_outcome: "charged",
        p_external_post_id: externalId,
      });
      const billingStatus = settlementError || !settlement?.success ? "settlement_pending" : "charged";
      if (billingStatus === "settlement_pending") {
        console.error("[publish-social-post] X post published but billing settlement is pending", {
          requestId,
          settlementError: settlementError?.message || settlement?.error,
        });
      }
      return json({ externalId, feeEp, billingStatus, requestId });
    } else {
      const publish = () => {
        if (platform === "facebook") return publishFacebook(token, connection.platform_user_id, post, contentType);
        if (platform === "instagram") return publishInstagram(token, connection.platform_user_id, post);
        return publishLinkedIn(token, connection.platform_user_id, post);
      };
      externalId = await publishWithRefresh(publish);
    }
    return json({ externalId });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[publish-social-post]", message);
    return json({ error: message }, 502);
  }
});
