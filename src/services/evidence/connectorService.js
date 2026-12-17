import { supabase } from "../config/supabase";
import { getConnector, listConnectors } from "./connectorRegistry";
import { normalizeConnectorPayload } from "./evidenceNormalizer";
import evidenceService from "./evidenceService";
import { registerDefaultConnectors } from "./connectors";

registerDefaultConnectors();

function decodeStoredToken(value) {
  if (typeof value !== "string" || !value) return "";
  const bytea = value.match(/^\\x([0-9a-f]+)$/i);
  if (!bytea) return value;
  const bytes = new Uint8Array(bytea[1].match(/.{2}/g)?.map((part) => parseInt(part, 16)) || []);
  return typeof TextDecoder === "function"
    ? new TextDecoder().decode(bytes)
    : String.fromCharCode(...bytes);
}

const buildConnectionProof = (connection, userId) => ({
  id: `connection:${connection.id}:identity`,
  provider: connection.provider,
  type: "profile",
  source: "connection",
  entityType: "person",
  externalId: connection.platform_user_id,
  title: `${connection.provider} identity`,
  summary: connection.connected_via === "profile_link"
    ? "Public profile link supplied by the account owner."
    : "External identity connected to this Xeevia account.",
  verified: false,
  confidence: connection.connected_via === "profile_link" ? "low" : "medium",
  profileId: userId,
  connectionId: connection.id,
  url: connection.connected_via === "profile_link" ? connection.platform_user_id : null,
  metadata: {
    proofType: "social",
    verificationLevel: "standard",
    connectionId: connection.id,
    platformUserId: connection.platform_user_id,
    connectedVia: connection.connected_via || "unknown",
  },
});

async function saveConnectionProof(connection, userId) {
  const [evidenceItem] = await evidenceService.saveEvidenceItems([
    buildConnectionProof(connection, userId),
  ]);
  return { connection, evidenceItems: evidenceItem ? [evidenceItem] : [], evidenceEdges: [] };
}

export async function syncConnectorEvidence(provider, context = {}) {
  if (provider === "x" || provider === "twitter") {
    if (!context.userId) throw new Error("userId is required to refresh X evidence.");
    return syncUserConnectorEvidence(context.userId, "x");
  }

  const connector = getConnector(provider);

  const result = await connector.sync(context);
  const normalized = normalizeConnectorPayload({
    provider,
    profile: result.profile?.error ? null : result.profile,
    activity: Array.isArray(result.activity)
      ? result.activity
      : result.activity?.error ? [] : [result.activity],
    metadata: context,
  });

  return {
    provider,
    connection: result.connection,
    profile: normalized.profile,
    activity: normalized.activity,
    raw: result,
  };
}

