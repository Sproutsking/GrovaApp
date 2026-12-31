import socialConnectService, { getPlatformConfig, resolveProviderLinkState, validateProfileUrl } from './socialConnectService';
import { supabase } from "../config/supabase";
import xrcService, { XRC_EVENTS } from "../xrc";

jest.mock("../config/supabase", () => ({
  supabase: {
    auth: {
      getUser: jest.fn(),
      getSession: jest.fn(),
    },
    functions: {
      invoke: jest.fn(),
    },
    from: jest.fn(),
    rpc: jest.fn(),
  },
}));

jest.mock("../xrc", () => ({
  __esModule: true,
  default: { writeRecord: jest.fn().mockResolvedValue({ success: true }) },
  STREAM_TYPES: { XARC: "XARC" },
  XRC_EVENTS: {
    platformConnected: jest.fn((provider, connection) => ({ event: "platform_connected", provider, connection_id: connection?.id })),
    platformIdentityImported: jest.fn((provider, connection) => ({ event: "platform_identity_imported", provider, connection_id: connection?.id })),
    platformConnectionObserved: jest.fn((provider, connection) => ({ event: "platform_connection_observed", provider, connection_id: connection?.id })),
    platformDisconnected: jest.fn((provider, connection) => ({ event: "platform_disconnected", provider, connection_id: connection?.id })),
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  xrcService.writeRecord.mockResolvedValue({ success: true });
  XRC_EVENTS.platformConnected.mockImplementation((provider, connection) => ({
    event: "platform_connected", provider, connection_id: connection?.id,
  }));
  XRC_EVENTS.platformIdentityImported.mockImplementation((provider, connection) => ({
    event: "platform_identity_imported", provider, connection_id: connection?.id,
  }));
  XRC_EVENTS.platformConnectionObserved.mockImplementation((provider, connection) => ({
    event: "platform_connection_observed", provider, connection_id: connection?.id,
  }));
  XRC_EVENTS.platformDisconnected.mockImplementation((provider, connection) => ({
    event: "platform_disconnected", provider, connection_id: connection?.id,
  }));
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('getPlatformConfig', () => {
  it('keeps XRD account linking read-only', () => {
    expect(getPlatformConfig('x', { readOnly: true }).scopes).toBe('tweet.read users.read users.email offline.access');
    expect(getPlatformConfig('x', { readOnly: true }).scopes).not.toContain('tweet.write');
    expect(getPlatformConfig('x').provider).toBe('x');
    expect(getPlatformConfig('linkedin', { readOnly: true }).scopes).not.toContain('w_member_social');
  });

  it('uses Supabase OAuth providers for Twitch and Spotify connectors', () => {
    expect(getPlatformConfig('twitch')).toMatchObject({ provider: 'twitch', scopes: 'user:read:email' });
    expect(getPlatformConfig('spotify')).toMatchObject({ provider: 'spotify' });
    expect(getPlatformConfig('tiktok')).toBeNull();
    expect(socialConnectService._providerToPlatform('twitch')).toBe('twitch');
    expect(socialConnectService._providerToPlatform('spotify')).toBe('spotify');
    expect(socialConnectService._providerToPlatform('x')).toBe('x');
  });

  it('has OAuth configuration for each app connector backed by a Supabase provider', () => {
    ['x', 'facebook', 'instagram', 'linkedin', 'google', 'apple', 'github', 'gitlab', 'bitbucket', 'figma', 'notion', 'discord', 'twitch', 'spotify']
      .forEach((platform) => expect(getPlatformConfig(platform)).not.toBeNull());
    expect(getPlatformConfig('gitlab').scopes).toBe('read_user');
    expect(getPlatformConfig('figma').scopes).toBe('current_user:read');
    expect(getPlatformConfig('notion').provider).toBe('notion');
    expect(getPlatformConfig('bitbucket').provider).toBe('bitbucket');
    ['gitlab', 'bitbucket', 'figma', 'notion'].forEach((provider) => {
      expect(socialConnectService._providerToPlatform(provider)).toBe(provider);
    });
  });

  describe('validateProfileUrl', () => {
    it('accepts a specific HTTPS profile on the selected platform', () => {
      expect(validateProfileUrl('twitch', 'https://www.twitch.tv/sproutsking'))
        .toBe('https://www.twitch.tv/sproutsking');
    });

    it('rejects insecure, unrelated, and homepage-only URLs', () => {
      expect(() => validateProfileUrl('twitch', 'http://twitch.tv/sproutsking'))
        .toThrow('HTTPS');
      expect(() => validateProfileUrl('twitch', 'https://twitch.tv.attacker.example/sproutsking'))
        .toThrow('profile URL from');
      expect(() => validateProfileUrl('twitch', 'https://twitch.tv/'))
        .toThrow('specific public profile');
    });
  });

  it('preserves publishing scopes for existing distribution callers', () => {
    expect(getPlatformConfig('x').scopes).toContain('tweet.write');
    expect(getPlatformConfig('x').scopes).toContain('offline.access');
    expect(getPlatformConfig('x').scopes).not.toContain('users.email');
    expect(getPlatformConfig('facebook').scopes).toBe('email,public_profile,pages_show_list,pages_read_engagement,pages_manage_posts,instagram_basic');
    expect(getPlatformConfig('facebook', { readOnly: true }).scopes).toBe('email,public_profile');
    expect(getPlatformConfig('instagram')).toMatchObject({
      provider: 'instagram',
      directOAuth: true,
      scopes: 'instagram_business_basic,instagram_business_content_publish',
    });
    expect(getPlatformConfig('instagram', { readOnly: true }).scopes).toBe('instagram_business_basic');
    expect(getPlatformConfig('linkedin').scopes).toContain('w_member_social');
    expect(getPlatformConfig('unknown')).toBeNull();
  });
});

describe('resolveProviderLinkState', () => {
  it('does not treat a Supabase auth identity as publish-ready without a token', () => {
    const state = resolveProviderLinkState({
      platform: 'google',
      identities: [{ provider: 'google', identity_data: { email: 'user@example.com' } }],
      connections: {},
    });

    expect(state).toMatchObject({ alreadyConnected: false, source: 'supabase_identity' });
  });

  it('recognizes a direct connection only when it has a valid publishing token', () => {
    const state = resolveProviderLinkState({
      platform: 'x',
      identities: [],
      connections: { x: { provider: 'x', auth_status: 'active', hasValidToken: true } },
    });

    expect(state).toMatchObject({ alreadyConnected: true, source: 'connections_table' });
  });

  it('requires Instagram Business Login rather than reusing a legacy Facebook token', () => {
    const state = resolveProviderLinkState({
      platform: 'instagram',
      identities: [],
      connections: {
        instagram: {
          provider: 'instagram',
          connected_via: 'oauth_popup',
          auth_status: 'active',
          hasValidToken: true,
        },
      },
    });

    expect(state.alreadyConnected).toBe(false);
  });

  it('requires Facebook credentials to be migrated to server-encrypted storage', () => {
    const state = resolveProviderLinkState({
      platform: 'facebook',
      identities: [],
      connections: {
        facebook: {
          provider: 'facebook',
          connected_via: 'oauth_popup',
          auth_status: 'active',
          hasValidToken: true,
        },
      },
    });

    expect(state.alreadyConnected).toBe(false);
  });

  it('allows a sign-in identity with a missing token to be reconnected', () => {
    const state = resolveProviderLinkState({
      platform: 'x',
      identities: [{ provider: 'twitter', identity_data: { user_name: 'xuser' } }],
      connections: { x: { provider: 'x', auth_status: 'active', hasValidToken: false } },
    });

    expect(state).toMatchObject({ alreadyConnected: false, source: 'supabase_identity' });
  });

  it("preserves an explicitly revoked identity during automatic identity import", async () => {
    const connectionQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      upsert: jest.fn(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: "connection-x",
          auth_status: "revoked",
          platform_user_id: "xuser",
          connected_via: "supabase_identity",
        },
        error: null,
      }),
    };
    supabase.auth.getUser.mockResolvedValue({
      data: {
        user: {
          id: "user-1",
          identities: [{ provider: "twitter", id: "x-user", identity_data: { user_name: "xuser" } }],
        },
      },
    });
    supabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { app_metadata: { provider: "email" } }, provider_token: null } },
    });
    supabase.from.mockReturnValue(connectionQuery);

    await expect(socialConnectService.checkAndImportExistingIdentities("user-1"))
      .resolves.toEqual({});
    expect(connectionQuery.upsert).not.toHaveBeenCalled();
  });

  it("keeps an active X login identity linked without copying its login token into the browser database", async () => {
    const connectionQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      upsert: jest.fn(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: "connection-x",
          auth_status: "active",
          platform_user_id: "xuser",
          connected_via: "supabase_identity",
        },
        error: null,
      }),
    };
    supabase.auth.getUser.mockResolvedValue({
      data: {
        user: {
          id: "user-1",
          identities: [{ provider: "twitter", id: "x-user", identity_data: { user_name: "xuser" } }],
        },
      },
    });
    supabase.auth.getSession.mockResolvedValue({
      data: {
        session: {
          user: { app_metadata: { provider: "twitter" } },
          provider_token: "fresh-provider-token",
          provider_refresh_token: "fresh-refresh-token",
        },
      },
    });
    supabase.from.mockReturnValue(connectionQuery);

    await expect(socialConnectService.checkAndImportExistingIdentities("user-1"))
      .resolves.toEqual({ x: true });

    expect(supabase.from).not.toHaveBeenCalledWith("tokens");
    expect(connectionQuery.upsert).not.toHaveBeenCalled();
  });
});

