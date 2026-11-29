import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

const REFRESH_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

function getEncryptionKeyBytes() {
  const encoded = Deno.env.get("INSTAGRAM_TOKEN_ENCRYPTION_KEY") || "";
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

export async function encryptInstagramToken(accessToken: string) {
  const key = await crypto.subtle.importKey("raw", getEncryptionKeyBytes(), "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(accessToken));
  return encodeBytea(`igv1.${bytesToBase64(iv)}.${bytesToBase64(new Uint8Array(ciphertext))}`);
}

export async function decryptInstagramToken(storedValue: unknown) {
  if (typeof storedValue !== "string" || !storedValue) {
    throw new Error("The Instagram credential is missing. Reconnect Instagram and try again.");
  }
  const encoded = decodeBytea(storedValue);
  const match = encoded.match(/^igv1\.([A-Za-z0-9+/=]+)\.([A-Za-z0-9+/=]+)$/);
  if (!match) throw new Error("The Instagram credential needs to be reconnected before it can be used securely.");
  try {
    const key = await crypto.subtle.importKey("raw", getEncryptionKeyBytes(), "AES-GCM", false, ["decrypt"]);
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: base64ToBytes(match[1]) },
      key,
      base64ToBytes(match[2]),
    );
    return new TextDecoder().decode(plaintext);
  } catch {
    throw new Error("The Instagram credential could not be decrypted. Check the server encryption key or reconnect Instagram.");
  }
}

export async function refreshInstagramTokenIfNeeded(
  admin: SupabaseClient,
  connectionId: string,
  accessToken: string,
  expiresAt: string | null,
): Promise<string> {
  if (!expiresAt) return accessToken;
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
  const encryptedToken = await encryptInstagramToken(body.access_token);
  const { error } = await admin.from("tokens").update({
    encrypted_token: encryptedToken,
    expires_at: refreshedExpiry > 0 ? new Date(Date.now() + refreshedExpiry * 1000).toISOString() : null,
  }).eq("connection_id", connectionId).eq("revoked", false);
  if (error) throw new Error(`Instagram refreshed, but Xeevia could not save the renewed credential: ${error.message}`);
  return body.access_token;
}
