import React, { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import ExploreView from "./ExploreView";
import exploreService from "../../services/explore/exploreService";

jest.mock("../../services/explore/exploreService", () => ({
  __esModule: true,
  default: {
    getTrending: jest.fn().mockResolvedValue({ stories: [], posts: [], reels: [], users: [], tags: [] }),
    getRecentPosts: jest.fn().mockResolvedValue({ stories: [], posts: [], reels: [], users: [], tags: [] }),
    searchAll: jest.fn().mockResolvedValue({ stories: [], posts: [], reels: [], users: [], tags: [] }),
  },
}));

jest.mock("../../services/evidence/evidenceService", () => ({
  __esModule: true,
  default: {
    getEvidenceGraph: jest.fn().mockResolvedValue({ items: [], edges: [] }),
    searchEvidenceGraph: jest.fn().mockResolvedValue({ items: [], edges: [] }),
  },
}));

jest.mock("../../services/xrc", () => ({ STREAM_REGISTRY: {} }));
jest.mock("../Home/PostCard", () => () => null);
jest.mock("../Home/ReelCard", () => () => null);
jest.mock("../Home/StoryCard", () => () => null);
jest.mock("../Shared/ProfilePreview", () => () => null);
jest.mock("../Oracle/XRCOracleExplorer", () => () => null);
jest.mock("../Modals/UserProfileModal", () => ({
  __esModule: true,
  default: ({ user }) => require("react").createElement(
    "div",
    { "data-testid": "notification-profile-modal" },
    user.id,
  ),
}));

describe("ExploreView notification deep links", () => {
  beforeEach(() => {
    exploreService.getTrending.mockResolvedValue({ stories: [], posts: [], reels: [], users: [], tags: [] });
    exploreService.getRecentPosts.mockResolvedValue({ stories: [], posts: [], reels: [], users: [], tags: [] });
    exploreService.searchAll.mockResolvedValue({ stories: [], posts: [], reels: [], users: [], tags: [] });
  });

  it("opens the requested profile and clears the consumed deep link", async () => {
    const clearDeepLink = jest.fn();
    render(
      <ExploreView
        currentUser={{ id: "viewer-id" }}
        userId="viewer-id"
        deepLinkTarget={{ type: "profile", id: "profile-id" }}
        clearDeepLink={clearDeepLink}
      />,
    );

    expect((await screen.findByTestId("notification-profile-modal")).textContent).toBe("profile-id");
    await waitFor(() => expect(clearDeepLink).toHaveBeenCalledTimes(1));
  });

  it("closes a notification profile when navigating away from Explore", async () => {
    const clearDeepLink = jest.fn();
    const deepLinkTarget = { type: "profile", id: "profile-id" };
    const ExploreHarness = () => {
      const [routeActive, setRouteActive] = useState(true);
      return (
        <>
          <button type="button" onClick={() => setRouteActive(false)}>Navigate away</button>
          <ExploreView
            currentUser={{ id: "viewer-id" }}
            userId="viewer-id"
            routeActive={routeActive}
            deepLinkTarget={deepLinkTarget}
            clearDeepLink={clearDeepLink}
          />
        </>
      );
    };

    render(<ExploreHarness />);
    expect(await screen.findByTestId("notification-profile-modal")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Navigate away" }));

    await waitFor(() => {
      expect(screen.queryByTestId("notification-profile-modal")).toBeNull();
    });
  });
});
