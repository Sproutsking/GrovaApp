import { createCallRetry } from "./callRetry";

describe("createCallRetry", () => {
  it("creates a fresh outgoing call to the original caller", () => {
    const retry = createCallRetry({
      callId: "finished-call",
      callType: "video",
      callerId: "caller-1",
      callerName: "Caller",
      callerAvatarId: "avatar-1",
    });

    expect(retry).toEqual(expect.objectContaining({
      type: "video",
      outgoing: true,
      calleeId: "caller-1",
      user: {
        id: "caller-1",
        full_name: "Caller",
        avatar_id: "avatar-1",
      },
    }));
    expect(retry.callId).not.toBe("finished-call");
  });

  it("preserves group participants and rejects calls without a retry target", () => {
    const participants = [{ id: "member-1" }, { id: "member-2" }];

    expect(createCallRetry({ type: "group", participants })).toEqual(
      expect.objectContaining({ outgoing: true, participants }),
    );
    expect(createCallRetry({ type: "audio" })).toBeNull();
  });
});
