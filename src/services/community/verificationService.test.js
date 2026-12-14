import { supabase } from "../config/supabase";
import verificationService from "./verificationService";

jest.mock("../config/supabase", () => {
  const query = {
    select: jest.fn(),
    eq: jest.fn(),
    maybeSingle: jest.fn(),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  return {
    supabase: {
      rpc: jest.fn(),
      from: jest.fn(() => query),
    },
  };
});

describe("verificationService panel cache", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    supabase.rpc.mockResolvedValue({ data: { configured: false }, error: null });
    supabase.from.mockImplementation(() => ({
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
      limit: jest.fn().mockResolvedValue({ data: [], error: null }),
    }));
  });

  it("reuses a panel load for the same member and reloads after invalidation", async () => {
    const options = { userId: "member-1" };

    await Promise.all([
      verificationService.getPanel("cache-community", options),
      verificationService.getPanel("cache-community", options),
    ]);
    expect(supabase.rpc).toHaveBeenCalledTimes(1);
    expect(verificationService.getCachedPanel("cache-community", options)).toEqual({ configured: false });

    await verificationService.getPanel("cache-community", options);
    expect(supabase.rpc).toHaveBeenCalledTimes(1);

    verificationService.invalidatePanel("cache-community", options.userId);
    await verificationService.getPanel("cache-community", options);
    expect(supabase.rpc).toHaveBeenCalledTimes(2);
  });

  it("does not share per-member completion state between users", async () => {
    await verificationService.getPanel("member-state-community", { userId: "member-1" });
    await verificationService.getPanel("member-state-community", { userId: "member-2" });

    expect(supabase.rpc).toHaveBeenCalledTimes(2);
  });

  it("loads an enabled standalone rules panel when verification itself is disabled", async () => {
    supabase.rpc.mockResolvedValue({
      data: {
        configured: false,
        config: {
          rulesPanelEnabled: true,
          rulesPanelChannelId: "rules-channel",
          rulesPanel: {
            title: "Community rules",
            items: [{ id: "rule-1", title: "Be respectful", body: "Treat members kindly." }],
          },
        },
        completions: [],
      },
      error: null,
    });

    const panel = await verificationService.getPanel("standalone-rules-community", {
      userId: "new-member",
    });

    expect(panel).toMatchObject({
      configured: true,
      rulesPanelEnabled: true,
      rulesPanelChannelId: "rules-channel",
      rulesPanel: {
        title: "Community rules",
        items: [{ id: "rule-1", title: "Be respectful", body: "Treat members kindly." }],
      },
    });
  });
});
