import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { decryptSocialToken, encryptSocialToken } from "./instagram.ts";
import { classifyRefreshFailure } from "./xOAuthResponse.ts";

const REFRESH_EARLY_WINDOW_MS = 5 * 60 * 1000;
const X_API_ME_URL = "https://api.x.com/2/users/me";

export class XAuthorizationRequiredError extends Error {
  constructor(message = "X posting authorization needs renewal. Reauthorize X from Account → Identity.") {
    super(message);
    this.name = "XAuthorizationRequiredError";
  }
}

function decodeBytea(value: unknown) {
  if (typeof value !== "string" || !value) return "";
  const bytea = value.match(/^\\x([0-9a-f]+)$/i);
  if (!bytea) return value;
  return new TextDecoder().decode(
    new Uint8Array(bytea[1].match(/.{2}/g)?.map((part) => parseInt(part, 16)) || []),
  );
}

function isEncrypted(value: unknown) {
  return decodeBytea(value).startsWith("xv1.");
}

async function readStoredToken(value: unknown) {
  const decoded = decodeBytea(value);
  if (!decoded) return "";
  return isEncrypted(value) ? decryptSocialToken(value) : decoded;
}

async function saveEncryptedTokens(
  admin: SupabaseClient,
  connectionId: string,
  accessToken: string,
  refreshToken: string | null,
  expiresAt: string | null,
  refreshLockId: string | null = null,
  expectedEncryptedToken?: string | null,
) {
  let query = admin.from("tokens").update({
    encrypted_token: await encryptSocialToken(accessToken),
    refresh_token: refreshToken ? await encryptSocialToken(refreshToken) : null,
    expires_at: expiresAt,
    revoked: false,
  }).eq("connection_id", connectionId);
  if (refreshLockId) query = query.eq("refresh_lock_id", refreshLockId);
  else if (expectedEncryptedToken === null) query = query.is("encrypted_token", null);
  else if (typeof expectedEncryptedToken === "string") query = query.eq("encrypted_token", expectedEncryptedToken);
  const { data, error } = await query.select("connection_id").maybeSingle();
  if (error) throw new Error(`X credentials could not be saved securely: ${error.message}`);
  if (!data) throw new Error("X credentials changed during renewal. Retry the operation.");
}

async function loadTokenRow(admin: SupabaseClient, connectionId: string) {
  const { data, error } = await admin.from("tokens")
    .select("encrypted_token,refresh_token,expires_at,revoked")
    .eq("connection_id", connectionId)
    .maybeSingle();
  if (error) throw new Error(`X credentials could not be loaded: ${error.message}`);
  if (!data || data.revoked) throw new XAuthorizationRequiredError();
  return data;
}

