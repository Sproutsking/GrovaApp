import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { notifyAdminActionFailed, notifySavedSuccessfully, ToastProvider } from "./ToastContext";

function SaveAction() {
  return (
    <button type="button" onClick={() => notifySavedSuccessfully("Account preferences are up to date.")}>
      Save
    </button>
  );
}

function FailedAction() {
  return (
    <button type="button" onClick={() => notifyAdminActionFailed(new Error("Database update was denied."))}>
      Save with error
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

  it("shows an accessible failure popup with the operation error", () => {
    render(
      <ToastProvider>
        <FailedAction />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Save with error" }));

    const popup = screen.getByRole("alert");
    expect(popup).toHaveTextContent("Action failed");
    expect(popup).toHaveTextContent("Database update was denied.");
    expect(popup).toHaveAttribute("aria-live", "assertive");
  });
});
