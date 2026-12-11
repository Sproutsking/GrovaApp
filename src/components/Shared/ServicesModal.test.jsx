import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import ServicesModal from "./ServicesModal";

describe("ServicesModal merchandise entry", () => {
  it("opens the storefront from Services and returns to the service list", () => {
    render(
      <ServicesModal
        onClose={jest.fn()}
        setActiveTab={jest.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Merchandise" }));
    expect(screen.getByRole("heading", { name: /Made for what’s next/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Services" }));
    expect(screen.getByRole("button", { name: "Merchandise" })).toBeInTheDocument();
  });
});
