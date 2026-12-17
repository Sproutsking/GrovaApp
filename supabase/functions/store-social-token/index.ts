import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { encryptSocialToken } from "../_shared/instagram.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json" },
});

async function providerJson(response: Response, provider: string) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.error) {
    const message = body.error?.message || body.message || `${provider} rejected the authorized account.`;
    throw new Error(String(message));
  }
  return body;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ error: "Secure social account storage is not configured on the server." }, 500);
  }

  try {
    const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!bearer) return json({ error: "Sign in before connecting a social account." }, 401);
    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${bearer}` } },
    });
    const { data: userData, error: authError } = await authClient.auth.getUser();
    if (authError || !userData.user) return json({ error: "Your session is invalid or expired. Sign in again." }, 401);

    const body = await req.json();
    const platform = body.platform === "twitter" ? "x" : body.platform;
    const accessToken = typeof body.accessToken === "string" ? body.accessToken.trim() : "";
    const refreshToken = typeof body.refreshToken === "string" ? body.refreshToken.trim() : "";
    if (!["x", "linkedin"].includes(platform)) return json({ error: "Only X and LinkedIn credentials use this storage endpoint." }, 400);
    if (!accessToken || accessToken.length > 8192 || refreshToken.length > 8192) {
      return json({ error: "The provider did not return valid publishing credentials." }, 400);
    }

    let platformUserId = "";
    if (platform === "x") {
      const profile = await providerJson(await fetch("https://api.x.com/2/users/me?user.fields=username", {
        headers: { Authorization: `Bearer ${accessToken}` },
      }), "X");
      platformUserId = String(profile.data?.username || "");
      if (!profile.data?.id || !platformUserId) throw new Error("X did not return the authorized account identity.");
    } else {
      const profile = await providerJson(await fetch("https://api.linkedin.com/v2/userinfo", {
        headers: { Authorization: `Bearer ${accessToken}` },
      }), "LinkedIn");
      platformUserId = String(profile.sub || "");
      if (!platformUserId) throw new Error("LinkedIn did not return the authorized account identity.");
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const { data: connection, error: connectionError } = await admin.from("connections").upsert({
      user_id: userData.user.id,
      provider: platform,
      platform_user_id: platformUserId,
      auth_status: "active",
      connected_via: "oauth_popup",
    }, { onConflict: "user_id,provider" }).select("id").single();
    if (connectionError) throw new Error(`The ${platform} account was authorized, but its connection could not be saved: ${connectionError.message}`);

    const encryptedToken = await encryptSocialToken(accessToken);
    const encryptedRefreshToken = refreshToken ? await encryptSocialToken(refreshToken) : null;
    const expiresIn = platform === "x"
      ? refreshToken ? 90 * 60 : 2 * 60 * 60
      : refreshToken ? 50 * 24 * 60 * 60 : 55 * 24 * 60 * 60;
    const { error: tokenError } = await admin.from("tokens").upsert({
      connection_id: connection.id,
      encrypted_token: encryptedToken,
      refresh_token: encryptedRefreshToken,
      expires_at: new Date(Date.now() + expiresIn * 1000).toISOString(),
      revoked: false,
      refresh_locked_until: null,
    }, { onConflict: "connection_id" });
    if (tokenError) throw new Error(`The ${platform} connection was saved, but its credential could not be securely stored: ${tokenError.message}`);

    return json({ connectionId: connection.id, platformUserId });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Social account authorization failed.";
    console.error("[store-social-token]", message);
    return json({ error: message }, 502);
  }
});