describe('linkPlatform', () => {
  it('reopens OAuth for an existing connection whose publishing token is missing', async () => {
    supabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'user-1', identities: [] } },
      error: null,
    });
    jest.spyOn(socialConnectService, 'getConnections').mockResolvedValue({
      x: { id: 'connection-x', auth_status: 'active', hasValidToken: false },
    });
    const popup = jest.spyOn(socialConnectService, '_openOAuthPopup')
      .mockResolvedValue({ platform: 'x', platformUserId: 'x-user' });

    await expect(socialConnectService.linkPlatform('user-1', 'x'))
      .resolves.toEqual({ platform: 'x', platformUserId: 'x-user' });

    expect(popup).toHaveBeenCalledWith(
      'user-1',
      'x',
      expect.objectContaining({ provider: 'x' }),
      undefined,
    );
  });

  it("can defer evidence sync for callers that perform their own refresh", async () => {
    supabase.auth.getUser.mockResolvedValue({
      data: { user: { id: "user-1", identities: [] } },
      error: null,
    });
    jest.spyOn(socialConnectService, "getConnections").mockResolvedValue({});
    const popup = jest.spyOn(socialConnectService, "_openOAuthPopup")
      .mockResolvedValue({ platform: "x", platformUserId: "x-user" });

    await socialConnectService.linkPlatform("user-1", "x", { skipEvidenceSync: true });

    expect(popup).toHaveBeenCalledWith(
      "user-1",
      "x",
      expect.objectContaining({ provider: "x" }),
      undefined,
      { skipEvidenceSync: true },
    );
  });
});

