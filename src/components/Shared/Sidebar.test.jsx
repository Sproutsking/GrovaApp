import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import Sidebar from "./Sidebar";

describe("Sidebar social buttons", () => {
  let openWindow;

  beforeEach(() => {
    openWindow = jest.spyOn(window, "open").mockImplementation(() => null);
  });

  afterEach(() => {
    openWindow.mockRestore();
  });

  it("opens the official X and Discord links in a protected new tab", () => {
    render(<Sidebar activeTab="home" setActiveTab={jest.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "X" }));
    fireEvent.click(screen.getByRole("button", { name: "Discord" }));

    expect(openWindow).toHaveBeenNthCalledWith(1, "https://x.com/XeeviaGlobal", "_blank", "noopener,noreferrer");
    expect(openWindow).toHaveBeenNthCalledWith(2, "https://discord.gg/y2Jcu9rTMS", "_blank", "noopener,noreferrer");
  });

  it.each(["Facebook", "TikTok"])("shows a Coming Soon popup for %s", (network) => {
    render(<Sidebar activeTab="home" setActiveTab={jest.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: network }));

    expect(screen.getByRole("dialog")).toHaveTextContent(`${network} is coming soon`);
    expect(openWindow).not.toHaveBeenCalled();
  });

  it("renders a brand icon for each of the four social buttons", () => {
    render(<Sidebar activeTab="home" setActiveTab={jest.fn()} />);

    expect(screen.getByTestId("social-icon-x")).toHaveClass("fa-x-twitter");
    expect(screen.getByTestId("social-icon-facebook")).toHaveClass("fa-facebook-f");
    expect(screen.getByTestId("social-icon-discord")).toHaveClass("fa-discord");
    expect(screen.getByTestId("social-icon-tiktok")).toHaveClass("fa-tiktok");
  });
});
