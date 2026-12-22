import { ListObjectsV2Command, S3Client } from "npm:@aws-sdk/client-s3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Content-Type": "application/json",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

function publicBaseUrl() {
  return (
    Deno.env.get("SOUND_LIBRARY_PUBLIC_URL") ||
    Deno.env.get("R2_PUBLIC_URL") ||
    Deno.env.get("REACT_APP_R2_PUBLIC_URL") ||
    ""
  ).replace(/\/$/, "");
}

function audioUrlForKey(key: string, base: string) {
  if (!base) return null;
  return `${base}/${key.split("/").map(encodeURIComponent).join("/")}`;
}

async function listR2AudioObjects() {
  const accountId = Deno.env.get("R2_ACCOUNT_ID");
  const accessKeyId = Deno.env.get("R2_ACCESS_KEY_ID");
  const secretAccessKey = Deno.env.get("R2_SECRET_ACCESS_KEY");
  const bucketName = Deno.env.get("R2_BUCKET_NAME");
  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
    return { configured: false, objects: [] };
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
      if (!key || key.endsWith("/") || !/\.(mp3|wav|ogg|m4a|aac|flac|jpe?g|png|webp|avif)$/i.test(key)) continue;
      objects.push({ key, size: object.Size || 0 });
    }
    continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (continuationToken);

  const artworkByStem = new Map<string, string>();
  for (const object of objects) {
    if (/\.(jpe?g|png|webp|avif)$/i.test(object.key)) {
      artworkByStem.set(object.key.replace(/\.[^.]+$/, "").toLowerCase(), object.key);
    }
  }

  const sounds = objects
    .filter((object) => /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(object.key))
    .map((object) => ({
      ...object,
      artworkKey: artworkByStem.get(object.key.replace(/\.[^.]+$/, "").toLowerCase()) || null,
    }));

  return { configured: true, objects: sounds };
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);

  const base = publicBaseUrl();
  let sounds: Array<Record<string, unknown>> = [];
  let r2Configured = false;
  let r2Error: string | null = null;
  try {
    const r2 = await listR2AudioObjects();
    r2Configured = r2.configured;
    sounds = r2.objects.map((object) => ({
      id: `r2:${object.key}`,
      name: object.key,
      url: audioUrlForKey(object.key, base),
      artworkUrl: object.artworkKey ? audioUrlForKey(object.artworkKey, base) : null,
      duration: null,
      size: object.size,
    }));
  } catch (error) {
    r2Error = error instanceof Error ? error.message : "R2 object listing failed.";
    console.error("[sound-library] R2 object listing failed:", r2Error);
  }

  return json({
    configured: Boolean(r2Configured && base && !r2Error),
    r2Configured,
    publicBaseConfigured: Boolean(base),
    r2Error,
    sounds,
  });
});
