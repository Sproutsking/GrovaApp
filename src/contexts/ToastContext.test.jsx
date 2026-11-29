import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { notifySavedSuccessfully, ToastProvider } from "./ToastContext";

function SaveAction() {
  return (
    <button type="button" onClick={() => notifySavedSuccessfully("Account preferences are up to date.")}>
      Save
    </button>
  );
}

describe("saved-success feedback", () => {
  it("shows a compact accessible success popup after a save completes", () => {
    render(
      <ToastProvider>
        <SaveAction />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    const popup = screen.getByRole("status");
    expect(popup).toHaveTextContent("Saved successfully");
    expect(popup).toHaveTextContent("Account preferences are up to date.");
    expect(popup).toHaveAttribute("aria-live", "polite");
  });
});
