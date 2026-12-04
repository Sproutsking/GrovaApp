import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import InAppNotificationToast from "./InAppNotificationToast";
import dmMessageService from "../../services/messages/dmMessageService";

jest.mock("../../services/notifications/notificationService", () => ({
  __esModule: true,
  default: { on: jest.fn(() => () => {}) },
}));

jest.mock("../../services/notifications/pushService", () => ({
  __esModule: true,
  pushService: { on: jest.fn(() => () => {}) },
}));

jest.mock("../../services/messages/dmMessageService", () => ({
  __esModule: true,
  default: { sendMessage: jest.fn() },
}));

describe("DM notification quick reply", () => {
  beforeEach(() => {
    dmMessageService.sendMessage.mockResolvedValue({ id: "sent-message" });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("sends on Enter, preserves Shift+Enter, and keeps the conversation context", async () => {
    const addToastRef = { current: null };
    render(<InAppNotificationToast addToastRef={addToastRef} navigate={jest.fn()} />);

    act(() => {
      addToastRef.current({
        type: "dm",
        title: "Ada",
        message: "Are you free?",
        conversationId: "conversation-1",
        senderId: "sender-1",
        currentUserId: "user-1",
        senderName: "Ada",
      });
    });

    const input = await screen.findByRole("textbox", { name: "Reply to Ada" });
    fireEvent.change(input, { target: { value: "Yes, I am" } });
    fireEvent.keyDown(input, { key: "Enter", code: "Enter", shiftKey: true });
    expect(dmMessageService.sendMessage).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: "Enter", code: "Enter" });
    await waitFor(() => {
      expect(dmMessageService.sendMessage).toHaveBeenCalledWith(
        "conversation-1",
        "Yes, I am",
        "user-1",
      );
    });
    expect(await screen.findByText("Sent")).toBeInTheDocument();
  });

  it("shows a send failure instead of dismissing the reply", async () => {
    dmMessageService.sendMessage.mockRejectedValueOnce(new Error("Connection failed"));
    const addToastRef = { current: null };
    render(<InAppNotificationToast addToastRef={addToastRef} navigate={jest.fn()} />);

    act(() => {
      addToastRef.current({
        type: "dm",
        title: "Ada",
        message: "Are you free?",
        conversationId: "conversation-1",
        senderId: "sender-1",
        currentUserId: "user-1",
        senderName: "Ada",
      });
    });

    const input = await screen.findByRole("textbox", { name: "Reply to Ada" });
    fireEvent.change(input, { target: { value: "Yes" } });
    fireEvent.click(screen.getByRole("button", { name: "Send reply" }));

    expect(await screen.findByText("Connection failed")).toBeInTheDocument();
  });
});
