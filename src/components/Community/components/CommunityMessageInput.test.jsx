import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import CommunityMessageInput from "./CommunityMessageInput";

jest.mock("../../Messages/VoiceNoteControl", () => {
  const ReactModule = require("react");
  const MockVoiceNoteControl = ({ disabled, onSend, onModeChange, ariaHidden }) => {
    const [state, setState] = ReactModule.useState("idle");
    const voiceNote = {
      id: "voice-note",
      file: { name: "voice-note.webm", type: "audio/webm", size: 1200 },
      voiceNote: true,
    };
    const cancel = () => {
      setState("idle");
      onModeChange?.(false);
    };
    const send = async () => {
      if (await onSend(voiceNote) !== false) cancel();
    };

    return ReactModule.createElement("div", { "aria-hidden": ariaHidden }, state === "recording"
      ? ReactModule.createElement(ReactModule.Fragment, null,
        ReactModule.createElement("span", { role: "status" }, "Voice mode"),
        ReactModule.createElement("button", { type: "button", "aria-label": "Cancel recording", onClick: cancel }, "Cancel"),
        ReactModule.createElement("button", { type: "button", "aria-label": "Stop recording", onClick: () => setState("review") }, "Stop"),
        ReactModule.createElement("button", { type: "button", "aria-label": "Finish and send voice note", onClick: send }, "Finish and send"))
      : state === "review"
        ? ReactModule.createElement("button", { type: "button", "aria-label": "Send voice note", onClick: send }, "Send")
        : ReactModule.createElement("button", {
        type: "button",
        "aria-label": "Record voice note",
        disabled,
        onClick: () => {
          setState("recording");
          onModeChange?.(true);
        },
      }));
  };
  return { __esModule: true, default: MockVoiceNoteControl };
});

const originalMatchMedia = window.matchMedia;

const mockMobileViewport = (matches) => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: jest.fn().mockReturnValue({ matches }),
  });
};

afterEach(() => {
  if (originalMatchMedia) {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: originalMatchMedia,
    });
  } else {
    delete window.matchMedia;
  }
});

