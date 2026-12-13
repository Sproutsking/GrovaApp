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

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const xClientId = Deno.env.get("X_OAUTH_CLIENT_ID") || "";
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ error: "Secure X connection storage is not configured on the server." }, 500);
  }
  if (!xClientId) return json({ error: "X credential renewal is not configured on the server." }, 500);

  try {
    const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!bearer) return json({ error: "Sign in before connecting X." }, 401);
    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${bearer}` } },
    });
    const { data: userData, error: authError } = await authClient.auth.getUser();
    if (authError || !userData.user) return json({ error: "Your session is invalid or expired. Sign in again." }, 401);

    const body = await req.json();
    const accessToken = typeof body.accessToken === "string" ? body.accessToken.trim() : "";
    const refreshToken = typeof body.refreshToken === "string" ? body.refreshToken.trim() : "";
    if (!accessToken || accessToken.length > 8192) {
      return json({ error: "X did not return a valid access credential." }, 400);
    }
    if (!refreshToken || refreshToken.length > 8192) {
      return json({ error: "X did not issue a renewable credential. Confirm offline.access is enabled, then reconnect X." }, 400);
    }

    const profileResponse = await fetch("https://api.x.com/2/users/me?user.fields=username", {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    const profile = await profileResponse.json().catch(() => ({}));
    if (!profileResponse.ok || !profile.data?.id) {
      return json({ error: "X could not verify the authorized account. Reconnect X and approve the requested account access." }, 403);
    }

    const [encryptedAccessToken, encryptedRefreshToken] = await Promise.all([
      encryptSocialToken(accessToken),
      encryptSocialToken(refreshToken),
    ]);
    const admin = createClient(supabaseUrl, serviceRoleKey);
    const { data: connection, error: connectionError } = await admin.from("connections").upsert({
      user_id: userData.user.id,
      provider: "x",
      platform_user_id: String(profile.data.username || profile.data.id),
      auth_status: "active",
      connected_via: "x_secure_oauth",
    }, { onConflict: "user_id,provider" }).select("id").single();
    if (connectionError) {
      throw new Error(`X was authorized, but Xeevia could not save the connection: ${connectionError.message}`);
    }

    const { error: tokenError } = await admin.from("tokens").upsert({
      connection_id: connection.id,
      encrypted_token: encryptedAccessToken,
      refresh_token: encryptedRefreshToken,
      expires_at: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
      revoked: false,
    }, { onConflict: "connection_id" });
    if (tokenError) {
      const { error: statusError } = await admin.from("connections")
        .update({ auth_status: "expired" })
        .eq("id", connection.id);
      if (statusError) {
        throw new Error(`X was authorized, but credential storage failed and the connection could not be disabled: ${tokenError.message}; ${statusError.message}`);
      }
      throw new Error(`X was authorized, but Xeevia could not securely save the renewable credential: ${tokenError.message}`);
    }

    return json({
      connectionId: connection.id,
      platformUserId: String(profile.data.username || profile.data.id),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "X connection could not be securely saved.";
    console.error("[store-x-connection]", message);
    return json({ error: message }, 502);
  }
});
