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

  it("navigates profile actions to the follower's profile", async () => {
    const onNavigate = jest.fn();
    const onClose = jest.fn();
    notificationService.getNotifications.mockResolvedValue([{
      id: "profile-view-notification",
      type: "profile_view",
      message: "Alex viewed your profile",
      created_at: "2026-12-12T12:00:00.000Z",
      actor: { id: "actor-id", name: "Alex", avatar: null },
      is_read: true,
    }]);
    render(
      <NotificationSidebar
        isOpen
        userId="current-user-id"
        currentUser={{ id: "current-user-id" }}
        onClose={onClose}
        onNavigate={onNavigate}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "View Profile" }));

    expect(onNavigate).toHaveBeenCalledWith("/profile/actor-id");
    expect(onClose).toHaveBeenCalled();
  });

  it("routes reel and story actions to their own content types", async () => {
    const onNavigate = jest.fn();
    notificationService.getNotifications.mockResolvedValue([
      {
        id: "reel-notification",
        type: "new_reel",
        entity_id: "reel-id",
        message: "Alex posted a reel",
        created_at: "2026-12-12T12:00:00.000Z",
        actor: { id: "actor-id", name: "Alex", avatar: null },
        is_read: true,
      },
      {
        id: "story-notification",
        type: "like",
        entity_id: "story-id",
        message: "Alex liked your story",
        metadata: { content_type: "story" },
        created_at: "2026-12-12T11:59:00.000Z",
        actor: { id: "actor-id", name: "Alex", avatar: null },
        is_read: true,
      },
    ]);
    render(
      <NotificationSidebar
        isOpen
        userId="current-user-id"
        currentUser={{ id: "current-user-id" }}
        onClose={jest.fn()}
        onNavigate={onNavigate}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "View Reel" }));
    expect(onNavigate).toHaveBeenCalledWith("/reel/reel-id");

    fireEvent.click(screen.getByRole("button", { name: "View Story" }));
    expect(onNavigate).toHaveBeenCalledWith("/story/story-id");
  });
});
