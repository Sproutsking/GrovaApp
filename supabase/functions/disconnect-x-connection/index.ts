import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { decryptSocialToken } from "../_shared/instagram.ts";
import { revokeXToken } from "../_shared/xOAuth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const REFRESH_LOCK_WAIT_ATTEMPTS = 40;
const REFRESH_LOCK_WAIT_MS = 250;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function revokeStoredCredential(value: string | null, hint: "access_token" | "refresh_token") {
  if (!value) return false;
  try {
    return await revokeXToken(await decryptSocialToken(value), hint);
  } catch {
    return false;
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ error: "Secure X disconnect is not configured on the server." }, 500);
  }

  try {
    const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!bearer) return json({ error: "Sign in before disconnecting X." }, 401);
    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${bearer}` } },
    });
    const { data: userData, error: authError } = await authClient.auth.getUser();
    if (authError || !userData.user) return json({ error: "Your session is invalid or expired. Sign in again." }, 401);

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const { data: connections, error: connectionError } = await admin.from("connections")
      .select("id")
      .eq("user_id", userData.user.id)
      .in("provider", ["x", "twitter"]);
    if (connectionError) throw connectionError;
    if (!connections?.length) return json({ disconnected: true, providerRevoked: true });

    const connectionIds = connections.map(({ id }) => id);
    const heldLocks: Array<{ connectionId: string; lockId: string }> = [];
    let canRevokeProvider = true;
    for (const connectionId of connectionIds) {
      const lockId = crypto.randomUUID();
      let acquired = false;
      for (let attempt = 0; attempt < REFRESH_LOCK_WAIT_ATTEMPTS; attempt += 1) {
        const { data, error } = await admin.rpc("try_acquire_x_token_refresh_lock", {
          p_connection_id: connectionId,
          p_lock_id: lockId,
          p_lock_ttl_seconds: 30,
        });
        if (error) {
          console.error("[disconnect-x-connection] Could not coordinate X credential revocation:", error.message);
          break;
        }
        if (data === true) {
          heldLocks.push({ connectionId, lockId });
          acquired = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, REFRESH_LOCK_WAIT_MS));
      }
      if (!acquired) {
        canRevokeProvider = false;
        break;
      }
    }

    try {
      let tokens: Array<{ connection_id: string; encrypted_token: string | null; refresh_token: string | null }> = [];
      if (canRevokeProvider) {
        const { data, error } = await admin.from("tokens")
          .select("connection_id,encrypted_token,refresh_token")
          .in("connection_id", connectionIds);
        if (error) {
          console.error("[disconnect-x-connection] Could not load credentials for provider revocation:", error.message);
          canRevokeProvider = false;
        } else {
          tokens = data || [];
        }
      }

      const { error: connectionUpdateError } = await admin.from("connections")
        .update({ auth_status: "revoked" })
        .eq("user_id", userData.user.id)
        .in("id", connectionIds);
      const { error: clearError } = await admin.from("tokens")
        .update({
          encrypted_token: null,
          refresh_token: null,
          expires_at: null,
          revoked: true,
        })
        .in("connection_id", connectionIds);
      if (connectionUpdateError || clearError) {
        throw new Error(`X was disconnected locally, but credential cleanup was incomplete: ${connectionUpdateError?.message || clearError?.message}`);
      }

      const credentialValues: Array<{ value: string; hint: "access_token" | "refresh_token" }> = [];
      for (const token of tokens) {
        if (token.encrypted_token) credentialValues.push({ value: token.encrypted_token, hint: "access_token" });
        if (token.refresh_token) credentialValues.push({ value: token.refresh_token, hint: "refresh_token" });
      }
      const revocationResults = canRevokeProvider
        ? await Promise.all(credentialValues.map(({ value, hint }) => revokeStoredCredential(value, hint)))
        : [];
      const providerRevoked = canRevokeProvider
        && (credentialValues.length === 0 || revocationResults.every(Boolean));

      return json({
        disconnected: true,
        providerRevoked,
        ...(providerRevoked ? {} : {
          revocationWarning: "X was disconnected from Xeevia and its stored credentials were erased, but X could not confirm revocation. For complete revocation, remove Xeevia from X → Settings → Security and account access → Apps and sessions.",
        }),
      });
    } finally {
      for (const { connectionId, lockId } of heldLocks) {
        const { error } = await admin.rpc("release_x_token_refresh_lock", {
          p_connection_id: connectionId,
          p_lock_id: lockId,
        });
        if (error) console.error("[disconnect-x-connection] Could not release an X credential lock:", error.message);
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "X could not be disconnected.";
    console.error("[disconnect-x-connection]", message);
    return json({ error: message }, 500);
  }
});