async function refreshWithX(refreshToken: string) {
  const clientId = Deno.env.get("X_OAUTH_CLIENT_ID") || "";
  const clientSecret = Deno.env.get("X_OAUTH_CLIENT_SECRET") || "";
  if (!clientId) {
    throw new Error("X token refresh is not configured. Set X_OAUTH_CLIENT_ID for the Edge Functions.");
  }

  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
  if (!clientSecret) body.set("client_id", clientId);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  let response: Response;
  let result: Record<string, unknown>;
  try {
    response = await fetch("https://api.x.com/2/oauth2/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
        ...(clientSecret ? { Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}` } : {}),
      },
      body,
      signal: controller.signal,
    });
    result = await response.json().catch(() => ({}));
  } finally {
    clearTimeout(timeout);
  }

  const failure = classifyRefreshFailure(response.status, result);
  if (failure?.kind === "reauthorization") {
    throw new XAuthorizationRequiredError(failure.message);
  }
  if (failure) throw new Error(failure.message);

  const expiresIn = Number(result.expires_in);
  if (!Number.isFinite(expiresIn) || expiresIn <= 0) {
    throw new Error("X returned an invalid access-token lifetime.");
  }

  return {
    accessToken: result.access_token as string,
    refreshToken: typeof result.refresh_token === "string" && result.refresh_token
      ? result.refresh_token as string
      : refreshToken,
    expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
  };
}

async function claimRefresh(admin: SupabaseClient, connectionId: string, refreshLockId: string) {
  const { data, error } = await admin.rpc("claim_x_oauth_token_refresh", {
    p_connection_id: connectionId,
    p_lock_id: refreshLockId,
  });
  if (error) throw new Error(`X token refresh could not be coordinated: ${error.message}`);
  return data === true;
}

async function releaseRefresh(admin: SupabaseClient, connectionId: string, refreshLockId: string) {
  const { error } = await admin.rpc("release_x_oauth_token_refresh", {
    p_connection_id: connectionId,
    p_lock_id: refreshLockId,
  });
  if (error) console.error("[x-oauth] Refresh lease release failed:", error.message);
}

async function markCredentialRevoked(
  admin: SupabaseClient,
  connectionId: string,
  condition: { refreshLockId?: string; encryptedToken?: string | null },
) {
  let query = admin.from("tokens").update({ revoked: true }).eq("connection_id", connectionId);
  if (condition.refreshLockId) query = query.eq("refresh_lock_id", condition.refreshLockId);
  else if (condition.encryptedToken === null) query = query.is("encrypted_token", null);
  else if (typeof condition.encryptedToken === "string") {
    query = query.eq("encrypted_token", condition.encryptedToken);
  }
  else throw new Error("A credential version is required to revoke X posting access.");
  const { error } = await query;
  if (error) console.error("[x-oauth] Invalid credential state could not be saved:", error.message);
}

async function waitForConcurrentRefresh(admin: SupabaseClient, connectionId: string) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    const row = await loadTokenRow(admin, connectionId);
    const expiresAt = row.expires_at ? Date.parse(row.expires_at) : NaN;
    if (Number.isFinite(expiresAt) && expiresAt - Date.now() > REFRESH_EARLY_WINDOW_MS) {
      const accessToken = await readStoredToken(row.encrypted_token);
      if (accessToken) return accessToken;
    }
    const refreshLockId = crypto.randomUUID();
    if (await claimRefresh(admin, connectionId, refreshLockId)) {
      return refreshUnderLease(admin, connectionId, refreshLockId);
    }
  }
  throw new Error("X posting access is being renewed. Please retry in a moment.");
}

async function refreshUnderLease(admin: SupabaseClient, connectionId: string, refreshLockId: string) {
  try {
    const row = await loadTokenRow(admin, connectionId);
    const expiry = row.expires_at ? Date.parse(row.expires_at) : NaN;
    const accessToken = await readStoredToken(row.encrypted_token);
    const refreshToken = await readStoredToken(row.refresh_token);
    if (!accessToken) {
      await markCredentialRevoked(admin, connectionId, { refreshLockId });
      throw new XAuthorizationRequiredError();
    }
    if (Number.isFinite(expiry) && expiry - Date.now() > REFRESH_EARLY_WINDOW_MS) return accessToken;
    if (!refreshToken) {
      await markCredentialRevoked(admin, connectionId, { refreshLockId });
      throw new XAuthorizationRequiredError();
    }

    const refreshed = await refreshWithX(refreshToken);
    await saveEncryptedTokens(
      admin,
      connectionId,
      refreshed.accessToken,
      refreshed.refreshToken,
      refreshed.expiresAt,
      refreshLockId,
    );
    return refreshed.accessToken;
  } catch (error) {
    if (error instanceof XAuthorizationRequiredError
      && error.message.includes("expired or was revoked")) {
      await markCredentialRevoked(admin, connectionId, { refreshLockId });
    }
    throw error;
  } finally {
    await releaseRefresh(admin, connectionId, refreshLockId);
  }
}

export async function refreshXAccessTokenIfNeeded(admin: SupabaseClient, connectionId: string) {
  const row = await loadTokenRow(admin, connectionId);
  const expiry = row.expires_at ? Date.parse(row.expires_at) : NaN;
  const accessToken = await readStoredToken(row.encrypted_token);
  const refreshToken = await readStoredToken(row.refresh_token);
  if (!accessToken) {
    await markCredentialRevoked(admin, connectionId, { encryptedToken: row.encrypted_token });
    throw new XAuthorizationRequiredError();
  }

  const needsRefresh = !Number.isFinite(expiry)
    || expiry - Date.now() <= REFRESH_EARLY_WINDOW_MS;
  if (!needsRefresh) {
    if (!isEncrypted(row.encrypted_token) || (row.refresh_token && !isEncrypted(row.refresh_token))) {
      await saveEncryptedTokens(
        admin,
        connectionId,
        accessToken,
        refreshToken || null,
        row.expires_at,
        null,
        row.encrypted_token,
      );
    }
    return accessToken;
  }
  if (!refreshToken) {
    await markCredentialRevoked(admin, connectionId, { encryptedToken: row.encrypted_token });
    throw new XAuthorizationRequiredError();
  }
  const refreshLockId = crypto.randomUUID();
  if (!(await claimRefresh(admin, connectionId, refreshLockId))) {
    return waitForConcurrentRefresh(admin, connectionId);
  }
  return refreshUnderLease(admin, connectionId, refreshLockId);
}

export async function revokeXCredentialsIfCurrent(
  admin: SupabaseClient,
  connectionId: string,
  accessToken: string,
) {
  const { data: row, error: lookupError } = await admin.from("tokens")
    .select("encrypted_token,revoked")
    .eq("connection_id", connectionId)
    .maybeSingle();
  if (lookupError) throw new Error(`X credentials could not be checked before revocation: ${lookupError.message}`);
  if (!row || row.revoked || await readStoredToken(row.encrypted_token) !== accessToken) return false;

  const { data, error } = await admin.from("tokens")
    .update({ revoked: true })
    .eq("connection_id", connectionId)
    .eq("encrypted_token", row.encrypted_token)
    .eq("revoked", false)
    .select("connection_id")
    .maybeSingle();
  if (error) throw new Error(`X posting access could not be marked for renewal: ${error.message}`);
  return Boolean(data);
}

export async function validateXAccessToken(accessToken: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  let response: Response;
  let result: Record<string, unknown>;
  try {
    response = await fetch(X_API_ME_URL, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
      signal: controller.signal,
    });
    result = await response.json().catch(() => ({}));
  } finally {
    clearTimeout(timeout);
  }
  if (response.status === 401 || response.status === 403) {
    throw new XAuthorizationRequiredError(
      "X did not accept this authorization or its requested account permissions. Reauthorize X posting and try again.",
    );
  }
  if (!response.ok) {
    throw new Error(`X account validation is temporarily unavailable (HTTP ${response.status}). Try again.`);
  }
  if (typeof result.data?.id !== "string" || typeof result.data?.username !== "string") {
    throw new Error("X returned an invalid account profile response. Try again.");
  }
  return result.data as { id: string; username: string; name?: string };
}

export async function persistXCredentials(
  admin: SupabaseClient,
  userId: string,
  platformUserId: string,
  accessToken: string,
  refreshToken: string,
  expiresIn: number,
) {
  const encryptedAccess = await encryptSocialToken(accessToken);
  const encryptedRefresh = await encryptSocialToken(refreshToken);
  const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();
  const { data, error } = await admin.rpc("save_x_oauth_connection", {
    p_user_id: userId,
    p_platform_user_id: platformUserId,
    p_encrypted_access_token: encryptedAccess,
    p_encrypted_refresh_token: encryptedRefresh,
    p_expires_at: expiresAt,
  });
  if (error) throw new Error(`X connection and posting access could not be saved atomically: ${error.message}`);
  if (!data || typeof data !== "object" || typeof data.id !== "string") {
    throw new Error("X connection save returned no connection record.");
  }
  return data as {
    id: string;
    provider: string;
    platform_user_id: string;
    auth_status: string;
    connected_via: string;
  };
}
