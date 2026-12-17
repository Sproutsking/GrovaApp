import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

const REFRESH_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const OAUTH_REFRESH_WINDOW_MS = 10 * 60 * 1000;

function getEncryptionKeyBytes() {
  const encoded = Deno.env.get("SOCIAL_TOKEN_ENCRYPTION_KEY") || "";
  let decoded: Uint8Array;
  try {
    decoded = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
  } catch {
    throw new Error("Instagram token encryption is not configured correctly on the server.");
  }
  if (decoded.length !== 32) throw new Error("Instagram token encryption is not configured correctly on the server.");
  return decoded;
}

function bytesToBase64(bytes: Uint8Array) {
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
}

function base64ToBytes(value: string) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

function encodeBytea(value: string) {
  const bytes = new TextEncoder().encode(value);
  return `\\x${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

function decodeBytea(value: string) {
  const bytea = value.match(/^\\x([0-9a-f]+)$/i);
  if (!bytea) return value;
  return new TextDecoder().decode(new Uint8Array(bytea[1].match(/.{2}/g)?.map((part) => parseInt(part, 16)) || []));
}

export async function encryptSocialToken(accessToken: string) {
  const key = await crypto.subtle.importKey("raw", new Uint8Array(getEncryptionKeyBytes()), "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(accessToken));
  return encodeBytea(`xv1.${bytesToBase64(iv)}.${bytesToBase64(new Uint8Array(ciphertext))}`);
}

export async function decryptSocialToken(storedValue: unknown) {
  if (typeof storedValue !== "string" || !storedValue) {
    throw new Error("The social platform credential is missing. Reconnect the account and try again.");
  }
  const encoded = decodeBytea(storedValue);
  const match = encoded.match(/^xv1\.([A-Za-z0-9+/=]+)\.([A-Za-z0-9+/=]+)$/);
  if (!match) throw new Error("This account credential needs to be reconnected before it can be used securely.");
  try {
    const key = await crypto.subtle.importKey("raw", new Uint8Array(getEncryptionKeyBytes()), "AES-GCM", false, ["decrypt"]);
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: base64ToBytes(match[1]) },
      key,
      base64ToBytes(match[2]),
    );
    return new TextDecoder().decode(plaintext);
  } catch {
    throw new Error("The account credential could not be decrypted. Check the server encryption key or reconnect the account.");
  }
}

export async function refreshInstagramTokenIfNeeded(
  admin: SupabaseClient,
  connectionId: string,
  accessToken: string,
  expiresAt: string | null,
): Promise<string> {
  if (!expiresAt) {
    throw new Error("The Instagram credential has no recorded expiry. Reconnect Instagram and try again.");
  }
  const expiry = Date.parse(expiresAt);
  if (!Number.isFinite(expiry) || expiry <= Date.now()) {
    throw new Error("The Instagram credential is expired. Reconnect Instagram and try again.");
  }
  if (expiry - Date.now() > REFRESH_WINDOW_MS) return accessToken;

  const refreshUrl = new URL("https://graph.instagram.com/refresh_access_token");
  refreshUrl.search = new URLSearchParams({
    grant_type: "ig_refresh_token",
    access_token: accessToken,
  }).toString();
  const response = await fetch(refreshUrl);
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.error || typeof body.access_token !== "string" || !body.access_token) {
    throw new Error(body.error?.message || "Instagram could not refresh its credential. Reconnect Instagram and try again.");
  }
  const refreshedExpiry = Number(body.expires_in);
  if (!Number.isFinite(refreshedExpiry) || refreshedExpiry <= 0) {
    throw new Error("Instagram refreshed without returning a credential expiry. Reconnect Instagram and try again.");
  }
  const encryptedToken = await encryptSocialToken(body.access_token);
  const { error } = await admin.from("tokens").update({
    encrypted_token: encryptedToken,
    expires_at: new Date(Date.now() + refreshedExpiry * 1000).toISOString(),
    refresh_locked_until: null,
  }).eq("connection_id", connectionId).eq("revoked", false);
  if (error) throw new Error(`Instagram refreshed, but Xeevia could not save the renewed credential: ${error.message}`);
  return body.access_token;
}

export async function refreshSocialOAuthTokenIfNeeded(
  admin: SupabaseClient,
  connectionId: string,
  platform: "x" | "linkedin",
  accessToken: string,
  refreshToken: string | null,
  expiresAt: string | null,
  force = false,
) {
  const expiry = expiresAt ? Date.parse(expiresAt) : null;
  if (!force) {
    if (!expiry) return { accessToken, refreshToken, expiresAt };
    if (!Number.isFinite(expiry)) throw new Error(`The ${platform} credential has an invalid expiry. Reconnect the account.`);
    if (expiry - Date.now() > OAUTH_REFRESH_WINDOW_MS) return { accessToken, refreshToken, expiresAt };
  }
  if (!refreshToken) {
    throw new Error(`The ${platform} authorization cannot be refreshed. Reconnect the account to continue publishing.`);
  }

  const clientId = Deno.env.get(platform === "x" ? "X_CLIENT_ID" : "LINKEDIN_CLIENT_ID") || "";
  const clientSecret = Deno.env.get(platform === "x" ? "X_CLIENT_SECRET" : "LINKEDIN_CLIENT_SECRET") || "";
  if (!clientId || !clientSecret) {
    throw new Error(`${platform} token refresh is not configured on the server. Configure its OAuth client credentials before reconnecting.`);
  }

  const lockExpiry = new Date(Date.now() + 30_000).toISOString();
  const { data: lock, error: lockError } = await admin.from("tokens")
    .update({ refresh_locked_until: lockExpiry })
    .eq("connection_id", connectionId)
    .eq("revoked", false)
    .or(`refresh_locked_until.is.null,refresh_locked_until.lt.${new Date().toISOString()}`)
    .select("id")
    .maybeSingle();
  if (lockError) throw new Error(`${platform} refresh could not be coordinated safely: ${lockError.message}`);
  if (!lock?.id) {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      const { data: current, error: currentError } = await admin.from("tokens")
        .select("encrypted_token,refresh_token,expires_at,revoked")
        .eq("connection_id", connectionId)
        .maybeSingle();
      if (currentError) throw new Error(`${platform} refresh status could not be checked: ${currentError.message}`);
      if (current?.revoked) throw new Error(`The ${platform} authorization was revoked. Reconnect the account to continue publishing.`);
      const currentToken = current?.encrypted_token ? await decryptSocialToken(current.encrypted_token) : "";
      if (currentToken && currentToken !== accessToken) {
        return {
          accessToken: currentToken,
          refreshToken: current?.refresh_token ? await decryptSocialToken(current.refresh_token) : null,
          expiresAt: current?.expires_at || null,
        };
      }
    }
    throw new Error(`${platform} credentials are already being refreshed. Retry publishing shortly.`);
  }

  const body = new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken });
  const headers = new Headers({ "Content-Type": "application/x-www-form-urlencoded" });
  const endpoint = platform === "x"
    ? "https://api.x.com/2/oauth2/token"
    : "https://www.linkedin.com/oauth/v2/accessToken";
  if (platform === "x") {
    headers.set("Authorization", `Basic ${btoa(`${clientId}:${clientSecret}`)}`);
  } else {
    body.set("client_id", clientId);
    body.set("client_secret", clientSecret);
  }
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      body,
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.error || typeof result.access_token !== "string" || !result.access_token) {
      const description = String(result.error_description || result.error || "");
      if (/invalid_grant|expired|revoked/i.test(description)) {
        throw new Error(`The ${platform} authorization was revoked or expired. Reconnect the account to continue publishing.`);
      }
      throw new Error(result.error_description || result.error || `${platform} could not refresh its authorization (HTTP ${response.status}).`);
    }

    const expiresIn = Number(result.expires_in);
    if (!Number.isFinite(expiresIn) || expiresIn <= 0) {
      throw new Error(`${platform} refreshed without returning a credential expiry. Reconnect the account to continue publishing.`);
    }
    const nextRefreshToken = typeof result.refresh_token === "string" && result.refresh_token
      ? result.refresh_token
      : refreshToken;
    const encryptedToken = await encryptSocialToken(result.access_token);
    const encryptedRefreshToken = await encryptSocialToken(nextRefreshToken);
    const nextExpiresAt = new Date(Date.now() + expiresIn * 1000).toISOString();
    const { data: saved, error } = await admin.from("tokens").update({
      encrypted_token: encryptedToken,
      refresh_token: encryptedRefreshToken,
      expires_at: nextExpiresAt,
      refresh_locked_until: null,
    }).eq("connection_id", connectionId).eq("revoked", false).select("id").maybeSingle();
    if (error) throw new Error(`${platform} refreshed, but Xeevia could not save the renewed credential: ${error.message}`);
    if (!saved?.id) throw new Error(`The ${platform} credential was revoked while it was being refreshed.`);

    return {
      accessToken: result.access_token as string,
      refreshToken: nextRefreshToken,
      expiresAt: nextExpiresAt,
    };
  } catch (error) {
    await admin.from("tokens")
      .update({ refresh_locked_until: null })
      .eq("connection_id", connectionId)
      .eq("refresh_locked_until", lockExpiry);
    throw error;
  }
}
