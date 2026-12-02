import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import CommentModal from "./CommentModal";
import CommentModel from "../../models/CommentModel";

jest.mock("../../models/CommentModel", () => ({
  __esModule: true,
  default: {
    getComments: jest.fn(),
    addComment: jest.fn(),
    recordView: jest.fn(),
  },
}));

jest.mock("../../services/economy/epEconomyService", () => ({
  processEngagement: jest.fn().mockResolvedValue({ success: true }),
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
});
