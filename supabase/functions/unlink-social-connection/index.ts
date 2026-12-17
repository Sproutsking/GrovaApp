import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json" },
});

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ error: "Secure social account management is not configured on the server." }, 500);
  }

  try {
    const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!bearer) return json({ error: "Sign in before unlinking a social account." }, 401);
    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${bearer}` } },
    });
    const { data: userData, error: authError } = await authClient.auth.getUser();
    if (authError || !userData.user) return json({ error: "Your session is invalid or expired. Sign in again." }, 401);

    const body = await req.json();
    const platform = body.platform === "twitter" ? "x" : body.platform;
    if (!["x", "facebook", "instagram", "linkedin"].includes(platform)) {
      return json({ error: "The requested platform cannot be unlinked through this endpoint." }, 400);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const { data: connection, error: lookupError } = await admin.from("connections")
      .select("id")
      .eq("user_id", userData.user.id)
      .eq("provider", platform)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (!connection?.id) return json({ error: "No linked account was found for this platform." }, 404);

    const { error: tokenError } = await admin.from("tokens")
      .update({ revoked: true })
      .eq("connection_id", connection.id);
    if (tokenError) throw new Error(`Could not revoke the ${platform} credential: ${tokenError.message}`);

    const { error: connectionError } = await admin.from("connections")
      .update({ auth_status: "revoked" })
      .eq("id", connection.id)
      .eq("user_id", userData.user.id);
    if (connectionError) throw new Error(`The ${platform} credential was revoked, but the account link could not be updated: ${connectionError.message}`);

    return json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The social account could not be unlinked.";
    console.error("[unlink-social-connection]", message);
    return json({ error: message }, 500);
  }
});
