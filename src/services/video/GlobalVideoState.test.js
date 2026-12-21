import GlobalVideoState from "./GlobalVideoState";

describe("GlobalVideoState mute preference", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("starts unmuted unless the user has saved a mute preference", () => {
    expect(GlobalVideoState.getGlobalMuteState()).toBe(false);
  });

  it("continues to honor an explicitly saved mute preference", () => {
    sessionStorage.setItem("xv_global_mute", "true");
    expect(GlobalVideoState.getGlobalMuteState()).toBe(true);
  });
});
