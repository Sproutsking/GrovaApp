import { syncUserConnectorEvidence } from "./connectorService";
import { supabase } from "../config/supabase";
import { getConnector } from "./connectorRegistry";
import { normalizeConnectorPayload } from "./evidenceNormalizer";
import evidenceService from "./evidenceService";

jest.mock("../config/supabase", () => ({
  supabase: {
    from: jest.fn(),
    rpc: jest.fn(),
    auth: {
      getUser: jest.fn(),
    },
    functions: {
      invoke: jest.fn(),
    },
  },
}));

jest.mock("./connectorRegistry", () => ({
  getConnector: jest.fn(),
  listConnectors: jest.fn(() => []),
  registerConnector: jest.fn(),
}));

jest.mock("./evidenceNormalizer", () => ({
  normalizeConnectorPayload: jest.fn(),
}));

jest.mock("./evidenceService", () => ({
  __esModule: true,
  default: {
    getEvidenceForProfile: jest.fn(),
    saveEvidenceItems: jest.fn(),
    saveEvidenceEdges: jest.fn(),
  },
}));

jest.mock("./connectors", () => ({
  registerDefaultConnectors: jest.fn(),
}));

function mockConnection(provider = "x") {
  const connectionQuery = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    in: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    maybeSingle: jest.fn().mockResolvedValue({
      data: { id: "connection-x", provider, platform_user_id: "sprouts", connected_via: "oauth" },
      error: null,
    }),
  };
  supabase.from.mockReturnValue(connectionQuery);
}

describe("syncUserConnectorEvidence X refresh policy", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockConnection();
    supabase.auth.getUser.mockResolvedValue({
      data: { user: { id: "user-1", identities: [{ provider: "x", identity_data: {} }] } },
      error: null,
    });
    getConnector.mockReturnValue({ sync: jest.fn() });
  });

  it("returns saved evidence from cache without calling X during the 24-hour window", async () => {
    const cachedProfile = {
      id: "evidence-x-profile",
      provider: "x",
      connection_id: "connection-x",
      evidence_type: "profile",
    };
    supabase.functions.invoke.mockResolvedValue({ data: { cached: true }, error: null });
    evidenceService.getEvidenceForProfile.mockResolvedValue([
      cachedProfile,
      { id: "other-profile", provider: "github", connection_id: "connection-github", evidence_type: "profile" },
    ]);

    const result = await syncUserConnectorEvidence("user-1", "x");

    expect(result).toMatchObject({ cached: true, profile: cachedProfile, evidenceItems: [cachedProfile] });
    expect(getConnector().sync).not.toHaveBeenCalled();
    expect(supabase.functions.invoke).toHaveBeenCalledWith("sync-x-evidence", {
      body: { connectionId: "connection-x" },
    });
    expect(supabase.from).toHaveBeenCalledTimes(1);
  });

  it("blocks provider reads when the global daily budget is exhausted", async () => {
    supabase.functions.invoke.mockResolvedValue({
      data: { error: "The app-wide daily X API read budget has been reached." },
      error: null,
    });

    await expect(syncUserConnectorEvidence("user-1", "x"))
      .rejects.toThrow("The app-wide daily X API read budget has been reached.");
    expect(getConnector().sync).not.toHaveBeenCalled();
    expect(evidenceService.getEvidenceForProfile).not.toHaveBeenCalled();
    expect(supabase.from).toHaveBeenCalledTimes(1);
  });

  it("routes the Supabase twitter provider alias through the X server function", async () => {
    mockConnection("twitter");
    supabase.functions.invoke.mockResolvedValue({ data: { cached: true }, error: null });
    evidenceService.getEvidenceForProfile.mockResolvedValue([]);

    const result = await syncUserConnectorEvidence("user-1", "twitter");

    expect(result).toMatchObject({ provider: "x", connection: { provider: "twitter" }, cached: true });
    expect(supabase.functions.invoke).toHaveBeenCalledWith("sync-x-evidence", {
      body: { connectionId: "connection-x" },
    });
  });

  it("refreshes and persists X evidence without loading the provider token in the connector service", async () => {
    const rawProfile = { id: "x-user-id", username: "sprouts" };
    const rawActivity = [{ id: "x-post-id", text: "hello" }];
    const normalizedProfile = { id: "profile-evidence", evidence_type: "profile" };
    const normalizedActivity = [{ id: "activity-evidence", evidence_type: "activity" }];
    const savedItems = [normalizedProfile, ...normalizedActivity];
    supabase.functions.invoke.mockResolvedValue({
      data: { profile: rawProfile, activity: rawActivity, activityError: "X timeline unavailable", cached: false },
      error: null,
    });
    supabase.rpc.mockResolvedValue({ data: null, error: null });
    normalizeConnectorPayload.mockReturnValue({
      profile: normalizedProfile,
      activity: normalizedActivity,
    });
    evidenceService.saveEvidenceItems.mockResolvedValue(savedItems);
    evidenceService.saveEvidenceEdges.mockResolvedValue([]);

    const result = await syncUserConnectorEvidence("user-1", "x");

    expect(result.evidenceItems).toEqual(savedItems);
    expect(result.activityError).toBe("X timeline unavailable");
    expect(supabase.functions.invoke).toHaveBeenCalledWith("sync-x-evidence", {
      body: { connectionId: "connection-x" },
    });
    expect(supabase.from).toHaveBeenCalledTimes(1);
    expect(supabase.rpc).toHaveBeenCalledWith("finish_x_api_sync", {
      p_connection_id: "connection-x",
      p_succeeded: true,
    });
    expect(normalizeConnectorPayload).toHaveBeenCalledWith(expect.objectContaining({
      provider: "x",
      profile: rawProfile,
      activity: rawActivity,
    }));
  });
});
