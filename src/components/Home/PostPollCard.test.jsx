import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import PostPollCard from "./PostPollCard";
import postPollService from "../../services/home/postPollService";

jest.mock("../../services/home/postPollService", () => ({
  __esModule: true,
  default: {
    getResults: jest.fn(),
    vote: jest.fn(),
  },
}));

describe("PostPollCard", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("shows options, records a vote, then renders the returned results", async () => {
    postPollService.getResults.mockResolvedValue({
      question: "Which feature next?",
      options: [
        { index: 0, text: "Messages", votes: 0 },
        { index: 1, text: "Groups", votes: 0 },
      ],
      totalVotes: 0,
      selectedOption: null,
      endsAt: null,
    });
    postPollService.vote.mockResolvedValue({
      question: "Which feature next?",
      options: [
        { index: 0, text: "Messages", votes: 1 },
        { index: 1, text: "Groups", votes: 0 },
      ],
      totalVotes: 1,
      selectedOption: 0,
      endsAt: null,
    });

    render(
      <PostPollCard
        postId="post-1"
        poll={{ question: "Which feature next?", options: ["Messages", "Groups"] }}
        currentUser={{ id: "user-1" }}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Vote for Messages" }));

    await waitFor(() => {
      expect(postPollService.vote).toHaveBeenCalledWith("post-1", 0);
    });
    const votedOption = await screen.findByRole("button", { name: "Messages, 100 percent, 1 votes" });
    expect(votedOption.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("1 vote")).toBeTruthy();
  });
});
