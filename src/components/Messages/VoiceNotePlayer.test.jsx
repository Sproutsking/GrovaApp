import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { AudioMessagePlayer } from "./VoiceNotePlayer";

const originalPaused = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "paused");
const originalPlay = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "play");
const originalPause = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "pause");
let isPaused = true;
let playMock;
let pauseMock;

beforeEach(() => {
  isPaused = true;
  Object.defineProperty(HTMLMediaElement.prototype, "paused", {
    configurable: true,
    get: () => isPaused,
  });
  playMock = jest.fn(function play() {
    isPaused = false;
    this.dispatchEvent(new Event("play"));
    return Promise.resolve();
  });
  pauseMock = jest.fn(function pause() {
    isPaused = true;
    this.dispatchEvent(new Event("pause"));
  });
  Object.defineProperty(HTMLMediaElement.prototype, "play", { configurable: true, value: playMock });
  Object.defineProperty(HTMLMediaElement.prototype, "pause", { configurable: true, value: pauseMock });
});

afterEach(() => {
  if (originalPaused) Object.defineProperty(HTMLMediaElement.prototype, "paused", originalPaused);
  else delete HTMLMediaElement.prototype.paused;
  if (originalPlay) Object.defineProperty(HTMLMediaElement.prototype, "play", originalPlay);
  else delete HTMLMediaElement.prototype.play;
  if (originalPause) Object.defineProperty(HTMLMediaElement.prototype, "pause", originalPause);
  else delete HTMLMediaElement.prototype.pause;
});

describe("AudioMessagePlayer", () => {
  it("unmounts safely before any audio playback starts", () => {
    const { unmount } = render(<AudioMessagePlayer src="https://media.example.test/voice.webm" duration={12} />);

    expect(() => unmount()).not.toThrow();
  });

  it("supports play and pause from the visible control", async () => {
    render(<AudioMessagePlayer src="https://media.example.test/voice.webm" duration={12} />);

    fireEvent.click(screen.getByRole("button", { name: "Play voice note" }));
    await screen.findByRole("button", { name: "Pause voice note" });
    expect(playMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Pause voice note" }));
    expect(screen.getByRole("button", { name: "Play voice note" })).toBeInTheDocument();
    expect(pauseMock).toHaveBeenCalledTimes(1);
  });

  it("seeks from a waveform click and updates its accessible playback position", () => {
    render(<AudioMessagePlayer src="https://media.example.test/voice.webm" duration={12} />);
    const audio = screen.getByTestId("voice-note-audio");
    let currentTime = 0;
    Object.defineProperty(audio, "duration", { configurable: true, value: 12 });
    Object.defineProperty(audio, "currentTime", {
      configurable: true,
      get: () => currentTime,
      set: (value) => { currentTime = value; },
    });
    const waveform = screen.getByRole("slider", { name: "Voice note playback position" });
    waveform.getBoundingClientRect = () => ({ left: 0, right: 100, width: 100, top: 0, bottom: 30, height: 30 });

    fireEvent.click(waveform, { clientX: 50 });

    expect(currentTime).toBe(6);
    expect(waveform).toHaveAttribute("aria-valuetext", "0:06 of 0:12");
  });
});
