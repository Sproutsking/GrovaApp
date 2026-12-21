import { attachReelSoundtrack } from "./reelSoundtrack";

class MediaMock {
  constructor(src = "") {
    this.src = src;
    this.currentTime = 0;
    this.duration = 90;
    this.volume = 1;
    this.paused = true;
    this.listeners = new Map();
    this.playCount = 0;
  }

  addEventListener(type, callback) {
    this.listeners.set(type, callback);
  }

  removeEventListener(type) {
    this.listeners.delete(type);
  }

  emit(type) {
    this.listeners.get(type)?.();
  }

  play() {
    this.paused = false;
    this.playCount += 1;
    return Promise.resolve();
  }

  pause() {
    this.paused = true;
  }

  removeAttribute() {}
  load() {}
}

describe("attachReelSoundtrack", () => {
  it("starts the selected track in sync with the video and applies the mix", () => {
    const video = new MediaMock();
    video.currentTime = 4;
    const AudioMock = jest.fn((url) => new MediaMock(url));

    attachReelSoundtrack(video, {
      url: "https://cdn.example/song.mp3",
      startSec: 8,
      songVol: 0.7,
      videoVol: 0.25,
    }, false, AudioMock);

    const audio = AudioMock.mock.results[0].value;
    video.paused = false;
    video.emit("play");

    expect(audio.src).toBe("https://cdn.example/song.mp3");
    expect(audio.currentTime).toBe(12);
    expect(audio.volume).toBe(0.7);
    expect(video.volume).toBe(0.25);
    expect(audio.playCount).toBe(1);
  });

  it("keeps the added track silent when muted", () => {
    const video = new MediaMock();
    video.paused = false;
    const AudioMock = jest.fn(() => new MediaMock());

    attachReelSoundtrack(video, { url: "https://cdn.example/song.mp3" }, true, AudioMock);

    expect(AudioMock.mock.results[0].value.playCount).toBe(0);
  });
});
