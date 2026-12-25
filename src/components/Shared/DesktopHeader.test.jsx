import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import DesktopHeader from "./DesktopHeader";
import conversationState from "../../services/messages/ConversationStateManager";
import notificationService from "../../services/notifications/notificationService";
import { fetchDirectMessageUnreadSummary } from "../../services/messages/unreadMessageService";
import { supabase } from "../../services/config/supabase";

jest.mock("../../services/notifications/notificationService", () => ({
  __esModule: true,
  default: {
    getHeaderBadgeCountSync: jest.fn(() => 0),
    getHeaderBadgeCount: jest.fn(() => Promise.resolve(0)),
    subscribe: jest.fn(() => jest.fn()),
  },
}));

jest.mock("../../services/messages/ConversationStateManager", () => ({
  __esModule: true,
  default: { markAllRead: jest.fn() },
}));

jest.mock("../../services/messages/onlineStatusService", () => ({
  __esModule: true,
  default: { start: jest.fn() },
}));

jest.mock("../../services/messages/unreadMessageService", () => ({
  fetchDirectMessageUnreadSummary: jest.fn(() => Promise.resolve({ count: 0, convSet: new Set() })),
}));

jest.mock("../../services/config/supabase", () => {
  const channel = { on: jest.fn(), subscribe: jest.fn() };
  channel.on.mockReturnValue(channel);
  channel.subscribe.mockReturnValue(channel);
  return {
    supabase: {
      channel: jest.fn(() => channel),
      removeChannel: jest.fn(),
    },
  };
});

jest.mock("../../services/shared/mediaUrlService", () => ({
  __esModule: true,
  default: {
    resolveAvatarUrl: jest.fn(() => null),
    getOptimizedImageUrl: jest.fn(() => null),
  },
}));

jest.mock("../../services/boost/boostThemes", () => ({
  getBoostNameDesign: jest.fn(() => ({ color: { color: "#fff" } })),
}));

jest.mock("../../hooks/useTrinitylens", () => ({
  __esModule: true,
  default: () => ({ activeTrinityLens: "everyday" }),
}));

jest.mock("../Shared/AvatarDropdown", () => () => null);
jest.mock("../Messages/DMMessagesView", () => ({
  __esModule: true,
  default: () => <div data-testid="standalone-dm-view" />,
}));

describe("DesktopHeader messaging navigation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    notificationService.getHeaderBadgeCountSync.mockReturnValue(0);
    notificationService.getHeaderBadgeCount.mockResolvedValue(0);
    notificationService.subscribe.mockReturnValue(jest.fn());
    fetchDirectMessageUnreadSummary.mockResolvedValue({ count: 0, convSet: new Set() });
    const channel = { on: jest.fn(), subscribe: jest.fn() };
    channel.on.mockReturnValue(channel);
    channel.subscribe.mockReturnValue(channel);
    supabase.channel.mockReturnValue(channel);
  });

  it("opens the app-owned messages view instead of mounting a header-local copy", () => {
    const onOpenMessages = jest.fn();

    render(
      <DesktopHeader
        currentUser={{ id: "user-1", fullName: "Ada" }}
        userId="user-1"
        profile={{ username: "ada" }}
        activeTab="home"
        setActiveTab={jest.fn()}
        onOpenMessages={onOpenMessages}
        isMessagesOpen={false}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Messages" }));

    expect(conversationState.markAllRead).toHaveBeenCalledTimes(1);
    expect(onOpenMessages).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("standalone-dm-view")).not.toBeInTheDocument();
  });
});
