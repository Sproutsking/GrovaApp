import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  refreshXAccessTokenIfNeeded,
  revokeXCredentialsIfCurrent,
  XAuthorizationRequiredError,
} from "../_shared/xOAuth.ts";

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json" },
});

class XApiResponseError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "XApiResponseError";
    this.status = status;
  }
}

async function readXResponse(response: Response) {
  const text = await response.text();
  let payload: Record<string, unknown> = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = {};
  }
  if (!response.ok) {
    const errors = Array.isArray(payload.errors) ? payload.errors : [];
    const providerError = errors[0] as Record<string, unknown> | undefined;
    const nestedError = payload.error as Record<string, unknown> | undefined;
    throw new XApiResponseError(String(
      providerError?.detail
      || nestedError?.message
      || payload.detail
      || payload.title
      || `X API returned HTTP ${response.status}`,
    ), response.status);
  }
  return payload;
}

async function releaseRefresh(admin: ReturnType<typeof createClient>, connectionId: string) {
  const { error } = await admin.rpc("finish_x_api_sync", {
    p_connection_id: connectionId,
    p_succeeded: false,
  });
  if (error) throw new Error(`The X refresh lock could not be released: ${error.message}`);
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  if (!supabaseUrl || !serviceRoleKey || !anonKey) {
    return json({ error: "The X evidence function is not configured." }, 500);
  }

  try {
    const authorization = req.headers.get("Authorization") || "";
    const accessToken = authorization.replace(/^Bearer\s+/i, "");
    if (!accessToken) return json({ error: "Sign in before refreshing X evidence." }, 401);

    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const { data: userData, error: authError } = await authClient.auth.getUser();
    if (authError || !userData.user) return json({ error: "Your session is invalid or expired. Sign in again." }, 401);

    const body = await req.json().catch(() => ({}));
    const connectionId = String(body.connectionId || "");
    if (!connectionId) return json({ error: "An X connection is required." }, 400);

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const { data: connection, error: connectionError } = await admin
      .from("connections")
      .select("id,provider,platform_user_id,auth_status")
      .eq("id", connectionId)
      .eq("user_id", userData.user.id)
      .in("provider", ["x", "twitter"])
      .eq("auth_status", "active")
      .maybeSingle();
    if (connectionError) throw connectionError;
    if (!connection) return json({ error: "No active X connection was found. Reconnect X and try again." }, 409);

    const { data: budget, error: budgetError } = await admin.rpc("authorize_x_api_sync", {
      p_connection_id: connection.id,
      p_sync_kind: "profile_refresh",
    });
    if (budgetError) throw new Error(`X refresh budget check failed: ${budgetError.message}`);
    if (!budget?.allowed) {
      const exhausted = String(budget?.error || "").includes("daily X API read budget");
      return json({ error: budget?.error || "X refresh could not be authorized." }, exhausted ? 429 : 409);
    }
    if (budget.cached) return json({ cached: true, lastSyncAt: budget.lastSyncAt || null });

    let token = "";
    try {
      token = await refreshXAccessTokenIfNeeded(admin, connection.id);

      const profile = await readXResponse(await fetch(
        "https://api.x.com/2/users/me?user.fields=profile_image_url,verified,description,location",
        { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } },
      ));
      const profileData = profile.data as Record<string, unknown> | undefined;
      if (!profileData || typeof profileData.id !== "string") {
        throw new Error("X returned no account profile.");
      }

      let activity: Record<string, unknown>[] = [];
      let activityError: string | null = null;
      try {
        const query = new URLSearchParams({ max_results: "5", "tweet.fields": "created_at" });
        const tweets = await readXResponse(await fetch(
          `https://api.x.com/2/users/${encodeURIComponent(profileData.id)}/tweets?${query}`,
          { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } },
        ));
        activity = Array.isArray(tweets.data) ? tweets.data : [];
      } catch (error) {
        activityError = error instanceof Error ? error.message : String(error);
      }

      return json({
        profile: profileData,
        activity,
        activityError,
        cached: false,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const authorizationRequired = error instanceof XAuthorizationRequiredError
        || (error instanceof XApiResponseError
          && (error.status === 401 || (error.status === 403 && /scope|permission/i.test(message))));
      if (error instanceof XApiResponseError && authorizationRequired && token) {
        try {
          await revokeXCredentialsIfCurrent(admin, connection.id, token);
        } catch (credentialError) {
          console.error(
            "[sync-x-evidence] Invalid X credential state could not be saved:",
            credentialError instanceof Error ? credentialError.message : String(credentialError),
          );
        }
      }
      try {
        await releaseRefresh(admin, connection.id);
      } catch (releaseError) {
        const releaseMessage = releaseError instanceof Error ? releaseError.message : String(releaseError);
        return json({ error: `${message} ${releaseMessage}` }, 502);
      }
      return json({
        error: `X profile refresh failed: ${message}`,
        authorizationRequired,
      }, authorizationRequired ? 409 : 502);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[sync-x-evidence]", message);
    return json({ error: message }, error instanceof XAuthorizationRequiredError ? 409 : 500);
  }
});