export async function syncUserConnectorEvidence(userId, provider) {
  if (!userId) throw new Error("userId is required");
  if (!provider) throw new Error("provider is required");
  if (provider === "twitter") return syncUserConnectorEvidence(userId, "x");

  const connector = getConnector(provider);

  const providers = provider === "x" ? ["x", "twitter"] : [provider];
  const { data: connection, error: connErr } = await supabase
    .from("connections")
    .select("*")
    .eq("user_id", userId)
    .in("provider", providers)
    .eq("auth_status", "active")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (connErr) throw connErr;
  if (!connection) throw new Error(`No active connection found for ${provider}`);
  if (["facebook", "instagram", "linkedin"].includes(provider)) {
    return saveConnectionProof(connection, userId);
  }

  if (!connector) return saveConnectionProof(connection, userId);

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  const providerNames = {
    x: ["x", "twitter"],
    instagram: ["facebook"],
    linkedin: ["linkedin", "linkedin_oidc"],
  }[provider] || [provider];
  const identityData = user?.id === userId
    ? user.identities?.find((identity) => providerNames.includes(identity.provider))?.identity_data || {}
    : {};

  let tokenRow = null;
  if (provider !== "x") {
    const { data, error: tokenErr } = await supabase
      .from("tokens")
      .select("encrypted_token, refresh_token, expires_at, revoked")
      .eq("connection_id", connection.id)
      .eq("revoked", false)
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
      .maybeSingle();
    if (tokenErr) throw tokenErr;
    tokenRow = data;
  }

  const context = {
    username: connection.platform_user_id,
    profileId: connection.platform_user_id,
    profileUrl: connection.connected_via === "profile_link" ? connection.platform_user_id : null,
    accessToken: provider === "x" ? null : decodeStoredToken(tokenRow?.encrypted_token),
    userId,
    connectionId: connection.id,
    connection,
    identityData,
  };

  let result;
  let xSyncStarted = false;
  try {
    if (provider === "x") {
      const { data: xResult, error: xSyncError } = await supabase.functions.invoke("sync-x-evidence", {
        body: { connectionId: connection.id },
      });
      if (xSyncError || xResult?.error) {
        let message = xResult?.error || xSyncError?.message || "The X evidence function failed.";
        const response = xSyncError?.context;
        if (!xResult?.error && response && typeof response.json === "function") {
          try {
            const payload = await response.json();
            message = payload?.error || message;
          } catch {
            // Preserve the Functions error when its response is not JSON.
          }
        }
        throw new Error(`X evidence sync failed: ${message}`);
      }
      if (!xResult?.cached && !xResult?.profile) {
        throw new Error("X evidence sync returned no profile data.");
      }
      if (xResult.cached) {
        const cachedItems = (await evidenceService.getEvidenceForProfile(userId, { limit: 100 }))
          .filter((item) => String(item.provider || "").toLowerCase() === "x"
            && item.connection_id === connection.id);
        return {
          provider,
          connection,
          profile: cachedItems.find((item) => item.evidence_type === "profile") || null,
          activity: cachedItems.filter((item) => item.evidence_type === "activity"),
          evidenceItems: cachedItems,
          evidenceEdges: [],
          cached: true,
        };
      }
      xSyncStarted = true;
      result = { provider, connection: { provider, status: "ready", connected: true }, ...xResult };
    } else {
      result = await connector.sync(context);
    }

    const normalized = normalizeConnectorPayload({
      provider,
      profile: result.profile?.error ? null : result.profile,
      activity: Array.isArray(result.activity)
        ? result.activity
        : result.activity?.error ? [] : [result.activity],
      metadata: { ...context, fetchedAt: new Date().toISOString() },
    });

    const itemsToSave = [];

    if (normalized.profile) {
      itemsToSave.push({
        ...normalized.profile,
        profileId: userId,
        connectionId: connection.id,
      });
    }

    if (normalized.activity?.length) {
      normalized.activity.forEach((item) => {
        itemsToSave.push({
          ...item,
          profileId: userId,
          connectionId: connection.id,
        });
      });
    }

    const evidenceItems = await evidenceService.saveEvidenceItems(itemsToSave);
    const profileItem = evidenceItems.find((item) => item.evidence_type === "profile");
    const edges = [];

    evidenceItems
      .filter((item) => item.evidence_type === "activity")
      .forEach((activityItem) => {
        if (!profileItem) return;
        edges.push({
          id: `${profileItem.id}:${activityItem.id}:generated`,
          sourceId: profileItem.id,
          targetId: activityItem.id,
          relation: "generated",
          metadata: {
            provider,
            connectionId: connection.id,
            platformUserId: connection.platform_user_id,
          },
        });
      });

    const evidenceEdges = edges.length
      ? await evidenceService.saveEvidenceEdges(edges)
      : [];

    if (provider === "x") {
      const { error: finishError } = await supabase.rpc("finish_x_api_sync", {
        p_connection_id: connection.id,
        p_succeeded: true,
      });
      if (finishError) throw new Error(`X evidence was fetched, but its refresh window could not be saved: ${finishError.message}`);
      xSyncStarted = false;
    }

    return {
      provider,
      connection,
      profile: normalized.profile,
      activity: normalized.activity,
      activityError: result.activityError || null,
      evidenceItems,
      evidenceEdges,
      raw: result,
    };
  } catch (error) {
    if (provider === "x" && xSyncStarted) {
      const { error: finishError } = await supabase.rpc("finish_x_api_sync", {
        p_connection_id: connection.id,
        p_succeeded: false,
      });
      if (finishError) {
        throw new Error(`${error?.message || "X evidence sync failed."} The refresh lock could not be released: ${finishError.message}`);
      }
    }
    throw error;
  }
}

export async function syncAllUserConnectorEvidence(userId) {
  if (!userId) throw new Error("userId is required");

  const { data: connections, error } = await supabase
    .from("connections")
    .select("*")
    .eq("user_id", userId)
    .eq("auth_status", "active");

  if (error) throw error;

  const results = await Promise.allSettled(
    (connections || []).map((connection) => syncUserConnectorEvidence(
      userId,
      connection.provider === "twitter" ? "x" : connection.provider,
    ))
  );

  return {
    connections: connections || [],
    results,
    failures: results.filter((result) => result.status === "rejected"),
  };
}

export function getRegisteredConnectors() {
  return listConnectors();
}
