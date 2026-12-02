import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { Portfolio } from "./Portfolio";

describe("Portfolio", () => {
  it("saves a live portfolio link with owner-selected visibility", async () => {
    const onSavePortfolioLink = jest.fn().mockResolvedValue(undefined);
    render(
      <Portfolio
        own
        vis={[]}
        portfolioLinks={[]}
        go={jest.fn()}
        onSavePortfolioLink={onSavePortfolioLink}
        onDeletePortfolioLink={jest.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Add link" }));
    fireEvent.change(screen.getByLabelText("Label"), { target: { value: "Project site" } });
    fireEvent.change(screen.getByLabelText("URL"), { target: { value: "https://example.test/project" } });
    fireEvent.change(screen.getByLabelText("Visibility"), { target: { value: "public" } });
    fireEvent.click(within(screen.getByRole("form", { name: "Portfolio link form" })).getByRole("button", { name: "Add link" }));

    await waitFor(() => expect(onSavePortfolioLink).toHaveBeenCalledWith({
      category: "portfolio",
      label: "Project site",
      url: "https://example.test/project",
      visibility: "public",
    }, null));
  });

  it("shows only public links to a visitor and offers no management controls", () => {
    render(
      <Portfolio
        own={false}
        vis={[]}
        portfolioLinks={[
          { id: "public", label: "Public site", url: "https://example.test/public", visibility: "public" },
          { id: "private", label: "Private site", url: "https://example.test/private", visibility: "private" },
        ]}
        go={jest.fn()}
      />,
    );

    expect(screen.getByText("Public site")).toBeInTheDocument();
    expect(screen.queryByText("Private site")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add link" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  });
});
