import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import CommentModal from "./CommentModal";
import CommentModel from "../../models/CommentModel";
import LikeModel from "../../models/LikeModel";
import saveModel from "../../models/SaveModel";
import ShareModal from "./ShareModal";
import SaveFolderModal from "./SaveFolderModal";
import { processEngagement } from "../../services/economy/epEconomyService";

jest.mock("../../models/CommentModel", () => ({
  __esModule: true,
  default: {
    getComments: jest.fn(),
    addComment: jest.fn(),
    recordView: jest.fn(),
  },
}));

jest.mock("../../models/LikeModel", () => ({
  __esModule: true,
  default: {
    checkIfLiked: jest.fn().mockResolvedValue(false),
    toggleLike: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock("../../models/SaveModel", () => ({
  __esModule: true,
  default: {
    checkIfSaved: jest.fn().mockResolvedValue(false),
  },
}));

jest.mock("./ShareModal", () => ({
  __esModule: true,
  default: jest.fn(() => <div data-testid="share-modal" />),
}));

jest.mock("./SaveFolderModal", () => ({
  __esModule: true,
  default: jest.fn(() => <div data-testid="save-folder-modal" />),
}));

jest.mock("../../services/economy/epEconomyService", () => ({
  processEngagement: jest.fn().mockResolvedValue({ success: true }),
  EP_COSTS: { share: 1, save: 1 },
}));

const thread = [
  {
    id: "comment-1",
    author: "Ada",
    text: "Top-level comment",
    timeAgo: "1h",
    likes: 2,
    views: 2,
    totalReplies: 1,
    replies: [
      {
        id: "reply-1",
        author: "Ben",
        text: "Nested reply",
        timeAgo: "30m",
        likes: 1,
        views: 1,
        totalReplies: 0,
        replies: [],
      },
    ],
  },
];

describe("CommentModal inline thread", () => {
  let originalIntersectionObserver;

  beforeEach(() => {
    CommentModel.getComments.mockResolvedValue(thread);
    LikeModel.checkIfLiked.mockResolvedValue(false);
    saveModel.checkIfSaved.mockResolvedValue(false);
    ShareModal.mockClear();
    SaveFolderModal.mockClear();
    processEngagement.mockClear();
    processEngagement.mockResolvedValue({ success: true });
    originalIntersectionObserver = window.IntersectionObserver;
  });

  afterEach(() => {
    window.IntersectionObserver = originalIntersectionObserver;
    jest.useRealTimers();
  });

  it("renders nested replies with a compact row of supported actions", async () => {
    const { container } = render(
      <CommentModal
        content={{ id: "post-1", type: "post" }}
        currentUser={null}
        isMobile
        embedded
        inlineThread
      />,
    );

    await screen.findByText("Top-level comment");
    expect(container.querySelector(".comment-modal-inline-thread")).toBeInTheDocument();
    expect(screen.getByText("Nested reply")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reply to Ada, 1 replies" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Collapse 1 replies" })).toBeEnabled();
    expect(screen.getAllByRole("button", { name: /Like comment/ })).toHaveLength(2);
    expect(screen.getByLabelText("2 views")).toBeInTheDocument();
    expect(screen.getByLabelText("1 view")).toBeInTheDocument();
    expect(container.querySelectorAll(".comment-action.unavailable")).toHaveLength(0);
  });

  it("records a unique view after a comment stays visible", async () => {
    const observers = [];
    window.IntersectionObserver = jest.fn((callback) => {
      const observer = {
        callback,
        observe: jest.fn(),
        disconnect: jest.fn(),
      };
      observers.push(observer);
      return observer;
    });
    CommentModel.recordView.mockResolvedValue(3);
    jest.useFakeTimers();

    await act(async () => {
      render(
        <CommentModal
          content={{ id: "post-1", type: "post" }}
          currentUser={{ id: "viewer-1" }}
          isMobile
          embedded
          inlineThread
        />,
      );
      await Promise.resolve();
    });

    act(() => {
      observers.forEach((observer) => {
        observer.callback([{ isIntersecting: true, intersectionRatio: 0.8 }]);
      });
      jest.advanceTimersByTime(2000);
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(CommentModel.recordView).toHaveBeenCalledWith("comment-1");
    expect(CommentModel.recordView).toHaveBeenCalledWith("reply-1");
    expect(screen.getAllByLabelText("3 views")).toHaveLength(2);
  });

  it("keeps the reply action connected to the sticky thread composer", async () => {
    render(
      <CommentModal
        content={{ id: "post-1", type: "post" }}
        currentUser={null}
        isMobile
        embedded
        inlineThread
      />,
    );

    await screen.findByText("Top-level comment");
    fireEvent.click(screen.getByRole("button", { name: "Reply to Ada, 1 replies" }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText("Reply to Ada... (2 EP)")).toBeInTheDocument();
    });
  });

  it("auto-expands the comment composer and caps its height", async () => {
    CommentModel.getComments.mockResolvedValue([]);
    const { container } = render(
      <CommentModal
        content={{ id: "post-1", type: "post" }}
        currentUser={{ id: "viewer-1" }}
        embedded
      />,
    );

    await screen.findByText("No comments yet");
    const textarea = container.querySelector(".comment-input-wrapper textarea");
    Object.defineProperty(textarea, "scrollHeight", { configurable: true, value: 84 });
    fireEvent.change(textarea, { target: { value: "A comment that wraps onto multiple lines" } });
    expect(textarea.style.height).toBe("84px");

    Object.defineProperty(textarea, "scrollHeight", { configurable: true, value: 180 });
    fireEvent.change(textarea, { target: { value: "An even longer comment" } });
    expect(textarea.style.height).toBe("120px");

    fireEvent.change(textarea, { target: { value: "" } });
    expect(textarea.style.height).toBe("");
  });

  it("provides share and save actions for comments and replies", async () => {
    window.IntersectionObserver = undefined;
    render(
      <CommentModal
        content={{ id: "post-1", type: "post" }}
        currentUser={{ id: "viewer-1" }}
        isMobile
        embedded
        inlineThread
      />,
    );

    await screen.findByText("Top-level comment");
    expect(screen.getByRole("button", { name: "Share comment by Ada" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Save comment by Ada" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Share reply by Ben" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Save reply by Ben" })).toBeEnabled();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Share reply by Ben" }));
      await Promise.resolve();
    });
    expect(processEngagement).toHaveBeenCalledWith(expect.objectContaining({
      contentType: "comment",
      contentId: "reply-1",
      engagementType: "share",
    }));
    expect(ShareModal.mock.calls[0]?.[0]).toEqual(expect.objectContaining({
      contentType: "post",
      shareLabel: "reply",
      recordShare: false,
      shareUrlOverride: expect.stringContaining("?comment=reply-1"),
    }));
    fireEvent.click(screen.getByRole("button", { name: "Save reply by Ben" }));
    expect(SaveFolderModal.mock.calls[0]?.[0]).toEqual(expect.objectContaining({
      content: expect.objectContaining({ id: "reply-1", type: "comment" }),
    }));
  });
});
