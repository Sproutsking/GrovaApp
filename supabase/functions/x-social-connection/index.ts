import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  persistXCredentials,
  validateXAccessToken,
  XAuthorizationRequiredError,
} from "../_shared/xOAuth.ts";

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json" },
});

const X_PROVIDERS = new Set(["x", "twitter"]);

function providerIdentityId(user: { identities?: unknown }) {
  const identities = Array.isArray(user.identities)
    ? user.identities.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    : [];
  const identity = identities.find((item) => X_PROVIDERS.has(String(item.provider || "").toLowerCase()));
  if (!identity) return null;
  const data = identity.identity_data && typeof identity.identity_data === "object"
    ? identity.identity_data as Record<string, unknown>
    : {};
  return String(data.sub || data.provider_id || data.user_id || data.id || "") || null;
}

serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ error: "The X connection service is not configured." }, 500);
  }

  try {
    const authorization = request.headers.get("Authorization") || "";
    const accessToken = authorization.replace(/^Bearer\s+/i, "");
    if (!accessToken) return json({ error: "Sign in before managing X connections." }, 401);

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const { data: userData, error: authError } = await userClient.auth.getUser();
    if (authError || !userData.user) return json({ error: "Your session is invalid or expired. Sign in again." }, 401);

    const body = await request.json().catch(() => ({}));
    const admin = createClient(supabaseUrl, serviceRoleKey);

    if (body.action === "unlink") {
      const { error } = await admin.rpc("revoke_x_oauth_connection", {
        p_user_id: userData.user.id,
      });
      if (error) throw new Error(`X posting access could not be removed atomically: ${error.message}`);
      return json({ success: true });
    }

    if (body.action !== "authorize") return json({ error: "Choose a supported X connection action." }, 400);
    if (!Deno.env.get("X_OAUTH_CLIENT_ID")) {
      return json({ error: "X posting renewal is not configured yet. Ask support to finish X OAuth setup." }, 503);
    }
    const providerAccessToken = typeof body.accessToken === "string" ? body.accessToken : "";
    const providerRefreshToken = typeof body.refreshToken === "string" ? body.refreshToken : "";
    const expiresIn = Number(body.expiresIn);
    if (!providerAccessToken || !providerRefreshToken) {
      return json({
        error: "X did not grant renewable posting access. Confirm offline.access is enabled for the X OAuth 2.0 app, then authorize again.",
      }, 400);
    }
    if (providerAccessToken.length > 8192 || providerRefreshToken.length > 8192) {
      return json({ error: "X returned an invalid authorization credential. Authorize again." }, 400);
    }
    if (!Number.isInteger(expiresIn) || expiresIn < 300 || expiresIn > 86400) {
      return json({ error: "X returned an invalid access-token lifetime. Authorize again." }, 400);
    }

    const profile = await validateXAccessToken(providerAccessToken);
    const linkedXId = providerIdentityId(userData.user);
    if (linkedXId && linkedXId !== profile.id) {
      return json({
        error: "The authorized X account does not match the X account used to sign in. Switch to that account in X and try again.",
      }, 409);
    }

    const connection = await persistXCredentials(
      admin,
      userData.user.id,
      profile.username,
      providerAccessToken,
      providerRefreshToken,
      expiresIn,
    );

    return json({
      success: true,
      connection,
      postingAccess: "credentials_saved",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[x-social-connection]", message);
    return json({ error: message }, error instanceof XAuthorizationRequiredError ? 409 : 502);
  }
});
