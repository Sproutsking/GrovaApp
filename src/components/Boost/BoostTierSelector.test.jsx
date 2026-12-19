import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import BoostTierSelector from "./BoostTierSelector";

test("renders selectable plans and reports the chosen tier", () => {
  const onSelectTier = jest.fn();
  render(<BoostTierSelector currentTier="silver" onSelectTier={onSelectTier} />);

  expect(screen.getByText("8 distinctive profile designs")).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole("button", { name: "Select Plan" })[0]);

  expect(onSelectTier).toHaveBeenCalledWith("gold");
});
