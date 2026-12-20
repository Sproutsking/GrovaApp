import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import VoiceNoteControl from "./VoiceNoteControl";

const originalMediaRecorder = Object.getOwnPropertyDescriptor(global, "MediaRecorder");
const originalMediaDevices = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
const originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, "createObjectURL");
const originalRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, "revokeObjectURL");

afterEach(() => {
  jest.useRealTimers();
  if (originalMediaRecorder) Object.defineProperty(global, "MediaRecorder", originalMediaRecorder);
  else delete global.MediaRecorder;
  if (originalMediaDevices) Object.defineProperty(navigator, "mediaDevices", originalMediaDevices);
  else delete navigator.mediaDevices;
  if (originalCreateObjectURL) Object.defineProperty(URL, "createObjectURL", originalCreateObjectURL);
  else delete URL.createObjectURL;
  if (originalRevokeObjectURL) Object.defineProperty(URL, "revokeObjectURL", originalRevokeObjectURL);
  else delete URL.revokeObjectURL;
});

describe("VoiceNoteControl", () => {
  it("explains when recording is unsupported instead of failing silently", () => {
    Object.defineProperty(global, "MediaRecorder", { configurable: true, value: undefined });
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: jest.fn() },
    });

    render(<VoiceNoteControl onSend={jest.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Record voice note" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Voice recording is not supported by this browser.");
  });

  it("disables recording when the message composer is disabled", () => {
    render(<VoiceNoteControl disabled onSend={jest.fn()} />);

    expect(screen.getByRole("button", { name: "Record voice note" })).toBeDisabled();
  });

  it("records, reviews, and sends a voice note with compact waveform data", async () => {
    jest.useFakeTimers();
    const stream = { getTracks: () => [{ stop: jest.fn() }] };
    const getUserMedia = jest.fn().mockResolvedValue(stream);
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia },
    });
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: jest.fn(() => "blob:voice-note") });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: jest.fn() });
    const recorderOptions = [];

    class MockMediaRecorder {
      static isTypeSupported = jest.fn(() => true);

      constructor(_stream, options) {
        recorderOptions.push(options);
        this.mimeType = options.mimeType;
        this.state = "inactive";
      }

      start() {
        this.state = "recording";
      }

      stop() {
        this.state = "inactive";
        this.ondataavailable({ data: new Blob([new Uint8Array(128)], { type: this.mimeType }) });
        this.onstop();
      }
    }
    Object.defineProperty(global, "MediaRecorder", { configurable: true, value: MockMediaRecorder });

    let resolveFirstSend;
    const onSend = jest.fn()
      .mockImplementationOnce(() => new Promise((resolve) => {
        resolveFirstSend = resolve;
      }))
      .mockResolvedValueOnce(true);
    const onModeChange = jest.fn();
    render(<VoiceNoteControl onSend={onSend} onModeChange={onModeChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Record voice note" }));
    await screen.findByRole("status", { name: /Recording voice note/ });
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: expect.objectContaining({ channelCount: { ideal: 1 } }),
    });

    act(() => jest.advanceTimersByTime(1200));
    fireEvent.click(screen.getByRole("button", { name: "Stop recording" }));
    await screen.findByRole("button", { name: "Send voice note" });
    fireEvent.click(screen.getByRole("button", { name: "Send voice note" }));
    expect(screen.getByRole("button", { name: "Record voice note" })).toBeVisible();
    expect(screen.queryByText("Sending voice note…")).not.toBeInTheDocument();
    await act(async () => {
      resolveFirstSend(false);
      await Promise.resolve();
    });
    expect(await screen.findByRole("alert")).toHaveTextContent("Voice note wasn't sent");
    expect(screen.getByRole("button", { name: "Send voice note" })).toBeVisible();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send voice note" }));
      await Promise.resolve();
    });
    expect(screen.getByRole("button", { name: "Record voice note" })).toBeVisible();
    expect(onSend).toHaveBeenCalledTimes(2);
    expect(onSend).toHaveBeenCalledWith(expect.objectContaining({
      voiceNote: true,
      duration: expect.any(Number),
      waveform: expect.arrayContaining([expect.any(Number)]),
      file: expect.objectContaining({ type: "audio/webm;codecs=opus" }),
    }));
    expect(onSend.mock.calls[0][0].file).toBe(onSend.mock.calls[1][0].file);
    expect(onSend.mock.calls[0][0].waveform).toHaveLength(48);
    expect(recorderOptions[0].audioBitsPerSecond).toBe(32000);
    expect(onModeChange).toHaveBeenCalledWith(true);
    expect(onModeChange).toHaveBeenLastCalledWith(false);
  });

  it("finishes the active recording and sends it from the in-recording send control", async () => {
    jest.useFakeTimers();
    const stream = { getTracks: () => [{ stop: jest.fn() }] };
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: jest.fn().mockResolvedValue(stream) },
    });
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: jest.fn(() => "blob:voice-note") });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: jest.fn() });

    class MockMediaRecorder {
      static isTypeSupported = jest.fn(() => true);

      constructor(_stream, options) {
        this.mimeType = options.mimeType;
        this.state = "inactive";
      }

      start() {
        this.state = "recording";
      }

      stop() {
        this.state = "inactive";
        this.ondataavailable({ data: new Blob([new Uint8Array(128)], { type: this.mimeType }) });
        this.onstop();
      }
    }
    Object.defineProperty(global, "MediaRecorder", { configurable: true, value: MockMediaRecorder });

    const onSend = jest.fn().mockResolvedValue(true);
    render(<VoiceNoteControl onSend={onSend} />);
    fireEvent.click(screen.getByRole("button", { name: "Record voice note" }));
    await screen.findByRole("status", { name: /Recording voice note/ });

    expect(screen.getByRole("button", { name: "Finish and send voice note" })).toBeDisabled();
    act(() => jest.advanceTimersByTime(1200));
    expect(screen.getByRole("button", { name: "Finish and send voice note" })).toBeEnabled();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Finish and send voice note" }));
      await Promise.resolve();
    });

    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onSend).toHaveBeenCalledWith(expect.objectContaining({
      voiceNote: true,
      duration: expect.any(Number),
      file: expect.objectContaining({ type: "audio/webm;codecs=opus" }),
    }));
    expect(screen.getByRole("button", { name: "Record voice note" })).toBeVisible();
  });

  it("rejects recordings above the voice-note upload budget", async () => {
    const stream = { getTracks: () => [{ stop: jest.fn() }] };
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: jest.fn().mockResolvedValue(stream) },
    });

    class MockMediaRecorder {
      static isTypeSupported = jest.fn(() => true);

      constructor(_stream, options) {
        this.mimeType = options.mimeType;
        this.state = "inactive";
      }

      start() {
        this.state = "recording";
      }

      stop() {
        this.state = "inactive";
        this.ondataavailable({ data: new Blob([new Uint8Array(1024 * 1024 + 1)], { type: this.mimeType }) });
        this.onstop();
      }
    }
    Object.defineProperty(global, "MediaRecorder", { configurable: true, value: MockMediaRecorder });

    render(<VoiceNoteControl onSend={jest.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Record voice note" }));
    await screen.findByRole("status", { name: /Recording voice note/ });
    fireEvent.click(screen.getByRole("button", { name: "Stop recording" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("too large to send");
    expect(screen.queryByRole("button", { name: "Send voice note" })).not.toBeInTheDocument();
  });
});
