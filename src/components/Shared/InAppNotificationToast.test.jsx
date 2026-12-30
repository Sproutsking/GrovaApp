import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import InAppNotificationToast from "./InAppNotificationToast";
import dmMessageService from "../../services/messages/dmMessageService";
import notificationService from "../../services/notifications/notificationService";
import { pushService } from "../../services/notifications/pushService";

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

  it("opens a compact reply composer, sends on Enter, and preserves Shift+Enter", async () => {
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

    expect(await screen.findByRole("button", { name: "Reply" })).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Reply to Ada" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reply" }));

    const input = await screen.findByRole("textbox", { name: "Reply to Ada" });
    expect(input).toHaveFocus();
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
    expect(await screen.findByText("Reply sent")).toBeInTheDocument();
  });

  it("keeps the composer available and shows an error when sending fails", async () => {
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

    fireEvent.click(await screen.findByRole("button", { name: "Reply" }));
    const input = await screen.findByRole("textbox", { name: "Reply to Ada" });
    fireEvent.change(input, { target: { value: "Yes" } });
    fireEvent.click(screen.getByRole("button", { name: "Send reply" }));

    expect(await screen.findByText("Connection failed")).toBeInTheDocument();
    expect(input).toBeInTheDocument();
  });

  it("lets users cancel the composer or open the conversation", async () => {
    const addToastRef = { current: null };
    const navigate = jest.fn();
    render(<InAppNotificationToast addToastRef={addToastRef} navigate={navigate} />);

    act(() => {
      addToastRef.current({
        type: "dm",
        title: "Ada",
        message: "Are you free?",
        conversationId: "conversation-1",
        senderId: "sender-1",
        currentUserId: "user-1",
        senderName: "Ada",
        url: "/messages?openUser=sender-1",
      });
    });

    fireEvent.click(await screen.findByRole("button", { name: "Reply" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("textbox", { name: "Reply to Ada" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Open chat" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/messages?openUser=sender-1"));
  });

  it("does not evict a DM toast while its reply composer is active", async () => {
    const addToastRef = { current: null };
    render(<InAppNotificationToast addToastRef={addToastRef} navigate={jest.fn()} />);

    act(() => {
      addToastRef.current({
        id: "dm-active",
        type: "dm",
        title: "Ada",
        message: "Are you free?",
        conversationId: "conversation-1",
        senderId: "sender-1",
        currentUserId: "user-1",
        senderName: "Ada",
      });
    });

    fireEvent.click(await screen.findByRole("button", { name: "Reply" }));
    act(() => {
      ["notice-1", "notice-2", "notice-3"].forEach((id) => {
        addToastRef.current({ id, type: "general", message: `Notification ${id}` });
      });
    });

    expect(screen.getByRole("textbox", { name: "Reply to Ada" })).toBeInTheDocument();
  });

  it("shows a matching database and push notification only once", () => {
    render(<InAppNotificationToast navigate={jest.fn()} />);
    const notificationHandler = notificationService.on.mock.calls.find(
      ([event]) => event === "new_notification",
    )[1];
    const pushHandler = pushService.on.mock.calls.find(
      ([event]) => event === "push_received",
    )[1];

    act(() => {
      notificationHandler({
        id: "notification-row-1",
        type: "follow",
        message: "Ada started following you",
        metadata: { notification_id: "follow-event-1" },
      });
      pushHandler({
        title: "New follower",
        body: "Ada started following you",
        data: { type: "follow", notification_id: "follow-event-1" },
      });
    });

    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByText("Ada started following you")).toBeInTheDocument();
  });

  it("uses the selected Xeevia sender and logo for admin broadcast toasts", () => {
    render(<InAppNotificationToast navigate={jest.fn()} />);
    const notificationHandler = notificationService.on.mock.calls.find(
      ([event]) => event === "new_notification",
    )[1];

    act(() => {
      notificationHandler({
        id: "broadcast-row-1",
        type: "admin_broadcast",
        message: "Platform update",
        metadata: {
          sender_name: "Xeevia Support",
          sender_logo_url: "/logo192.png",
        },
      });
    });

    expect(screen.getByText("Xeevia Support")).toBeInTheDocument();
    expect(screen.getByAltText("")).toHaveAttribute("src", "/logo192.png");
    expect(screen.getByText("Platform update")).toBeInTheDocument();
  });
});
