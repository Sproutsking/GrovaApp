import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { decryptSocialToken, encryptSocialToken } from "./instagram.ts";

const REFRESH_BUFFER_MS = 5 * 60 * 1000;
const REFRESH_LOCK_TTL_SECONDS = 30;
const REFRESH_WAIT_ATTEMPTS = 16;
const REFRESH_WAIT_MS = 250;
const DEFAULT_X_TOKEN_LIFETIME_SECONDS = 2 * 60 * 60;

type StoredXToken = {
  encrypted_token: string | null;
  refresh_token: string | null;
  expires_at: string | null;
  revoked: boolean | null;
};

function isNearExpiry(expiresAt: string | null) {
  if (!expiresAt) return true;
  const timestamp = Date.parse(expiresAt);
  return !Number.isFinite(timestamp) || timestamp <= Date.now() + REFRESH_BUFFER_MS;
}

async function loadTokenRow(admin: SupabaseClient, connectionId: string): Promise<StoredXToken> {
  const { data, error } = await admin.from("tokens")
    .select("encrypted_token,refresh_token,expires_at,revoked")
    .eq("connection_id", connectionId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the secure X credential: ${error.message}`);
  if (!data || data.revoked || !data.encrypted_token) {
    throw new Error("The X publishing connection is missing a secure credential. Reconnect X.");
  }
  return data as StoredXToken;
}

async function readAccessToken(row: StoredXToken) {
  try {
    return await decryptSocialToken(row.encrypted_token);
  } catch {
    throw new Error("This X connection uses an older, unsecured credential. Reconnect X to continue securely.");
  }
}

function getClientAuth(clientId: string, clientSecret: string) {
  return `Basic ${btoa(`${clientId}:${clientSecret}`)}`;
}

async function requestXToken(
  grant: URLSearchParams,
  clientId: string,
  clientSecret: string,
) {
  const headers = new Headers({ "Content-Type": "application/x-www-form-urlencoded" });
  if (clientSecret) {
    headers.set("Authorization", getClientAuth(clientId, clientSecret));
  } else {
    grant.set("client_id", clientId);
  }
  const response = await fetch("https://api.x.com/2/oauth2/token", {
    method: "POST",
    headers,
    body: grant,
    signal: AbortSignal.timeout(8000),
  });
  const body = await response.json().catch(() => ({}));
  return { response, body: body as Record<string, unknown> };
}

async function releaseRefreshLock(admin: SupabaseClient, connectionId: string, lockId: string) {
  const { error } = await admin.rpc("release_x_token_refresh_lock", {
    p_connection_id: connectionId,
    p_lock_id: lockId,
  });
  if (error) throw new Error(`The X credential refresh lock could not be released: ${error.message}`);
}

export async function refreshXTokenIfNeeded(
  admin: SupabaseClient,
  connectionId: string,
  initialRow?: StoredXToken | null,
) {
  let row = initialRow || await loadTokenRow(admin, connectionId);
  if (row.revoked || !row.encrypted_token) {
    throw new Error("The X publishing connection is missing a secure credential. Reconnect X.");
  }
  if (!isNearExpiry(row.expires_at)) return readAccessToken(row);

  const lockId = crypto.randomUUID();
  let ownsLock = false;
  for (let attempt = 0; attempt < REFRESH_WAIT_ATTEMPTS; attempt += 1) {
    const { data, error } = await admin.rpc("try_acquire_x_token_refresh_lock", {
      p_connection_id: connectionId,
      p_lock_id: lockId,
      p_lock_ttl_seconds: REFRESH_LOCK_TTL_SECONDS,
    });
    if (error) throw new Error(`X credential refresh could not be coordinated: ${error.message}`);
    if (data === true) {
      ownsLock = true;
      break;
    }

    row = await loadTokenRow(admin, connectionId);
    if (!isNearExpiry(row.expires_at)) return readAccessToken(row);
    await new Promise((resolve) => setTimeout(resolve, REFRESH_WAIT_MS));
  }

  if (!ownsLock) {
    throw new Error("X is renewing this connection in another request. Please retry in a few seconds.");
  }

  try {
    row = await loadTokenRow(admin, connectionId);
    if (!isNearExpiry(row.expires_at)) return readAccessToken(row);
    if (!row.refresh_token) {
      throw new Error("X did not provide a renewable credential. Reconnect X with offline access enabled.");
    }

    const clientId = Deno.env.get("X_OAUTH_CLIENT_ID") || "";
    const clientSecret = Deno.env.get("X_OAUTH_CLIENT_SECRET") || "";
    if (!clientId) throw new Error("X credential renewal is not configured on the server.");

    let refreshToken: string;
    try {
      refreshToken = await decryptSocialToken(row.refresh_token);
    } catch {
      throw new Error("The stored X renewal credential is invalid. Reconnect X.");
    }

    const { response, body } = await requestXToken(new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }), clientId, clientSecret);

    if (!response.ok || body.error) {
      const errorCode = String(body.error || "");
      if (errorCode === "invalid_grant") {
        const { error: connectionError } = await admin.from("connections")
          .update({ auth_status: "expired" })
          .eq("id", connectionId)
          .eq("auth_status", "active");
        const { error: tokenError } = await admin.from("tokens")
          .update({ revoked: true })
          .eq("connection_id", connectionId);
        if (connectionError || tokenError) {
          throw new Error(`X revoked the connection, but Xeevia could not update its status: ${connectionError?.message || tokenError?.message}`);
        }
        throw new Error("X revoked or expired this connection. Reconnect X to continue.");
      }
      const detail = String(body.error_description || body.error || `HTTP ${response.status}`);
      throw new Error(`X could not renew the connection (${detail}). Try again, or reconnect X if it keeps failing.`);
    }

    const accessToken = typeof body.access_token === "string" ? body.access_token : "";
    const rotatedRefreshToken = typeof body.refresh_token === "string" ? body.refresh_token : "";
    if (!accessToken || !rotatedRefreshToken) {
      throw new Error("X did not return both renewed credentials. Reconnect X before publishing.");
    }

    const expiresIn = Number(body.expires_in) > 0
      ? Math.min(Number(body.expires_in), 24 * 60 * 60)
      : DEFAULT_X_TOKEN_LIFETIME_SECONDS;
    const [encryptedAccessToken, encryptedRefreshToken] = await Promise.all([
      encryptSocialToken(accessToken),
      encryptSocialToken(rotatedRefreshToken),
    ]);
    const { data: savedToken, error: saveError } = await admin.from("tokens").update({
      encrypted_token: encryptedAccessToken,
      refresh_token: encryptedRefreshToken,
      expires_at: new Date(Date.now() + expiresIn * 1000).toISOString(),
      revoked: false,
    }).eq("connection_id", connectionId).eq("revoked", false).select("connection_id").maybeSingle();
    if (saveError) {
      throw new Error(`X renewed the credential, but Xeevia could not save the rotation: ${saveError.message}. Reconnect X before publishing.`);
    }
    if (!savedToken) {
      throw new Error("X was disconnected while its credential was being renewed. Reconnect X before publishing.");
    }
    return accessToken;
  } finally {
    await releaseRefreshLock(admin, connectionId, lockId);
  }
}

export async function revokeXToken(
  token: string,
  tokenTypeHint: "access_token" | "refresh_token",
) {
  const clientId = Deno.env.get("X_OAUTH_CLIENT_ID") || "";
  const clientSecret = Deno.env.get("X_OAUTH_CLIENT_SECRET") || "";
  if (!clientId) return false;

  const body = new URLSearchParams({
    token,
    token_type_hint: tokenTypeHint,
  });
  const headers = new Headers({ "Content-Type": "application/x-www-form-urlencoded" });
  if (clientSecret) headers.set("Authorization", getClientAuth(clientId, clientSecret));
  else body.set("client_id", clientId);

  const response = await fetch("https://api.x.com/2/oauth2/revoke", {
    method: "POST",
    headers,
    body,
    signal: AbortSignal.timeout(8000),
  });
  return response.ok;
}
