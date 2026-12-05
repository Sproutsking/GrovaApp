import { supabase } from "../config/supabase";
import callService from "./callService";

jest.mock("../config/supabase", () => ({
  supabase: {
    rpc: jest.fn(),
  },
}));

describe("callService missed-call events", () => {
  let emitSpy;

  beforeEach(() => {
    callService._userId = "callee";
    callService._activeCallId = null;
    emitSpy = jest.spyOn(callService, "emit");
    jest.spyOn(callService, "_clearRingTimeout").mockImplementation(() => {});
    jest.spyOn(callService, "_cleanupPeer").mockImplementation(() => {});
    jest.spyOn(callService, "_resetState").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    callService._userId = null;
    callService._activeCallId = null;
  });

  it("notifies the callee when the caller ends an unanswered call", () => {
    callService._onCallEnd({
      callId: "call-1",
      endedBy: "caller",
      status: "no_answer",
    });

    expect(emitSpy).toHaveBeenCalledWith("missed_call", { callId: "call-1" });
  });

  it("does not count answered, declined, or self-ended calls as missed", () => {
    [
      { callId: "call-answered", endedBy: "caller", status: "ended" },
      { callId: "call-declined", endedBy: "caller", status: "declined" },
      { callId: "call-self", endedBy: "callee", status: "no_answer" },
    ].forEach((event) => callService._onCallEnd(event));

    expect(emitSpy).not.toHaveBeenCalledWith("missed_call", expect.anything());
  });
});

describe("callService server-authorized lifecycle", () => {
  beforeEach(() => {
    supabase.rpc.mockReset();
    supabase.rpc.mockResolvedValue({ data: null, error: null });
    callService._userId = "caller";
    callService._activeCallId = null;
    callService._state = "idle";
    jest.spyOn(callService, "_broadcastToUser").mockResolvedValue(undefined);
    jest.spyOn(callService, "_sendCallPush").mockResolvedValue(undefined);
    jest.spyOn(callService, "_sendCallCancellation").mockResolvedValue(undefined);
    jest.spyOn(callService, "_clearRingTimeout").mockImplementation(() => {});
    jest.spyOn(callService, "_cleanupPeer").mockImplementation(() => {});
    jest.spyOn(callService, "_resetState").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    callService._userId = null;
    callService._activeCallId = null;
    callService._state = "idle";
  });

  it("uses the server-validated recipient list when starting a call", async () => {
    supabase.rpc.mockResolvedValue({
      data: ["validated-callee"],
      error: null,
    });

    await callService.startCall({
      callId: "call_1234_abcd",
      calleeId: "requested-callee",
      callerProfile: { full_name: "Caller" },
    });

    expect(supabase.rpc).toHaveBeenCalledWith("start_call_invitation", {
      p_call_id: "call_1234_abcd",
      p_callee_ids: ["requested-callee"],
      p_call_type: "audio",
      p_group_name: null,
    });
    expect(callService._broadcastToUser).toHaveBeenCalledWith(
      "validated-callee",
      "incoming_call",
      expect.objectContaining({ callId: "call_1234_abcd" }),
    );
    expect(callService._sendCallPush).toHaveBeenCalledWith(
      expect.objectContaining({ calleeId: "validated-callee" }),
    );
  });

  it("uses the caller returned by the authorization RPC when accepting", async () => {
    supabase.rpc.mockResolvedValue({ data: "verified-caller", error: null });

    await callService.answerCall("call_1234_abcd");

    expect(supabase.rpc).toHaveBeenCalledWith("accept_call_invitation", {
      p_call_id: "call_1234_abcd",
    });
    expect(callService._broadcastToUser).toHaveBeenCalledWith(
      "verified-caller",
      "call_answer",
      expect.objectContaining({ callId: "call_1234_abcd" }),
    );
  });

  it("does not send cancellation pushes to caller-provided recipients", async () => {
    supabase.rpc.mockResolvedValue({
      data: ["verified-callee"],
      error: null,
    });

    await callService.finishCallInvitation({
      callId: "call_1234_abcd",
      recipientIds: ["unverified-recipient"],
    });

    expect(callService._sendCallCancellation).toHaveBeenCalledTimes(1);
    expect(callService._sendCallCancellation).toHaveBeenCalledWith(
      "verified-callee",
      "call_1234_abcd",
    );
  });

  it("does not continue when call authorization fails", async () => {
    supabase.rpc.mockResolvedValue({
      data: null,
      error: { message: "Call unavailable" },
    });

    await expect(callService.answerCall("call_1234_abcd"))
      .rejects.toThrow("Call unavailable");
    expect(callService._broadcastToUser).not.toHaveBeenCalled();
  });
});
