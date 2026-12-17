import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  decryptSocialToken,
  encryptSocialToken,
  refreshInstagramTokenIfNeeded,
  refreshSocialOAuthTokenIfNeeded,
} from "./instagram.ts";

Deno.test("Instagram credentials without expiry metadata require reconnection", async () => {
  try {
    await refreshInstagramTokenIfNeeded({} as SupabaseClient, "connection-1", "access-token", null);
  } catch (error) {
    if (error instanceof Error && error.message.includes("no recorded expiry")) return;
    throw error;
  }
  throw new Error("An Instagram credential without expiry metadata was accepted.");
});

Deno.test("social credentials encrypt at rest and X/LinkedIn refresh rotates tokens", async () => {
  const names = [
    "SOCIAL_TOKEN_ENCRYPTION_KEY",
    "X_CLIENT_ID",
    "X_CLIENT_SECRET",
    "LINKEDIN_CLIENT_ID",
    "LINKEDIN_CLIENT_SECRET",
  ];
  const previous = new Map(names.map((name) => [name, Deno.env.get(name)]));
  const key = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));
  Deno.env.set("SOCIAL_TOKEN_ENCRYPTION_KEY", key);
  Deno.env.set("X_CLIENT_ID", "x-client");
  Deno.env.set("X_CLIENT_SECRET", "x-secret");
  Deno.env.set("LINKEDIN_CLIENT_ID", "linkedin-client");
  Deno.env.set("LINKEDIN_CLIENT_SECRET", "linkedin-secret");
  const originalFetch = globalThis.fetch;
  try {
    const encrypted = await encryptSocialToken("provider-secret");
    if (encrypted.includes("provider-secret")) throw new Error("The token was stored in plaintext.");
    if (await decryptSocialToken(encrypted) !== "provider-secret") throw new Error("The token did not decrypt.");

    for (const platform of ["x", "linkedin"] as const) {
      let updated: Record<string, unknown> | null = null;
      const updateQuery = {
        update(values: Record<string, unknown>) {
          updated = values;
          return this;
        },
        eq() {
          return this;
        },
        or() {
          return this;
        },
        select() {
          return this;
        },
        maybeSingle() {
          return Promise.resolve({ data: { id: "token-1" }, error: null });
        },
      };
      const admin = {
        from() {
          return updateQuery;
        },
      } as unknown as SupabaseClient;

      globalThis.fetch = async (input, init) => {
        const requestUrl = String(input);
        if (requestUrl !== (platform === "x"
          ? "https://api.x.com/2/oauth2/token"
          : "https://www.linkedin.com/oauth/v2/accessToken")) {
          throw new Error(`Unexpected refresh endpoint: ${requestUrl}`);
        }
        const requestBody = new URLSearchParams(String(init?.body || ""));
        if (requestBody.get("grant_type") !== "refresh_token"
          || requestBody.get("refresh_token") !== "old-refresh-token") {
          throw new Error("The provider refresh request has the wrong grant or token.");
        }
        if (platform === "x" && !new Headers(init?.headers).get("Authorization")?.startsWith("Basic ")) {
          throw new Error("X refresh must authenticate the confidential OAuth client.");
        }
        if (platform === "linkedin"
          && (requestBody.get("client_id") !== "linkedin-client"
            || requestBody.get("client_secret") !== "linkedin-secret")) {
          throw new Error("LinkedIn refresh must include its OAuth client credentials.");
        }
        return new Response(JSON.stringify({
          access_token: "new-access-token",
          refresh_token: "new-refresh-token",
          expires_in: 3600,
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      };

      const result = await refreshSocialOAuthTokenIfNeeded(
        admin,
        "connection-1",
        platform,
        "old-access-token",
        "old-refresh-token",
        new Date(Date.now() + 60_000).toISOString(),
        true,
      );
      if (result.accessToken !== "new-access-token" || result.refreshToken !== "new-refresh-token") {
        throw new Error("The new provider credentials were not returned.");
      }
      const stored = updated as Record<string, unknown> | null;
      if (!stored?.encrypted_token || !stored.refresh_token) throw new Error("Refreshed credentials were not persisted.");
      if (await decryptSocialToken(String(stored.encrypted_token)) !== "new-access-token") {
        throw new Error("The stored access token is incorrect.");
      }
      if (await decryptSocialToken(String(stored.refresh_token)) !== "new-refresh-token") {
        throw new Error("The stored refresh token is incorrect.");
      }
    }
  } finally {
    globalThis.fetch = originalFetch;
    for (const [name, value] of previous) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
});
