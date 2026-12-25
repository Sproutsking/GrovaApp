import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import FullScreenPostView from "./FullScreenPostView";
import CommentModel from "../../models/CommentModel";

jest.mock("../Shared/ProfilePreview", () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock("../Shared/ReactionPanel", () => ({
  __esModule: true,
  default: ({ onComment }) => require("react").createElement(
    "button",
    { type: "button", onClick: onComment, "data-testid": "open-comments" },
    "Comments",
  ),
}));

jest.mock("../../models/CommentModel", () => ({
  __esModule: true,
  default: {
    getComments: jest.fn(),
    addComment: jest.fn(),
  },
}));

jest.mock("../../services/economy/epEconomyService", () => ({
  processEngagement: jest.fn().mockResolvedValue({ success: true }),
  EP_COSTS: { share: 1, save: 1 },
}));

jest.mock("../Modals/ShareModal", () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock("../Shared/ParsedText", () => ({
  __esModule: true,
  default: ({ text }) => require("react").createElement("p", null, text),
}));

jest.mock("../Shared/LinkifiedText", () => ({
  __esModule: true,
  default: () => null,
  getExternalUrls: () => [],
}));

jest.mock("../MediaUploader/CardPostDisplay", () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock("./PostPollCard", () => ({
  __esModule: true,
  default: ({ poll }) => require("react").createElement(
    "section",
    { "data-testid": "fullscreen-poll" },
    poll.question,
  ),
}));

jest.mock("../../services/shared/mediaUrlService", () => ({
  __esModule: true,
  default: {
    preloadMediaUrl: jest.fn(),
    getVideoUrl: jest.fn(),
    getImageUrl: jest.fn(),
  },
}));

describe("FullScreenPostView post threads", () => {
  beforeEach(() => {
    window.innerWidth = 390;
    HTMLElement.prototype.scrollIntoView = jest.fn();
    window.scrollTo = jest.fn();
    CommentModel.getComments.mockResolvedValue([]);
  });

  it("keeps the post and inline thread in one scroll container", async () => {
    render(
      <FullScreenPostView
        post={{ id: "post-1", content: "Post body", image_ids: [], video_ids: [] }}
        profile={{ id: "author-1" }}
        currentUser={null}
        onClose={jest.fn()}
      />,
    );

    await act(async () => {});
    const scrollContainer = document.body.querySelector(".fspv-mobile-card");
    const thread = document.body.querySelector(".fspv-post-comments");

    expect(scrollContainer).toContainElement(document.body.querySelector(".fspv-header"));
    expect(scrollContainer).toContainElement(document.body.querySelector(".fspv-footer"));
    expect(scrollContainer).toContainElement(thread);
    await waitFor(() => {
      expect(thread.querySelector(".comment-modal-inline-thread")).toBeInTheDocument();
    });
    expect(getComputedStyle(thread.querySelector(".comments-list")).overflowY).toBe("visible");
    expect(getComputedStyle(thread.querySelector(".comment-input-area")).position).toBe("sticky");

    fireEvent.click(screen.getByTestId("open-comments"));
    expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "start",
    });
  });

  it("keeps the desktop post and comments in one scrollable section", async () => {
    window.innerWidth = 1024;
    CommentModel.getComments.mockResolvedValue([
      {
        id: "desktop-comment",
        author: "Ada",
        text: "Desktop comment",
        created_at: "2026-12-01T10:00:00.000Z",
        views: 7,
        likes: 1,
        parent_id: null,
        profiles: { full_name: "Ada", username: "ada" },
      },
    ]);

    render(
      <FullScreenPostView
        post={{
          id: "post-1",
          content: "Post body",
          created_at: "2026-12-01T10:00:00.000Z",
          image_ids: [],
          video_ids: [],
        }}
        profile={{ id: "author-1" }}
        currentUser={null}
        onClose={jest.fn()}
      />,
    );

    await act(async () => {});
    fireEvent.click(screen.getByTestId("open-comments"));
    expect(await screen.findByText("Desktop comment")).toBeInTheDocument();
    expect(screen.getByLabelText("7 views")).toBeInTheDocument();
    const detail = document.body.querySelector(".fspv-desktop-card");
    const thread = detail.querySelector(".fspv-post-comments");

    expect(detail).toContainElement(document.body.querySelector(".fspv-header"));
    expect(detail).toContainElement(document.body.querySelector(".fspv-body"));
    expect(detail).toContainElement(document.body.querySelector(".fspv-footer"));
    expect(detail).toContainElement(thread);
    expect(thread.querySelector(".comment-modal-inline-thread")).toBeInTheDocument();
    expect(getComputedStyle(detail).overflowY).toBe("auto");
    expect(getComputedStyle(detail.querySelector(".fspv-comments-body")).overflow).toBe("visible");
    expect(thread.querySelector(".comment-input-area")).toHaveStyle({ position: "sticky" });
    expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "start",
    });
  });

  it("embeds a post poll in the fullscreen post content", async () => {
    render(
      <FullScreenPostView
        post={{
          id: "post-poll",
          content: "Post body",
          image_ids: [],
          video_ids: [],
          poll_data: { question: "Which design?", options: ["A", "B"] },
        }}
        profile={{ id: "author-1" }}
        currentUser={{ id: "voter-1" }}
        onClose={jest.fn()}
      />,
    );

    await act(async () => {});
    expect(screen.getByTestId("fullscreen-poll")).toHaveTextContent("Which design?");
    expect(document.body.querySelector(".fspv-body")).toContainElement(
      screen.getByTestId("fullscreen-poll"),
    );
  });
});
