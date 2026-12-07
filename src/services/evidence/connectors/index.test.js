import { getConnector, listConnectors } from "../connectorRegistry";
import { CONNECTOR_DEFINITIONS } from "../../connectors/connectorRegistry";
import { registerDefaultConnectors, XConnector } from "./index";

describe("evidence connector coverage", () => {
  beforeEach(() => {
    registerDefaultConnectors();
  });

  it("registers an evidence connector for every declared platform", () => {
    Object.keys(CONNECTOR_DEFINITIONS).forEach((provider) => {
      expect(getConnector(provider)).toBeDefined();
    });

    expect(listConnectors()).toHaveLength(Object.keys(CONNECTOR_DEFINITIONS).length);
  });

  it("uses provider identity metadata instead of fabricating an external profile", async () => {
    const connector = getConnector("instagram");
    const result = await connector.sync({
      profileId: "instagram-user",
      identityData: {
        sub: "instagram-user",
        username: "sprouts",
        full_name: "Sprouts",
        picture: "https://images.example/instagram-avatar.jpg",
      },
    });

    expect(result.profile).toMatchObject({
      id: "instagram-user",
      username: "sprouts",
      name: "Sprouts",
      verified: false,
    });
    expect(result.activity).toEqual([]);
    expect(result.profile.avatar_url).toBe("https://images.example/instagram-avatar.jpg");
  });

  it("preserves X profile image URLs when normalizing server-fetched evidence", () => {
    const connector = new XConnector();
    const evidence = connector.normalizeProfile({
      id: "x-user-1",
      username: "sprouts",
      name: "Sprouts",
      profile_image_url: "https://images.example/x-avatar.jpg",
    }, { username: "sprouts" });

    expect(evidence.metadata.avatarUrl).toBe("https://images.example/x-avatar.jpg");
  });

  it("requires the authenticated Edge Function for X evidence reads", async () => {
    const connector = new XConnector();
    await expect(connector.sync({ accessToken: "provider-token" }))
      .rejects.toThrow("authenticated sync-x-evidence function");
  });
});
