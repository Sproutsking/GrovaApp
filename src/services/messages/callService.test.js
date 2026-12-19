import { supabase } from "../config/supabase";
import callService from "./callService";

jest.mock("../config/supabase", () => ({
  supabase: {
    rpc: jest.fn(),
    from: jest.fn(),
  },
}));

describe("callService missed-call events", () => {
  let emitSpy;

  beforeEach(() => {
    supabase.rpc.mockReset();
    supabase.rpc.mockResolvedValue({ data: false, error: null });
    callService._userId = "callee";
    callService._activeCallId = null;
    callService._lastIncoming = { callId: "call-1", callerId: "caller" };
    callService._callRole = "callee";
    callService._handledCallEnds.clear();
    callService._state = "idle";
    emitSpy = jest.spyOn(callService, "emit");
    jest.spyOn(callService, "_clearRingTimeout").mockImplementation(() => {});
    jest.spyOn(callService, "_cleanupPeer").mockImplementation(() => {});
    jest.spyOn(callService, "_resetState").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    callService._userId = null;
    callService._activeCallId = null;
    callService._lastIncoming = null;
    callService._callRole = null;
    callService._handledCallEnds.clear();
    callService._state = "idle";
  });

  it("notifies the callee when the caller ends an unanswered call", () => {
    callService._onCallEnd({
      callId: "call-1",
      senderId: "caller",
      endedBy: "caller",
      status: "no_answer",
    });

    expect(emitSpy).toHaveBeenCalledWith("missed_call", { callId: "call-1" });
  });

  it("does not count answered, declined, or self-ended calls as missed", () => {
    [
      { callId: "call-1", endedBy: "caller", status: "ended" },
      { callId: "call-1", endedBy: "caller", status: "declined" },
      { callId: "call-1", endedBy: "callee", status: "no_answer" },
    ].forEach((event) => {
      callService._onCallEnd(event);
    });

    expect(emitSpy).not.toHaveBeenCalledWith("missed_call", expect.anything());
  });

  it("counts a timeout once and emits one callee missed-call event", async () => {
    supabase.rpc.mockResolvedValue({ data: [], error: null });
    jest.spyOn(callService, "_broadcastToUser").mockResolvedValue(undefined);

    await callService.timeoutCall("call-1", "caller");

    expect(emitSpy).toHaveBeenCalledWith("missed_call", { callId: "call-1", local: true });
  });

  it("ignores stale and duplicate call-end events", () => {
    const event = { callId: "call-1", endedBy: "caller", calleeId: "callee", status: "no_answer" };
    callService._onCallEnd({ ...event, callId: "old-call" });
    callService._onCallEnd(event);
    callService._onCallEnd(event);

    expect(emitSpy).toHaveBeenCalledTimes(2);
    expect(emitSpy).toHaveBeenCalledWith("missed_call", { callId: "call-1" });
  });

  it("ignores call-end events for a different call", () => {
    callService._onCallEnd({
      callId: "another-call",
      senderId: "attacker",
      endedBy: "attacker",
      status: "no_answer",
    });

    expect(emitSpy).not.toHaveBeenCalledWith("call_ended", expect.anything());
  });

  it("uses the authorized caller profile instead of incoming payload identity", async () => {
    const activeCall = {
      id: "call-1",
      caller_id: "caller",
      callee_ids: ["callee"],
      status: "answered",
      call_type: "audio",
      group_name: "Authorized group",
    };
    const callerProfile = {
      id: "caller",
      full_name: "Verified Profile",
      username: "verified",
      avatar_id: "trusted-avatar",
    };
    jest.spyOn(supabase, "from").mockImplementation((table) => ({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          maybeSingle: jest.fn().mockResolvedValue({
            data: table === "active_calls" ? activeCall : callerProfile,
            error: null,
          }),
        })),
      })),
    }));
    jest.spyOn(callService, "_broadcastToUser").mockResolvedValue(true);

    await callService._onIncomingCall({
      callId: "call-1",
      callerId: "caller",
      senderId: "caller",
      callerName: "Impersonated Contact",
      callerAvatarId: "attacker-avatar",
      callType: "video",
      groupName: "Spoofed group",
    });

    expect(emitSpy).toHaveBeenCalledWith(
      "incoming_call",
      expect.objectContaining({
        callerName: "Verified Profile",
        callerAvatarId: "trusted-avatar",
        callType: "audio",
        groupName: "Authorized group",
      }),
    );
    expect(emitSpy).not.toHaveBeenCalledWith(
      "incoming_call",
      expect.objectContaining({ callerName: "Impersonated Contact" }),
    );
  });

  it("uses a neutral identity when the authorized caller profile cannot be loaded", async () => {
    jest.spyOn(supabase, "from").mockImplementation((table) => ({
      select: jest.fn(() => ({
        eq: jest.fn(() => ({
          maybeSingle: jest.fn().mockResolvedValue(table === "active_calls"
            ? {
              data: {
                id: "call-1",
                caller_id: "caller",
                callee_ids: ["callee"],
                status: "ringing",
                call_type: "audio",
              },
              error: null,
            }
            : { data: null, error: { message: "Profile lookup failed" } }),
        })),
      })),
    }));
    jest.spyOn(callService, "_broadcastToUser").mockResolvedValue(true);
    jest.spyOn(console, "warn").mockImplementation(() => {});

    await callService._onIncomingCall({
      callId: "call-1",
      callerId: "caller",
      callerName: "Impersonated Contact",
      callerAvatarId: "attacker-avatar",
    });

    expect(emitSpy).toHaveBeenCalledWith(
      "incoming_call",
      expect.objectContaining({
        callerName: "Caller",
        callerAvatarId: null,
      }),
    );
  });

  describe("server-authorized lifecycle", () => {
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
    jest.spyOn(callService, "_ensureOutboundChannel").mockResolvedValue(undefined);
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
      p_group_id: null,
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

  it("sends the authorized group context with group-call invitations", async () => {
    supabase.rpc.mockResolvedValue({ data: ["group-member"], error: null });

    await callService.startCall({
      callId: "group_call_123",
      calleeIds: ["group-member"],
      callType: "video",
      groupName: "Team",
      groupId: "group-123",
    });

    expect(supabase.rpc).toHaveBeenCalledWith("start_call_invitation", {
      p_call_id: "group_call_123",
      p_callee_ids: ["group-member"],
      p_call_type: "video",
      p_group_name: "Team",
      p_group_id: "group-123",
    });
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

  it("declines one group invitation without ending the shared call", async () => {
    supabase.rpc.mockResolvedValue({ data: "caller", error: null });

    await callService.declineGroupCallInvitation("group-call-1");

    expect(supabase.rpc).toHaveBeenCalledWith("decline_group_call_invitation", {
      p_call_id: "group-call-1",
    });
    expect(callService._broadcastToUser).toHaveBeenCalledWith(
      "caller",
      "call_participant_declined",
      expect.objectContaining({ callId: "group-call-1" }),
    );
  });
  });
});