describe("CommunityMessageInput keyboard submission", () => {
  it("does not focus the composer automatically on mobile", () => {
    mockMobileViewport(true);

    render(<CommunityMessageInput value="" onChange={jest.fn()} onSend={jest.fn()} />);

    expect(screen.getByPlaceholderText("Type a message...")).not.toHaveFocus();
  });

  it("focuses the composer on mobile when notification navigation requests it", async () => {
    mockMobileViewport(true);

    render(
      <CommunityMessageInput
        value=""
        onChange={jest.fn()}
        onSend={jest.fn()}
        focusOnMount
      />,
    );

    await waitFor(() => expect(screen.getByPlaceholderText("Type a message...")).toHaveFocus());
  });

  it("continues focusing the composer automatically on desktop", () => {
    mockMobileViewport(false);

    render(<CommunityMessageInput value="" onChange={jest.fn()} onSend={jest.fn()} />);

    expect(screen.getByPlaceholderText("Type a message...")).toHaveFocus();
  });

  it("disables the microphone when the voice-note permission is denied", () => {
    render(
      <CommunityMessageInput
        value=""
        onChange={jest.fn()}
        onSend={jest.fn()}
        canSendVoiceNotes={false}
      />,
    );

    expect(screen.getByRole("button", { name: "Record voice note" })).toBeDisabled();
  });

  it("allows voice notes when file uploads are disabled but voice notes are allowed", async () => {
    const onSend = jest.fn().mockResolvedValue(true);
    render(
      <CommunityMessageInput
        value=""
        onChange={jest.fn()}
        onSend={onSend}
        canAttachFiles={false}
        canSendVoiceNotes
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Record voice note" }));
    fireEvent.click(screen.getByRole("button", { name: "Stop recording" }));
    fireEvent.click(screen.getByRole("button", { name: "Send voice note" }));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith(
      undefined,
      [expect.objectContaining({ voiceNote: true })],
      { voiceOnly: true },
    ));
  });

  it("switches exclusively between typing and voice-note modes", async () => {
    const onSend = jest.fn().mockResolvedValue(true);
    const onChange = jest.fn();
    const { rerender } = render(<CommunityMessageInput value="x" onChange={onChange} onSend={onSend} />);

    expect(screen.queryByRole("button", { name: "Record voice note" })).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText("Type a message...")).toBeVisible();

    rerender(<CommunityMessageInput value="" onChange={onChange} onSend={onSend} />);
    fireEvent.click(screen.getByRole("button", { name: "Record voice note" }));

    expect(screen.queryByPlaceholderText("Type a message...")).not.toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("Voice mode");
    fireEvent.click(screen.getByRole("button", { name: "Stop recording" }));
    fireEvent.click(screen.getByRole("button", { name: "Send voice note" }));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith(
      undefined,
      [expect.objectContaining({ voiceNote: true })],
      { voiceOnly: true },
    ));
    expect(screen.getByPlaceholderText("Type a message...")).toBeVisible();
  });

  it("returns to typing mode when voice recording is canceled", () => {
    render(<CommunityMessageInput value="" onChange={jest.fn()} onSend={jest.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Record voice note" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel recording" }));

    expect(screen.getByPlaceholderText("Type a message...")).toBeVisible();
    expect(screen.getByRole("button", { name: "Record voice note" })).toBeVisible();
  });

  it("offers a finish-and-send action while voice mode is active", async () => {
    const onSend = jest.fn().mockResolvedValue(true);
    render(
      <CommunityMessageInput
        value=""
        onChange={jest.fn()}
        onSend={onSend}
        canAttachFiles={false}
        canSendVoiceNotes
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Record voice note" }));

    expect(screen.getByRole("button", { name: "Finish and send voice note" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Finish and send voice note" }));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith(
      undefined,
      [expect.objectContaining({ voiceNote: true })],
      { voiceOnly: true },
    ));
  });

  it("sends on Enter and preserves Shift+Enter for a newline", async () => {
    const onSend = jest.fn().mockResolvedValue(true);
    render(<CommunityMessageInput value="Hello" onChange={jest.fn()} onSend={onSend} />);

    const input = screen.getByPlaceholderText("Type a message...");
    fireEvent.keyDown(input, { key: "Enter", code: "Enter" });
    await waitFor(() => expect(onSend).toHaveBeenCalledTimes(1));

    fireEvent.keyDown(input, { key: "Enter", code: "Enter", shiftKey: true });
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it("does not submit while a mobile keyboard is composing text", () => {
    const onSend = jest.fn();
    render(<CommunityMessageInput value="Hello" onChange={jest.fn()} onSend={onSend} />);

    fireEvent.keyDown(screen.getByPlaceholderText("Type a message..."), {
      key: "Enter",
      code: "Enter",
      isComposing: true,
    });

    expect(onSend).not.toHaveBeenCalled();
  });

  it("inserts a picked emoji into the message text before sending", async () => {
    const onSend = jest.fn().mockResolvedValue(true);
    const Composer = () => {
      const [value, setValue] = React.useState("");
      return <CommunityMessageInput value={value} onChange={setValue} onSend={onSend} />;
    };

    render(<Composer />);
    fireEvent.click(screen.getByRole("button", { name: "Attachments" }));
    fireEvent.click(screen.getByRole("button", { name: "Emoji" }));
    fireEvent.click(screen.getByRole("button", { name: "😀" }));

    expect(screen.getByPlaceholderText("Type a message...")).toHaveValue("😀");
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await waitFor(() => expect(onSend).toHaveBeenCalledWith(undefined, [], {}));
  });

  it("sends native keyboard emojis unchanged", async () => {
    const onSend = jest.fn().mockResolvedValue(true);
    render(<CommunityMessageInput value="Hello 👋🏽" onChange={jest.fn()} onSend={onSend} />);

    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => expect(onSend).toHaveBeenCalledWith(undefined, [], {}));
  });

  it("sends when the send button is clicked without passing the click event as files", async () => {
    const onSend = jest.fn().mockResolvedValue(true);
    render(<CommunityMessageInput value="Hello" onChange={jest.fn()} onSend={onSend} />);

    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => expect(onSend).toHaveBeenCalledWith(undefined, [], {}));
    await waitFor(() => expect(screen.getByRole("button", { name: "Send message" })).not.toBeDisabled());
  });

  it("shows announcement styling and preview controls for announcement channels", () => {
    render(
      <CommunityMessageInput
        value="Community details"
        onChange={jest.fn()}
        onSend={jest.fn()}
        channelType="announcement"
        canManageAnnouncement
      />,
    );

    expect(screen.getByText("Border")).not.toBeNull();
    expect(screen.getByPlaceholderText("Announcement title (optional)")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Preview/ }));
    expect(screen.getByText("How your post will appear")).not.toBeNull();
  });

  it("keeps the message field dark while animating only its gradient border", () => {
    render(<CommunityMessageInput value="" onChange={jest.fn()} onSend={jest.fn()} />);

    expect(screen.getByPlaceholderText("Type a message...")).toHaveClass("comm-textarea");

    // The test inspects an inline style tag, which is not exposed as accessible UI.
    // eslint-disable-next-line testing-library/no-node-access
    const componentStyles = Array.from(document.querySelectorAll("style"))
      .map((style) => style.textContent)
      .join("\n");
    expect(componentStyles).toContain("linear-gradient(#080b09, #080b09) padding-box");
    expect(componentStyles).toContain("@keyframes commInputBorderDrift");
    expect(componentStyles).toContain("@media (prefers-reduced-motion: reduce)");
  });
});