import { supabase } from "../config/supabase";
import { recordProfileViewOnce } from "./profileViewTrackingService";

jest.mock("../config/supabase", () => ({
  __esModule: true,
  supabase: { from: jest.fn() },
}));

describe("recordProfileViewOnce", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("records only one profile view for concurrent attempts in the same session", async () => {
    let resolveInsert;
    const request = new Promise((resolve) => { resolveInsert = resolve; });
    const insert = jest.fn().mockReturnValue(request);
    supabase.from.mockReturnValue({ insert });

    const first = recordProfileViewOnce("viewer-a", "profile-a");
    const duplicate = recordProfileViewOnce("viewer-a", "profile-a");
    resolveInsert({ error: null });

    await expect(first).resolves.toEqual({ recorded: true });
    await expect(duplicate).resolves.toEqual({ recorded: false });
    expect(supabase.from).toHaveBeenCalledTimes(1);
    expect(insert).toHaveBeenCalledWith({ profile_id: "profile-a", viewer_id: "viewer-a" });
  });

  it("does not record self views or incomplete identities", async () => {
    await expect(recordProfileViewOnce("viewer-b", "viewer-b")).resolves.toEqual({ recorded: false });
    await expect(recordProfileViewOnce(null, "profile-b")).resolves.toEqual({ recorded: false });
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it("allows retry after a failed insert", async () => {
    const insert = jest.fn()
      .mockResolvedValueOnce({ error: new Error("temporary failure") })
      .mockResolvedValueOnce({ error: null });
    supabase.from.mockReturnValue({ insert });

    await expect(recordProfileViewOnce("viewer-c", "profile-c")).rejects.toThrow("temporary failure");
    await expect(recordProfileViewOnce("viewer-c", "profile-c")).resolves.toEqual({ recorded: true });
    expect(insert).toHaveBeenCalledTimes(2);
  });
});
