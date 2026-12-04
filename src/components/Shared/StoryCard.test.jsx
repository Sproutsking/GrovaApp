import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import StoryCard from "./StoryCard";

jest.mock("./ProfilePreview", () => () => null);
jest.mock("./ReactionPanel", () => () => null);
jest.mock("../Modals/CommentModal", () => () => null);
jest.mock("../Modals/ShareModal", () => () => null);
jest.mock("./ParsedText", () => ({ text }) => <>{text}</>);
jest.mock("./JourneyStoryCard", () => () => null);

describe("StoryCard", () => {
  it("places the category opposite a concise read action", () => {
    const story = {
      id: "story-1",
      user_id: "author-1",
      title: "A story title",
      preview: "A short preview.",
      full_content: "The complete story.",
      category: "Culture",
      unlock_cost: 0,
      cover_image_id: null,
    };
    const onOpenFull = jest.fn();
    render(<StoryCard story={story} onOpenFull={onOpenFull} />);

    const actions = screen.getByText("Culture").closest(".story-card-actions");
    const readButton = screen.getByRole("button", { name: "Read story" });
    const card = document.querySelector(".story-card");
    const cover = card.querySelector(".story-cover");

    expect(actions).toContainElement(readButton);
    expect(readButton).toHaveClass("unlocked");
    expect(window.getComputedStyle(card).position).toBe("relative");
    expect(window.getComputedStyle(card).padding).toBe("0px");
    expect(window.getComputedStyle(cover).width).toBe("100%");
    fireEvent.click(readButton);
    expect(onOpenFull).toHaveBeenCalledWith(story);
  });
});
