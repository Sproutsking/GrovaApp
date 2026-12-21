import { ListObjectsV2Command, S3Client } from "npm:@aws-sdk/client-s3";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Content-Type": "application/json",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

function publicBaseUrl() {
  return (
    Deno.env.get("SOUND_LIBRARY_PUBLIC_URL") ||
    Deno.env.get("R2_PUBLIC_URL") ||
    Deno.env.get("REACT_APP_R2_PUBLIC_URL") ||
    ""
  ).replace(/\/$/, "");
}

function resolveUrl(row: Record<string, unknown>, base: string) {
  const direct = [row.audio_url, row.file_url, row.public_url, row.url, row.sound_url]
    .find((value) => typeof value === "string" && /^https?:\/\//i.test(value));
  if (typeof direct === "string") return direct;
  const path = [
    row.storage_path,
    row.audio_url,
    row.file_url,
    row.public_url,
    row.url,
    row.sound_url,
  ].find((value) => typeof value === "string" && value.trim() && !/^https?:\/\//i.test(value.trim()));
  const assetPath = typeof path === "string" ? path.trim() : typeof row.name === "string" ? row.name.trim() : "";
  if (!assetPath) return null;
  if (base) {
    const filename = /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(assetPath) ? assetPath : `${assetPath}.mp3`;
    return `${base}/${filename.split("/").map(encodeURIComponent).join("/")}`;
  }
  if (assetPath) {
    const { data } = supabase.storage.from("sounds").getPublicUrl(assetPath);
    return data.publicUrl || null;
  }
  return null;
}

function audioUrlForKey(key: string, base: string) {
  if (!base) return null;
  return `${base}/${key.split("/").map(encodeURIComponent).join("/")}`;
}

function getObjectKeys(row: Record<string, unknown>) {
  return [row.storage_path, row.audio_url, row.file_url, row.public_url, row.url, row.sound_url, row.name]
    .filter((value): value is string => typeof value === "string" && Boolean(value.trim()))
    .map((value) => value.trim().replace(/^https?:\/\/[^/]+\//i, ""));
}

function keyMatchesCatalogRow(key: string, row: Record<string, unknown>) {
  return getObjectKeys(row).some((candidate) => {
    const unencoded = candidate.split("/").map((part) => {
      try {
        return decodeURIComponent(part);
      } catch {
        return part;
      }
    }).join("/");
    const withoutExtension = unencoded.replace(/\.(mp3|wav|ogg|m4a|aac|flac)$/i, "");
    const keyWithoutExtension = key.replace(/\.(mp3|wav|ogg|m4a|aac|flac)$/i, "");
    return unencoded === key || withoutExtension === key || unencoded === keyWithoutExtension;
  });
}

async function listR2AudioObjects() {
  const accountId = Deno.env.get("R2_ACCOUNT_ID");
  const accessKeyId = Deno.env.get("R2_ACCESS_KEY_ID");
  const secretAccessKey = Deno.env.get("R2_SECRET_ACCESS_KEY");
  const bucketName = Deno.env.get("R2_BUCKET_NAME");
  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
    return { configured: false, objects: [], error: null };
  }

  const client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
  });

  const objects: Array<{ key: string; size: number }> = [];
  let continuationToken: string | undefined;
  do {
    const page = await client.send(new ListObjectsV2Command({
      Bucket: bucketName,
      ContinuationToken: continuationToken,
      MaxKeys: 1000,
    }));
    for (const object of page.Contents || []) {
      const key = object.Key?.trim();
      if (!key || key.endsWith("/") || !/\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(key)) continue;
      objects.push({ key, size: object.Size || 0 });
    }
    continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (continuationToken);

  return { configured: true, objects, error: null };
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);

  const { data, error } = await supabase
    .from("sounds")
    .select("*")
    .order("total_uses", { ascending: false })
    .limit(300);
  if (error) return json({ error: error.message }, 500);

  const base = publicBaseUrl();
  const catalogRows = (data || []).filter((row) => row.name);
  const sounds: Array<Record<string, unknown>> = catalogRows.map((row) => ({
    id: row.id || row.name,
    name: row.name,
    url: resolveUrl(row, base),
    uses: row.total_uses || 0,
    category: row.category || "all",
    trending: Boolean(row.is_trending),
    duration: row.duration || null,
  }));

  let r2Configured = false;
  let r2Error: string | null = null;
  try {
    const r2 = await listR2AudioObjects();
    r2Configured = r2.configured;
    for (const object of r2.objects) {
      if (catalogRows.some((row) => keyMatchesCatalogRow(object.key, row))) continue;
      sounds.push({
        id: `r2:${object.key}`,
        name: object.key,
        url: audioUrlForKey(object.key, base),
        uses: 0,
        category: "all",
        trending: false,
        duration: null,
        size: object.size,
      });
    }
  } catch (error) {
    r2Error = error instanceof Error ? error.message : "R2 object listing failed.";
    console.error("[sound-library] R2 object listing failed:", r2Error);
  }

  return json({
    configured: Boolean(base || sounds.some((sound) => sound.url)),
    r2Configured,
    publicBaseConfigured: Boolean(base),
    r2Error,
    sounds,
  });
});
