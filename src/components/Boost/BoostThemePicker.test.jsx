import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import BoostThemePicker from "./BoostThemePicker";

jest.mock("./BoostProfileCard", () => ({ __esModule: true, default: () => null }));

test("reveals all eight Diamond profile designs in the manage panel", () => {
  render(<BoostThemePicker tier="diamond" activeId="diamond-brilliant" />);

  fireEvent.click(screen.getByRole("button", { name: "Manage profile boost" }));

  [
    "Brilliant Cut",
    "Aether Crown",
    "Glacial Aurora",
    "Prism Vault",
    "Void Lattice",
    "Quantum Lattice",
    "Celestial Bloom",
    "Obsidian Rift",
  ].forEach((design) => {
    expect(screen.getByRole("button", { name: new RegExp(design) })).toBeInTheDocument();
  });
});
