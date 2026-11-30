import React from "react";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import MobileBottomNav from "./MobileBottomNav";

jest.mock("./ServicesModalRouter", () => () => null);

describe("MobileBottomNav create button", () => {
  const renderNav = (activeTab, activeHomeTab) => (
    <MobileBottomNav
      activeTab={activeTab}
      activeHomeTab={activeHomeTab}
      setActiveTab={jest.fn()}
    />
  );

  it("shows Create throughout Home but not in other sections", () => {
    const { rerender } = render(renderNav("home", "feed"));
    expect(screen.getByRole("button", { name: "Create" })).toBeInTheDocument();

    rerender(renderNav("home", "culture"));
    expect(screen.getByRole("button", { name: "Create" })).toBeInTheDocument();

    rerender(renderNav("search"));
    expect(screen.queryByRole("button", { name: "Create" })).not.toBeInTheDocument();
  });
});
