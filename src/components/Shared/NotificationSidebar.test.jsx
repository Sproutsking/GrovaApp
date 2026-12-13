import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import NotificationSidebar from "./NotificationSidebar";
import notificationService from "../../services/notifications/notificationService";
import followService from "../../services/social/followService";

jest.mock("../../services/notifications/notificationService", () => ({
  __esModule: true,
  default: {
    clearHeaderBadge: jest.fn(),
    getNotifications: jest.fn(),
    subscribe: jest.fn(() => () => {}),
    markAsRead: jest.fn(),
    markAllAsRead: jest.fn(),
  },
}));

jest.mock("../../services/social/followService", () => ({
  __esModule: true,
  default: { followUser: jest.fn() },
}));

describe("NotificationSidebar", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    notificationService.getNotifications.mockResolvedValue([
      {
        id: "follow-notification",
        type: "follow",
        message: "Alex started following you",
        created_at: "2026-12-12T12:00:00.000Z",
        actor: { id: "actor-id", name: "Alex", avatar: null },
        is_read: false,
      },
    ]);
  });

  it("uses a black panel and completes follow-back after confirmed success", async () => {
    followService.followUser.mockResolvedValue({ success: true });
    render(
      <NotificationSidebar
        isOpen
        userId="current-user-id"
        currentUser={{ id: "current-user-id" }}
        onClose={jest.fn()}
        onNavigate={jest.fn()}
      />,
    );

    await screen.findByText("Alex started following you");
    const panel = document.querySelector(".ns");
    expect(window.getComputedStyle(panel).backgroundColor).toBe("rgb(0, 0, 0)");

    fireEvent.click(screen.getByRole("button", { name: "Follow Back" }));

    await waitFor(() => {
      expect(followService.followUser).toHaveBeenCalledWith("current-user-id", "actor-id");
    });
    expect(await screen.findByRole("button", { name: "Following ✓" })).not.toBeNull();
  });
});
