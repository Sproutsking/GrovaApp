import { supabase } from "../config/supabase";
import { getRealtimeKitCallToken } from "./realtimeKitCallService";

jest.mock("../config/supabase", () => ({
  supabase: {
    functions: {
      invoke: jest.fn(),
    },
  },
}));

describe("RealtimeKit call token service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("requests a token only for a valid call ID", async () => {
    supabase.functions.invoke.mockResolvedValue({
      data: { authToken: "participant-token", meetingId: "room-id" },
      error: null,
    });

    await expect(getRealtimeKitCallToken("call-123")).resolves.toEqual({
      authToken: "participant-token",
      meetingId: "room-id",
    });
    expect(supabase.functions.invoke).toHaveBeenCalledWith("realtimekit-call-token", {
      body: { callId: "call-123" },
    });
  });

  it("rejects invalid call IDs without invoking the function", async () => {
    await expect(getRealtimeKitCallToken("")).rejects.toThrow("A valid call ID is required");
    expect(supabase.functions.invoke).not.toHaveBeenCalled();
  });

  it("surfaces authorization errors and invalid token responses", async () => {
    supabase.functions.invoke.mockResolvedValueOnce({
      data: null,
      error: { message: "Call unavailable" },
    });
    await expect(getRealtimeKitCallToken("call-123")).rejects.toThrow("Call unavailable");

    supabase.functions.invoke.mockResolvedValueOnce({ data: {}, error: null });
    await expect(getRealtimeKitCallToken("call-123")).rejects.toThrow(
      "did not return a participant token",
    );
  });
});
