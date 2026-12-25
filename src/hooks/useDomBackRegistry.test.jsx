import React, { useState } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import { BackNavigationProvider } from "../contexts/BackNavigationContext";
import useDomBackRegistry from "./useDomBackRegistry";

const DomBackHarness = () => {
  const [isOpen, setIsOpen] = useState(true);
  useDomBackRegistry();

  return isOpen
    ? <div data-back-close onClick={() => setIsOpen(false)}>Close overlay</div>
    : null;
};

const DialogBackHarness = () => {
  const [isOpen, setIsOpen] = useState(true);
  useDomBackRegistry();

  return isOpen
    ? (
      <section role="dialog" aria-modal="true" aria-label="Preferences">
        <button type="button" aria-label="Close preferences" onClick={() => setIsOpen(false)}>
          Close
        </button>
      </section>
    )
    : null;
};

describe("useDomBackRegistry", () => {
  it("closes marked overlays on Back without adding phantom history entries", async () => {
    const forwardSpy = jest.spyOn(window.history, "forward").mockImplementation(() => {});
    render(
      <BackNavigationProvider>
        <DomBackHarness />
      </BackNavigationProvider>,
    );

    await screen.findByText("Close overlay");
    const stateBeforeBack = window.history.state;

    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });

    await waitFor(() => {
      expect(screen.queryByText("Close overlay")).toBeNull();
    });
    expect(forwardSpy).toHaveBeenCalledTimes(1);
    expect(window.history.state).toEqual(stateBeforeBack);

    forwardSpy.mockRestore();
  });

  it("closes accessible modal dialogs through their existing close control", async () => {
    const forwardSpy = jest.spyOn(window.history, "forward").mockImplementation(() => {});
    render(
      <BackNavigationProvider>
        <DialogBackHarness />
      </BackNavigationProvider>,
    );

    await screen.findByRole("dialog", { name: "Preferences" });
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Preferences" })).toBeNull();
    });
    expect(forwardSpy).toHaveBeenCalledTimes(1);

    forwardSpy.mockRestore();
  });
});
