import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import CultureTab from "./CultureTab";

jest.mock("../../services/explore/cultureService", () => ({
  __esModule: true,
  default: { getTrendingContent: () => Promise.resolve([]) },
}));
jest.mock("../Shared/ProfilePreview", () => () => null);
jest.mock("../Shared/ReactionPanel", () => () => null);
jest.mock("../Shared/UnifiedLoader", () => () => null);
jest.mock("../../services/shared/mediaUrlService", () => ({
  __esModule: true,
  default: { getImageUrl: jest.fn(), getVideoUrl: jest.fn() },
}));

describe("CultureTab category picker", () => {
  beforeAll(() => {
    HTMLElement.prototype.scrollTo = jest.fn();
  });

  it("closes when the user taps outside the menu", async () => {
    render(<CultureTab isActive />);

    await screen.findByText("Your next discovery starts here.");
    fireEvent.click(screen.getByRole("button", { name: /for you/i }));
    expect(screen.getByRole("button", { name: /afro music/i })).toBeInTheDocument();

    fireEvent.pointerDown(document.body);

    expect(screen.queryByRole("button", { name: /afro music/i })).not.toBeInTheDocument();
  });

  it("closes when Escape is pressed", async () => {
    render(<CultureTab isActive />);

    await screen.findByText("Your next discovery starts here.");
    fireEvent.click(screen.getByRole("button", { name: /for you/i }));
    fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByRole("button", { name: /afro music/i })).not.toBeInTheDocument();
  });
});