describe('getConnections', () => {
  it('uses the readiness RPC and never reads access-token rows in the browser', async () => {
    const connectionQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockResolvedValue({
        data: [
          { id: 'facebook-connection', provider: 'facebook', auth_status: 'active', connected_via: 'facebook_secure_oauth' },
          { id: 'instagram-connection', provider: 'instagram', auth_status: 'active', connected_via: 'oauth_popup' },
        ],
        error: null,
      }),
    };
    supabase.from.mockReturnValue(connectionQuery);
    supabase.rpc.mockResolvedValue({
      data: [
        { provider: 'facebook', has_valid_token: true },
        { provider: 'instagram', has_valid_token: true },
      ],
      error: null,
    });
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1', identities: [] } }, error: null });

    const connections = await socialConnectService.getConnections('user-1');

    expect(connections.facebook.hasValidToken).toBe(true);
    expect(connections.instagram.hasValidToken).toBe(false);
    expect(supabase.from).toHaveBeenCalledTimes(1);
    expect(supabase.from).toHaveBeenCalledWith('connections');
    expect(supabase.rpc).toHaveBeenCalledWith('get_distribution_connection_states', { p_user_id: 'user-1' });
  });

  it("keeps an X login identity connected when posting permission has not been granted", async () => {
    const connectionQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockResolvedValue({
        data: [],
        error: null,
      }),
    };
    supabase.from.mockReturnValue(connectionQuery);
    supabase.rpc.mockResolvedValue({ data: [], error: null });
    supabase.auth.getUser.mockResolvedValue({
      data: {
        user: {
          id: "user-1",
          identities: [{
            provider: "twitter",
            id: "x-provider-id",
            identity_data: { sub: "x-provider-id", user_name: "xuser" },
          }],
        },
      },
      error: null,
    });

    await expect(socialConnectService.getConnections("user-1")).resolves.toMatchObject({
      x: {
        provider: "x",
        platform_user_id: "xuser",
        auth_status: "active",
        connected_via: "supabase_identity",
        hasValidToken: false,
        authIdentityLinked: true,
      },
    });
  });
});

describe('_storeConnection', () => {
  it("does not permit X credentials to be written through the browser client", async () => {
    await expect(socialConnectService._storeConnection(
      "user-1",
      "x",
      "xuser",
      "access-token",
      "refresh-token",
    )).rejects.toThrow("X credentials must be stored by the secure X connection service.");
    expect(supabase.from).not.toHaveBeenCalledWith("tokens");
  });

  it('inserts the provider token when no token row exists without requiring an ON CONFLICT constraint', async () => {
    const connectionQuery = {
      upsert: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({ data: { id: 'connection-discord' }, error: null }),
    };
    const tokenQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
      insert: jest.fn().mockResolvedValue({ error: null }),
    };
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    supabase.from.mockImplementation((table) => table === 'connections' ? connectionQuery : tokenQuery);

    await expect(socialConnectService._storeConnection('user-1', 'discord', 'discord-user', 'access-token', 'refresh-token'))
      .resolves.toEqual({ id: 'connection-discord' });
    expect(xrcService.writeRecord).toHaveBeenCalledWith(
      "XARC",
      { event: "platform_connected", provider: "discord", connection_id: "connection-discord" },
      "user-1",
    );

    expect(tokenQuery.insert).toHaveBeenCalledWith({
      connection_id: 'connection-discord',
      encrypted_token: 'access-token',
      refresh_token: 'refresh-token',
      expires_at: null,
      revoked: false,
    });
  });
});

