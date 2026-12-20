import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import DirectMessagePoll, { DirectMessagePollModal } from "./DirectMessagePoll";
import { parseDirectMessagePoll } from "../../services/messages/directMessagePoll";

jest.mock("../../services/messages/directMessagePollService", () => ({
  __esModule: true,
  default: {
    getResults: jest.fn(),
    vote: jest.fn(),
    subscribe: jest.fn(() => jest.fn()),
  },
}));

const pollService = require("../../services/messages/directMessagePollService").default;

describe("direct message polls", () => {
  beforeEach(() => jest.clearAllMocks());

  it("creates a poll message from the modal and preserves emoji", async () => {
    const onSubmit = jest.fn().mockResolvedValue(true);
    const onClose = jest.fn();
    render(<DirectMessagePollModal onSubmit={onSubmit} onClose={onClose} />);

    fireEvent.change(screen.getByLabelText("Question"), { target: { value: "Best emoji? 😀" } });
    fireEvent.change(screen.getByLabelText("Poll option 1"), { target: { value: "❤️" } });
    fireEvent.change(screen.getByLabelText("Poll option 2"), { target: { value: "👍" } });
    fireEvent.click(screen.getByRole("button", { name: "Send poll" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(parseDirectMessagePoll(onSubmit.mock.calls[0][0])).toEqual({
      version: 1,
      question: "Best emoji? 😀",
      options: ["❤️", "👍"],
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not submit a poll with duplicate answers", async () => {
    const onSubmit = jest.fn();
    render(<DirectMessagePollModal onSubmit={onSubmit} onClose={jest.fn()} />);

    fireEvent.change(screen.getByLabelText("Question"), { target: { value: "Choose" } });
    fireEvent.change(screen.getByLabelText("Poll option 1"), { target: { value: "Yes" } });
    fireEvent.change(screen.getByLabelText("Poll option 2"), { target: { value: " yes " } });
    fireEvent.click(screen.getByRole("button", { name: "Send poll" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("must be unique");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits a vote and renders poll counts", async () => {
    const onMessageClick = jest.fn();
    pollService.getResults.mockResolvedValue({
      totalVotes: 1,
      selectedOption: null,
      options: [
        { index: 0, text: "Yes", votes: 1, selected: false },
        { index: 1, text: "No", votes: 0, selected: false },
      ],
    });
    pollService.vote.mockResolvedValue({
      totalVotes: 2,
      selectedOption: 1,
      options: [
        { index: 0, text: "Yes", votes: 1, selected: false },
        { index: 1, text: "No", votes: 1, selected: true },
      ],
    });
    render(
      <div onClick={onMessageClick}>
        <DirectMessagePoll
          messageId="message-1"
          poll={{ question: "Join?", options: ["Yes", "No"] }}
        />
      </div>,
    );

    fireEvent.click(await screen.findByRole("button", { name: /No/ }));

    await waitFor(() => expect(pollService.vote).toHaveBeenCalledWith("message-1", 1));
    expect(await screen.findByText("2 votes")).toBeInTheDocument();
    expect(onMessageClick).not.toHaveBeenCalled();
  });
});
