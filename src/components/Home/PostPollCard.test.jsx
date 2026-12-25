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
    expect(screen.getByText("1 vote cast")).toBeTruthy();
  });

  it("confirms the EP price and protocol fee before a paid vote", async () => {
    postPollService.getResults.mockResolvedValue({
      question: "Which feature next?",
      options: [
        { index: 0, text: "Messages", votes: 0 },
        { index: 1, text: "Groups", votes: 0 },
      ],
      totalVotes: 0,
      selectedOption: null,
      endsAt: null,
      voteCostEP: 25,
      protocolFeePct: 20,
      voteFeeEP: 5,
      totalCostEP: 30,
      isCreator: false,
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
      voteCostEP: 25,
      protocolFeePct: 20,
      voteFeeEP: 5,
      totalCostEP: 30,
      isCreator: false,
    });

    render(
      <PostPollCard
        postId="paid-post"
        poll={{ question: "Which feature next?", options: ["Messages", "Groups"], vote_cost_ep: 25 }}
        currentUser={{ id: "voter-1" }}
        creatorId="creator-1"
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Vote for Messages" }));

    expect(screen.getByText(/Xeevia protocol fee/)).toBeTruthy();
    expect(screen.getByText(/Total charged/)).toBeTruthy();
    expect(postPollService.vote).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Confirm · 30 EP" }));
    await waitFor(() => expect(postPollService.vote).toHaveBeenCalledWith("paid-post", 0));
  });

  it("shows the proportional split after multiple users vote", async () => {
    postPollService.getResults.mockResolvedValue({
      question: "Which feature next?",
      options: [
        { index: 0, text: "Messages", votes: 1 },
        { index: 1, text: "Groups", votes: 1 },
      ],
      totalVotes: 2,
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

    const selectedOption = await screen.findByRole("button", { name: "Messages, 50 percent, 1 votes" });
    expect(selectedOption).toBeTruthy();
    expect(screen.getByRole("button", { name: "Groups, 50 percent, 1 votes" })).toBeTruthy();
    const resultStats = selectedOption.querySelector(".post-poll-card-result-stats");
    const resultMeta = resultStats.querySelector(".post-poll-card-result-meta");
    const percentage = resultStats.querySelector(".post-poll-card-percentage");
    expect(resultMeta.contains(resultStats.querySelector(".post-poll-card-your-vote"))).toBe(true);
    expect(resultMeta.nextElementSibling).toBe(percentage);
    expect(resultStats.textContent).toContain("1 vote");
    expect(resultStats.textContent).toContain("YOUR VOTE");
  });
});