describe("secure X connection management", () => {
  it("sends X credentials only to the authenticated server function", async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
    supabase.functions.invoke.mockResolvedValue({
      data: {
        success: true,
        connection: { id: "connection-x", provider: "x", platform_user_id: "xuser" },
      },
      error: null,
    });

    await socialConnectService._storeXConnection("user-1", {
      accessToken: "private-access-token",
      refreshToken: "private-refresh-token",
      expiresIn: 7200,
    });

    expect(supabase.functions.invoke).toHaveBeenCalledWith("x-social-connection", {
      body: {
        action: "authorize",
        accessToken: "private-access-token",
        refreshToken: "private-refresh-token",
        expiresIn: 7200,
      },
    });
    expect(supabase.from).not.toHaveBeenCalledWith("tokens");
  });

  it("revokes X credentials through the server function without unlinking its auth identity", async () => {
    const connectionQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: { id: "connection-x", provider: "x", auth_status: "active" },
        error: null,
      }),
    };
    supabase.from.mockReturnValue(connectionQuery);
    supabase.functions.invoke.mockResolvedValue({ data: { success: true }, error: null });

    await expect(socialConnectService.unlinkPlatform("user-1", "x")).resolves.toBe(true);

    expect(supabase.functions.invoke).toHaveBeenCalledWith("x-social-connection", {
      body: { action: "unlink" },
    });
    expect(supabase.from).not.toHaveBeenCalledWith("tokens");
  });
});

describe("ensurePlatformConnectionHistory", () => {
  it("records persisted platform links once without copying external account identifiers", async () => {
    const connections = [
      { id: "connection-github", provider: "github", auth_status: "active", connected_via: "oauth_popup", platform_user_id: "private-handle" },
      { id: "connection-linkedin", provider: "linkedin", auth_status: "active", connected_via: "oauth_popup", platform_user_id: "private-name" },
    ];
    const connectionQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockResolvedValue({ data: connections, error: null }),
    };
    const recordsQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
      limit: jest.fn().mockResolvedValue({
        data: [{ payload: { event: "platform_connected", connection_id: "connection-github" } }],
        error: null,
      }),
    };
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
    supabase.from.mockImplementation((table) => table === "connections" ? connectionQuery : recordsQuery);

    await expect(socialConnectService.ensurePlatformConnectionHistory("user-1"))
      .resolves.toEqual({ observed: 1, alreadyTracked: 1, skipped: 0 });

    expect(XRC_EVENTS.platformConnectionObserved).toHaveBeenCalledWith("linkedin", connections[1]);
    expect(xrcService.writeRecord).toHaveBeenCalledWith(
      "XARC",
      { event: "platform_connection_observed", provider: "linkedin", connection_id: "connection-linkedin" },
      "user-1",
    );
    expect(xrcService.writeRecord.mock.calls[0][1]).not.toHaveProperty("platform_user_id");
  });

  it("refuses to reconcile another user's connections", async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: "other-user" } }, error: null });

    await expect(socialConnectService.ensurePlatformConnectionHistory("user-1"))
      .rejects.toThrow("Only the signed-in profile");
    expect(supabase.from).not.toHaveBeenCalled();
  });
});

describe('OAuth callback URL', () => {
  it('uses the app-bundled OAuth client for X instead of loading Supabase from a popup CDN import', () => {
    const html = socialConnectService._buildLinkPopupHTML('x', getPlatformConfig('x'), 'nonce-123');

    expect(html).toContain("Connect X (Twitter)");
    expect(html).not.toContain("cdn.jsdelivr.net");
    expect(html).not.toContain("signInWithOAuth");
  });

  it('uses Instagram Business Login directly instead of Facebook OAuth', () => {
    const html = socialConnectService._buildLinkPopupHTML('instagram', getPlatformConfig('instagram'), 'nonce-ig');

    expect(html).toContain('https://www.instagram.com/oauth/authorize');
    expect(html).toContain('instagram_business_basic,instagram_business_content_publish');
    expect(html).toContain('response_type: "code"');
    expect(html).not.toContain('signInWithOAuth');
    expect(html).toContain('state: nonce');
  });

});
