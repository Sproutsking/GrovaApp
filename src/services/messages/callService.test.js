import callService from "./callService";
import { supabase } from "../config/supabase";

describe("callService missed-call events", () => {
  let emitSpy;

  beforeEach(() => {
    callService._userId = "callee";
    callService._activeCallId = null;
    callService._lastIncoming = { callId: "call-1", callerId: "caller" };
    callService._callRole = "callee";
    callService._handledCallEnds.clear();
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
      { callId: "call-1", endedBy: "caller", status: "ended" },
      { callId: "call-1", endedBy: "caller", status: "declined" },
      { callId: "call-1", endedBy: "callee", status: "no_answer" },
    ].forEach((event) => callService._onCallEnd(event));

    expect(emitSpy).not.toHaveBeenCalledWith("missed_call", expect.anything());
  });

  it("counts a timeout once and emits one callee missed-call event", async () => {
    callService.timeoutCall = callService.timeoutCall.bind(callService);
    jest.spyOn(callService, "_broadcastToUser").mockResolvedValue(undefined);
    jest.spyOn(supabase, "from").mockReturnValue({
      update: () => ({ eq: async () => ({ error: null }) }),
    });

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
});
