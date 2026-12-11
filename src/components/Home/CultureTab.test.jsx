import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import CultureTab from "./CultureTab";

const mockGetTrendingContent = jest.fn();
const mockGetCategories = jest.fn();
const mockGetCategoryContent = jest.fn();

jest.mock("../../services/explore/cultureService", () => ({
  __esModule: true,
  default: {
    getTrendingContent: (...args) => mockGetTrendingContent(...args),
    getCategories: (...args) => mockGetCategories(...args),
    getCategoryContent: (...args) => mockGetCategoryContent(...args),
  },
}));
jest.mock("../Shared/ProfilePreview", () => () => null);
jest.mock("../Shared/ReactionPanel", () => () => null);
jest.mock("../Shared/UnifiedLoader", () => () => null);
jest.mock("../../services/shared/mediaUrlService", () => ({
  __esModule: true,
  default: { getImageUrl: jest.fn(), getVideoUrl: jest.fn() },
}));

describe("CultureTab category picker", () => {
  beforeEach(() => {
    mockGetTrendingContent.mockReset().mockResolvedValue([]);
    mockGetCategories.mockReset().mockResolvedValue([]);
    mockGetCategoryContent.mockReset().mockResolvedValue({ posts: [], reels: [], stories: [] });
  });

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

  it("loads the Agriculture Culture category", async () => {
    mockGetCategories.mockResolvedValue([{ id: "agriculture-id", slug: "agriculture" }]);
    render(<CultureTab isActive />);

    await screen.findByText("Your next discovery starts here.");
    fireEvent.click(screen.getByRole("button", { name: /for you/i }));
    fireEvent.click(screen.getByRole("button", { name: /^🌾 agriculture$/i }));

    await screen.findByRole("button", { name: /agriculture/i });
    expect(mockGetCategoryContent).toHaveBeenCalledWith("agriculture-id", 0, 20);
  });

  it("shows a retryable load error instead of an empty-feed message", async () => {
    mockGetTrendingContent.mockRejectedValue(new Error("Service unavailable"));
    render(<CultureTab isActive />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Culture could not be loaded.");
    expect(screen.queryByText("Your next discovery starts here.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument();
  });

  it("closes when Escape is pressed", async () => {
    render(<CultureTab isActive />);

    await screen.findByText("Your next discovery starts here.");
    fireEvent.click(screen.getByRole("button", { name: /for you/i }));
    fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByRole("button", { name: /afro music/i })).not.toBeInTheDocument();
  });
});
