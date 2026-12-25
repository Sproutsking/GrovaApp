import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import FullScreenReels from "./FullScreenReels";

const originalWindowWidth = window.innerWidth;

jest.mock("../Shared/ReelProfilePreview", () => () => null);

jest.mock("../Shared/FullScreenReactionPanel", () => ({
  __esModule: true,
  default: ({ onComment }) => require("react").createElement(
    "button",
    { type: "button", onClick: onComment, "aria-label": "Open reel comments" },
    "Comments",
  ),
}));

jest.mock("../Modals/CommentModal", () => ({
  __esModule: true,
  default: ({ content }) => require("react").createElement(
    "div",
    { "data-testid": "reel-comments" },
    content.id,
  ),
}));

jest.mock("../Modals/ShareModal", () => () => null);

jest.mock("../../services/shared/mediaUrlService", () => ({
  __esModule: true,
  default: {
    getVideoUrl: jest.fn(() => "https://media.example/reel.mp4"),
    getVideoThumbnail: jest.fn(() => "https://media.example/reel.jpg"),
    getAvatarUrl: jest.fn(() => "https://media.example/avatar.jpg"),
    preloadMediaUrl: jest.fn(),
  },
}));

jest.mock("../../services/video/GlobalVideoState", () => ({
  __esModule: true,
  default: {
    getGlobalMuteState: jest.fn(() => false),
    getGlobalPlayState: jest.fn(() => false),
    setGlobalMuteState: jest.fn(),
    setGlobalPlayState: jest.fn(),
    setFullscreenOpen: jest.fn(),
    subscribe: jest.fn(() => jest.fn()),
  },
}));

jest.mock("../../hooks/useReelSoundtrack", () => ({
  __esModule: true,
  default: () => null,
}));

describe("FullScreenReels", () => {
  beforeEach(() => {
    window.innerWidth = 1024;
    jest.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
  });

  afterEach(() => {
    window.innerWidth = originalWindowWidth;
    jest.restoreAllMocks();
  });

  it("shows desktop reel engagement and comments together beside the video", async () => {
    render(
      <FullScreenReels
        reels={[{
          id: "reel-1",
          user_id: "creator-1",
          video_id: "video-1",
          profiles: { full_name: "Creator", username: "creator" },
        }]}
        currentUser={{ id: "viewer-1" }}
        onClose={jest.fn()}
      />,
    );

    const viewer = document.body.querySelector(".fullscreen-reels-container");
    const commentsPanel = document.body.querySelector(".fullscreen-reels-comments");
    expect(viewer).toHaveClass("with-comments");
    expect(commentsPanel.querySelector(".fullscreen-reels-engagement"))
      .toContainElement(await screen.findByRole("button", { name: "Open reel comments" }));
    expect(commentsPanel).toContainElement(await screen.findByTestId("reel-comments"));
    expect(document.body.querySelector(".reel-slide")).toBeInTheDocument();
  });

  it("keeps the mobile reel controls and opens comments on demand", async () => {
    window.innerWidth = 390;
    render(
      <FullScreenReels
        reels={[{
          id: "reel-1",
          user_id: "creator-1",
          video_id: "video-1",
          profiles: { full_name: "Creator", username: "creator" },
        }]}
        currentUser={{ id: "viewer-1" }}
        onClose={jest.fn()}
      />,
    );

    expect(document.body.querySelector(".fullscreen-reels-comments")).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Open reel comments" }));
    expect(document.body.querySelector(".fullscreen-reels-comments"))
      .toContainElement(await screen.findByTestId("reel-comments"));
    expect(document.body.querySelector(".fullscreen-reels-engagement")).not.toBeInTheDocument();
  });
});
