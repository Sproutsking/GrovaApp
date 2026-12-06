import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import NotificationsSection from "./NotificationsSection";
import communityNotificationService from "../../../../services/community/communityNotificationService";

jest.mock("../../../../services/community/communityNotificationService", () => ({
  __esModule: true,
  default: {
    getPreferences: jest.fn(),
    setPreferences: jest.fn(),
  },
  resolveCommunityChannelMode: (communityMode, channelMode = "inherit") => (
    channelMode === "inherit" ? communityMode || "all" : channelMode
  ),
}));

describe("NotificationsSection", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    communityNotificationService.getPreferences.mockResolvedValue({
      messageMode: "mentions",
      channelModes: {},
    });
    communityNotificationService.setPreferences.mockResolvedValue();
  });

  it("saves a community default and independent channel overrides", async () => {
    render(
      <NotificationsSection
        community={{ id: "community-1", name: "Garden" }}
        userId="user-1"
        channels={[
          { id: "announcements", name: "announcements" },
          { id: "general", name: "general" },
        ]}
      />,
    );

    await screen.findByRole("radio", { name: /Mentions only/i });
    fireEvent.change(screen.getByRole("combobox", { name: "Notifications for announcements" }), {
      target: { value: "all" },
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Notifications for general" }), {
      target: { value: "none" },
    });
    fireEvent.click(screen.getByRole("radio", { name: /Off/i }));
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));

    await waitFor(() => {
      expect(communityNotificationService.setPreferences).toHaveBeenCalledWith("community-1", {
        messageMode: "none",
        channelModes: { announcements: "all", general: "none" },
      });
    });
  });

  it("mute-all-except shortcut preserves channels explicitly left active", async () => {
    render(
      <NotificationsSection
        community={{ id: "community-1", name: "Garden" }}
        userId="user-1"
        channels={[{ id: "announcements", name: "announcements" }]}
      />,
    );

    await screen.findByRole("radio", { name: /Mentions only/i });
    fireEvent.change(screen.getByRole("combobox", { name: "Notifications for announcements" }), {
      target: { value: "all" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Mute all except active" }));
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));

    await waitFor(() => {
      expect(communityNotificationService.setPreferences).toHaveBeenCalledWith("community-1", {
        messageMode: "none",
        channelModes: { announcements: "all" },
      });
    });
  });
});
