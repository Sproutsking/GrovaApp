import { BaseConnector } from "../connectorBase";
import { normalizeConnectorPayload } from "../evidenceNormalizer";
import { registerConnector } from "../connectorRegistry";
import { CONNECTOR_DEFINITIONS } from "../../connectors/connectorRegistry";

export class ConnectedIdentityConnector extends BaseConnector {
  constructor(definition) {
    super({
      provider: definition.key,
      label: definition.name,
      supportedTypes: ["profile"],
      capabilities: ["connected-identity", "profile-link"],
    });
    this.definition = definition;
  }

  async fetchProfile(context = {}) {
    const identity = context.identityData || {};
    const identifier = context.profileId || context.username || context.handle;
    if (!identifier && !Object.keys(identity).length) return null;

    return {
      id: identity.sub || identity.id || identifier,
      username: identity.user_name || identity.username || identity.preferred_username
        || context.username || (identifier && !String(identifier).startsWith("http") ? identifier : null),
      name: identity.full_name || identity.name || identity.display_name || identity.login || null,
      url: identity.profile_url || identity.html_url || context.profileUrl
        || (identifier && String(identifier).startsWith("http") ? identifier : null),
      description: identity.bio || identity.description || null,
      avatar_url: identity.avatar_url || identity.profile_image_url || identity.picture || null,
      verified: identity.verified === true,
    };
  }

  async fetchActivity() {
    return [];
  }

  normalizeProfile(profile, context = {}) {
    return normalizeConnectorPayload({
      provider: this.provider,
      profile,
      metadata: {
        source: "connected_identity",
        connectionMode: context.connection?.connected_via || "oauth",
        verificationLevel: "standard",
      },
    }).profile;
  }

  normalizeActivity() {
    return null;
  }
}

export class GitHubConnector extends BaseConnector {
  constructor(options = {}) {
    super({
      provider: "github",
      label: "GitHub",
      supportedTypes: ["profile", "activity"],
      capabilities: ["public-profile", "public-activity"],
      defaultConfig: options,
    });

    this.fetcher = options.fetcher || fetch;
    this.baseUrl = options.baseUrl || "https://api.github.com";
  }

  async fetchProfile(context = {}) {
    const username = context.username || context.profileId || context.handle;
    if (!username) throw new Error("GitHub username is required");

    const response = await this.fetcher(`${this.baseUrl}/users/${encodeURIComponent(username)}`);
    if (!response.ok) {
      throw new Error(`GitHub profile lookup failed: ${response.status}`);
    }

    return response.json();
  }

  async fetchActivity(context = {}) {
    const username = context.username || context.profileId || context.handle;
    if (!username) return [];

    const response = await this.fetcher(`${this.baseUrl}/users/${encodeURIComponent(username)}/events/public?per_page=5`);
    if (!response.ok) {
      return [];
    }

    const data = await response.json();
    return Array.isArray(data) ? data : [];
  }

  normalizeProfile(profile, context = {}) {
    return normalizeConnectorPayload({
      provider: this.provider,
      profile,
      metadata: { source: "github", username: context.username || context.profileId || context.handle },
    }).profile;
  }

  normalizeActivity(activity, context = {}) {
    return normalizeConnectorPayload({
      provider: this.provider,
      activity: [activity],
      metadata: { source: "github", username: context.username || context.profileId || context.handle },
    }).activity[0];
  }
}

export class XConnector extends BaseConnector {
  constructor() {
    super({
      provider: "x",
      label: "X",
      supportedTypes: ["profile", "activity"],
      capabilities: ["oauth", "public-profile"],
    });
  }

  async sync() {
    throw new Error("X evidence reads must use the authenticated sync-x-evidence function.");
  }

  normalizeProfile(profile, context = {}) {
    return normalizeConnectorPayload({
      provider: this.provider,
      profile: {
        ...profile,
        username: profile.username || context.username || context.handle || profile.id,
        name: profile.name || profile.username || context.username || context.handle,
        verified: Boolean(profile.verified || profile.verified_type),
      },
      metadata: { source: "x", username: context.username || context.handle || profile.username },
    }).profile;
  }

  normalizeActivity(activity, context = {}) {
    return normalizeConnectorPayload({
      provider: this.provider,
      activity: [{
        ...activity,
        title: activity.text || activity.title || "X post",
        text: activity.text || null,
        created_at: activity.created_at || activity.createdAt || null,
      }],
      metadata: { source: "x", username: context.username || context.handle || null },
    }).activity[0];
  }
}

export function registerDefaultConnectors() {
  registerConnector(new GitHubConnector());
  registerConnector(new XConnector());

  Object.values(CONNECTOR_DEFINITIONS).forEach((definition) => {
    if (!['github', 'x'].includes(definition.key)) {
      registerConnector(new ConnectedIdentityConnector(definition));
    }
  });
}
