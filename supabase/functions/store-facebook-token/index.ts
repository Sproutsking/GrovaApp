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
    throw new Error(body.error?.message || `Facebook returned HTTP ${response.status}.`);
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
    return json({ error: "Secure Facebook account storage is not configured on the server." }, 500);
  }

  try {
    const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!bearer) return json({ error: "Sign in before connecting Facebook." }, 401);
    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${bearer}` } },
    });
    const { data: userData, error: authError } = await authClient.auth.getUser();
    if (authError || !userData.user) return json({ error: "Your session is invalid or expired. Sign in again." }, 401);

    const body = await req.json();
    const accessToken = typeof body.accessToken === "string" ? body.accessToken.trim() : "";
    const pageId = typeof body.pageId === "string" ? body.pageId.trim() : "";
    if (!accessToken || accessToken.length > 8192 || !/^\d{5,32}$/.test(pageId)) {
      return json({ error: "A valid Facebook access token and selected Page are required." }, 400);
    }

    const appId = Deno.env.get("META_APP_ID") || "";
    const appSecret = Deno.env.get("META_APP_SECRET") || "";
    if (!appId || !appSecret) {
      return json({ error: "Facebook long-lived token exchange is not configured. Set META_APP_ID and META_APP_SECRET on the server." }, 500);
    }
    const exchangeUrl = new URL("https://graph.facebook.com/v27.0/oauth/access_token");
    exchangeUrl.search = new URLSearchParams({
      grant_type: "fb_exchange_token",
      client_id: appId,
      client_secret: appSecret,
      fb_exchange_token: accessToken,
    }).toString();
    const exchanged = await providerJson(await fetch(exchangeUrl));
    const longLivedToken = typeof exchanged.access_token === "string" ? exchanged.access_token : "";
    const expiresIn = Number(exchanged.expires_in);
    if (!longLivedToken || !Number.isFinite(expiresIn) || expiresIn <= 0) {
      throw new Error("Facebook did not return a usable long-lived account credential.");
    }

    const pageUrl = new URL("https://graph.facebook.com/v27.0/me/accounts");
    pageUrl.search = new URLSearchParams({
      fields: "id,name,instagram_business_account{id}",
      access_token: longLivedToken,
    }).toString();
    const pageResult = await providerJson(await fetch(pageUrl));
    const page = Array.isArray(pageResult.data)
      ? pageResult.data.find((item: Record<string, unknown>) => String(item.id) === pageId)
      : null;
    if (!page) return json({ error: "The selected Facebook Page is not accessible to the authorized Facebook account." }, 403);

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const { data: connection, error: connectionError } = await admin.from("connections").upsert({
      user_id: userData.user.id,
      provider: "facebook",
      platform_user_id: pageId,
      auth_status: "active",
      connected_via: "facebook_secure_oauth",
    }, { onConflict: "user_id,provider" }).select("id").single();
    if (connectionError) throw new Error(`Facebook authorized, but Xeevia could not save the account connection: ${connectionError.message}`);

    const encryptedToken = await encryptSocialToken(longLivedToken);
    const { error: tokenError } = await admin.from("tokens").upsert({
      connection_id: connection.id,
      encrypted_token: encryptedToken,
      refresh_token: null,
      expires_at: new Date(Date.now() + expiresIn * 1000).toISOString(),
      revoked: false,
      refresh_locked_until: null,
    }, { onConflict: "connection_id" });
    if (tokenError) throw new Error(`Facebook authorized, but Xeevia could not securely save the account credential: ${tokenError.message}`);

    return json({ connectionId: connection.id, platformUserId: pageId });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Facebook authorization failed.";
    console.error("[store-facebook-token]", message);
    return json({ error: message }, 502);
  }
});
