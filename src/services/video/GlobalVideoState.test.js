import GlobalVideoState from "./GlobalVideoState";

describe("GlobalVideoState mute preference", () => {
  beforeEach(() => {
    sessionStorage.clear();
    GlobalVideoState._registry.clear();
    GlobalVideoState._listeners.clear();
    GlobalVideoState.activeVideoId = null;
    GlobalVideoState.init();
  });

  it("starts unmuted unless the user has saved a mute preference", () => {
    expect(GlobalVideoState.getGlobalMuteState()).toBe(false);
  });

  it("continues to honor an explicitly saved mute preference", () => {
    sessionStorage.setItem("xv_global_mute", "true");
    expect(GlobalVideoState.getGlobalMuteState()).toBe(true);
  });

  it("migrates existing post-player preferences into the shared video state", () => {
    sessionStorage.setItem("gv_play", "true");
    sessionStorage.setItem("gv_mute", "true");

    GlobalVideoState.init();

    expect(GlobalVideoState.getGlobalPlayState()).toBe(true);
    expect(GlobalVideoState.getGlobalMuteState()).toBe(true);
  });

  it("claims one active video and pauses the previously registered player", () => {
    const previousVideo = { paused: false, pause: jest.fn(), muted: false, volume: 1 };
    const nextVideo = { paused: true, pause: jest.fn(), muted: false, volume: 1 };
    const onChange = jest.fn();
    GlobalVideoState.register("post:one", previousVideo);
    GlobalVideoState.register("ad:two", nextVideo);
    const unsubscribe = GlobalVideoState.subscribe(onChange);

    GlobalVideoState.claimPlayback("ad:two");

    expect(previousVideo.pause).toHaveBeenCalledTimes(1);
    expect(nextVideo.pause).not.toHaveBeenCalled();
    expect(GlobalVideoState.activeVideoId).toBe("ad:two");
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({
      play: true,
      activeVideoId: "ad:two",
    }));
    unsubscribe();
  });
});
