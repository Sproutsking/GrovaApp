import React from "react";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import MediaPopup from "./MediaPopup";

describe("MediaPopup chat actions", () => {
  it("shows a vertical file, poll, and emoji menu without GIF or meme actions", () => {
    render(
      <MediaPopup
        triggerRect={{ top: 500, bottom: 540, left: 20, right: 60, width: 40, height: 40 }}
        onCreatePoll={jest.fn()}
        onClose={jest.fn()}
        onEmojiSelect={jest.fn()}
        onFileSelect={jest.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Upload a file" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create poll" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Emoji" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "GIF" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Meme" })).not.toBeInTheDocument();

    const toolbar = screen.getByRole("button", { name: "Create poll" }).parentElement;
    expect(toolbar).toHaveStyle({ flexDirection: "column" });
  });

  it("opens the poll creator action and closes the menu", () => {
    const onCreatePoll = jest.fn();
    const onClose = jest.fn();
    render(
      <MediaPopup
        triggerRect={{ top: 500, bottom: 540, left: 20, right: 60, width: 40, height: 40 }}
        onCreatePoll={onCreatePoll}
        onClose={onClose}
      />,
    );

    screen.getByRole("button", { name: "Create poll" }).click();

    expect(onCreatePoll).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
