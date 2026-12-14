import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import MessageDeletionControls from "./MessageDeletionControls";
import messageDeletionService from "../../services/messages/messageDeletionService";

jest.mock("../../services/messages/messageDeletionService", () => ({
  __esModule: true,
  default: {
    getPendingRequests: jest.fn().mockResolvedValue([]),
    subscribeToRequests: jest.fn(() => ({})),
    removeSubscription: jest.fn(),
    submit: jest.fn(),
    respond: jest.fn(),
  },
}));

describe("MessageDeletionControls", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    messageDeletionService.getPendingRequests.mockResolvedValue([]);
    messageDeletionService.submit.mockResolvedValue({
      deletedIds: ["message-1"],
      staleIds: ["message-2"],
      requestedCount: 0,
      hiddenCount: 0,
    });
  });

  it("completes available deletions and clears selected messages that became stale", async () => {
    const onCancelSelection = jest.fn();
    const onMessagesRemoved = jest.fn();
    await act(async () => {
      render(
        <MessageDeletionControls
          kind="direct"
          conversationId="conversation-1"
          userId="me"
          selectionMode
          selectedMessages={[
            { id: "message-1", sender_id: "me" },
            { id: "message-2", sender_id: "me" },
          ]}
          onCancelSelection={onCancelSelection}
          onMessagesRemoved={onMessagesRemoved}
        />,
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Delete selected messages" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete for everyone" }));

    await waitFor(() => {
      expect(messageDeletionService.submit).toHaveBeenCalledWith(
        "direct",
        "conversation-1",
        ["message-1", "message-2"],
        "everyone",
      );
    });
    expect(onMessagesRemoved).toHaveBeenCalledWith(
      ["message-1", "message-2"],
      { action: "everyone", deletedIds: ["message-1"] },
    );
    expect(onCancelSelection).toHaveBeenCalled();
    expect(await screen.findByRole("status")).toHaveTextContent("already unavailable");
  });

  it("offers moderators delete-for-everyone while preserving author approval requests", async () => {
    await act(async () => {
      render(
        <MessageDeletionControls
          kind="community"
          conversationId="channel-1"
          userId="moderator"
          canDeleteOthers
          selectionMode
          selectedMessages={[{ id: "message-1", user_id: "author" }]}
        />,
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Delete selected messages" }));

    expect(screen.getByRole("button", { name: "Delete for everyone" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Request to delete" })).toBeInTheDocument();
  });

  it("does not load deletion requests before a conversation is selected", () => {
    render(
      <MessageDeletionControls
        kind="community"
        conversationId={null}
        userId="member"
        selectedMessages={[]}
      />,
    );

    expect(messageDeletionService.getPendingRequests).not.toHaveBeenCalled();
    expect(messageDeletionService.subscribeToRequests).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
