import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { encryptSocialToken } from "../_shared/instagram.ts";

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
    const message = body.error?.message || body.error_description || `Instagram returned HTTP ${response.status}.`;
    throw new Error(message);
  }
  return body;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const appId = Deno.env.get("INSTAGRAM_APP_ID") || "";
  const appSecret = Deno.env.get("INSTAGRAM_APP_SECRET") || "";
  const allowedRedirectUri = Deno.env.get("INSTAGRAM_REDIRECT_URI") || "";
  if (!supabaseUrl || !anonKey || !serviceRoleKey || !appId || !appSecret || !allowedRedirectUri) {
    return json({ error: "Instagram Business Login is not configured on the server." }, 500);
  }

  try {
    const authorization = req.headers.get("Authorization") || "";
    const accessToken = authorization.replace(/^Bearer\s+/i, "");
    if (!accessToken) return json({ error: "Sign in before connecting Instagram." }, 401);

    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const { data: userData, error: authError } = await authClient.auth.getUser();
    if (authError || !userData.user) return json({ error: "Your session is invalid or expired. Sign in again." }, 401);

    const body = await req.json();
    const code = typeof body.code === "string" ? body.code.trim() : "";
    const redirectUri = typeof body.redirectUri === "string" ? body.redirectUri : "";
    if (!code || code.length > 4096) return json({ error: "A valid Instagram authorization code is required." }, 400);
    if (redirectUri !== allowedRedirectUri) return json({ error: "The Instagram redirect URI does not match the configured callback." }, 400);

    const codeBody = new URLSearchParams({
      client_id: appId,
      client_secret: appSecret,
      grant_type: "authorization_code",
      redirect_uri: allowedRedirectUri,
      code,
    });
    const shortToken = await providerJson(await fetch("https://api.instagram.com/oauth/access_token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: codeBody,
    }));
    if (typeof shortToken.access_token !== "string" || !shortToken.access_token) {
      throw new Error("Instagram did not return an access token.");
    }

    const longTokenUrl = new URL("https://graph.instagram.com/access_token");
    longTokenUrl.search = new URLSearchParams({
      grant_type: "ig_exchange_token",
      client_secret: appSecret,
      access_token: shortToken.access_token,
    }).toString();
    const longToken = await providerJson(await fetch(longTokenUrl));
    if (typeof longToken.access_token !== "string" || !longToken.access_token) {
      throw new Error("Instagram did not return a long-lived access token.");
    }

    const profileUrl = new URL("https://graph.instagram.com/me");
    profileUrl.search = new URLSearchParams({
      fields: "user_id,username",
      access_token: longToken.access_token,
    }).toString();
    const profile = await providerJson(await fetch(profileUrl));
    const platformUserId = String(profile.user_id || profile.id || longToken.user_id || shortToken.user_id || "");
    if (!platformUserId) throw new Error("Instagram did not return the authorized account ID.");

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const { data: connection, error: connectionError } = await admin.from("connections").upsert({
      user_id: userData.user.id,
      provider: "instagram",
      platform_user_id: platformUserId,
      auth_status: "active",
      connected_via: "instagram_business_login",
    }, { onConflict: "user_id,provider" }).select("id").single();
    if (connectionError) throw new Error(`Instagram authorized, but Xeevia could not save the account connection: ${connectionError.message}`);

    const expiresIn = Number(longToken.expires_in);
    if (!Number.isFinite(expiresIn) || expiresIn <= 0) {
      throw new Error("Instagram did not return a usable credential expiry. Reconnect and try again.");
    }
    const encryptedToken = await encryptSocialToken(longToken.access_token);
    const { error: tokenError } = await admin.from("tokens").upsert({
      connection_id: connection.id,
      encrypted_token: encryptedToken,
      refresh_token: null,
      expires_at: new Date(Date.now() + expiresIn * 1000).toISOString(),
      revoked: false,
      refresh_locked_until: null,
    }, { onConflict: "connection_id" });
    if (tokenError) throw new Error(`Instagram authorized, but Xeevia could not securely save the account credential: ${tokenError.message}`);

    return json({
      connectionId: connection.id,
      platformUserId,
      expiresIn,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Instagram authorization failed.";
    console.error("[instagram-oauth-exchange]", message);
    return json({ error: message }, 502);
  }
});
