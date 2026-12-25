import React, { useState } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { BackNavigationProvider } from "../contexts/BackNavigationContext";
import { useNavigation } from "./useNavigation";
import { ensureHistoryIndex, getHistoryIndex } from "../utils/navigationHistory";

const NavigationHarness = () => {
  const [activeTab, setActiveTab] = useState("home");
  const [homeSection, setHomeSection] = useState("newsfeed");
  const [accountSection, setAccountSection] = useState("profile");
  const [activeHomeTab, setActiveHomeTab] = useState("feed");
  const { navigationDirection } = useNavigation(
    activeTab,
    homeSection,
    accountSection,
    setActiveTab,
    setHomeSection,
    setAccountSection,
    activeHomeTab,
    setActiveHomeTab,
  );

  return (
    <>
      <button type="button" onClick={() => setActiveTab("wallet")}>Open Wallet</button>
      <button type="button" onClick={() => setActiveTab("explore")}>Open Explore</button>
      <button type="button" onClick={() => setActiveHomeTab("stories")}>Open Home Stories</button>
      <output data-testid="active-route">{`${activeTab}|${navigationDirection}|${activeHomeTab}`}</output>
    </>
  );
};

describe("useNavigation", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", window.location.href);
    ensureHistoryIndex();
  });

  it("restores main sections across browser Back and Forward navigation", async () => {
    render(
      <BackNavigationProvider>
        <NavigationHarness />
      </BackNavigationProvider>,
    );
    await waitFor(() => expect(getHistoryIndex(window.history.state)).toBe(0));

    fireEvent.click(screen.getByRole("button", { name: "Open Wallet" }));
    await waitFor(() => {
      expect(screen.getByTestId("active-route")).toHaveTextContent("wallet|forward");
    });

    fireEvent.click(screen.getByRole("button", { name: "Open Explore" }));
    await waitFor(() => {
      expect(screen.getByTestId("active-route")).toHaveTextContent("explore|forward");
    });

    act(() => window.history.back());
    await waitFor(() => {
      expect(screen.getByTestId("active-route")).toHaveTextContent("wallet|back|feed");
    });

    act(() => window.history.forward());
    await waitFor(() => {
      expect(screen.getByTestId("active-route")).toHaveTextContent("explore|forward|feed");
    });
  });

  it("records Home subsections and restores them after visiting another app section", async () => {
    render(
      <BackNavigationProvider>
        <NavigationHarness />
      </BackNavigationProvider>,
    );
    await waitFor(() => expect(getHistoryIndex(window.history.state)).toBe(0));

    fireEvent.click(screen.getByRole("button", { name: "Open Home Stories" }));
    await waitFor(() => {
      expect(screen.getByTestId("active-route")).toHaveTextContent("home|forward|stories");
      expect(getHistoryIndex(window.history.state)).toBe(1);
    });

    fireEvent.click(screen.getByRole("button", { name: "Open Wallet" }));
    await waitFor(() => {
      expect(screen.getByTestId("active-route")).toHaveTextContent("wallet|forward|stories");
      expect(getHistoryIndex(window.history.state)).toBe(2);
    });

    act(() => window.history.back());
    await waitFor(() => {
      expect(screen.getByTestId("active-route")).toHaveTextContent("home|back|stories");
    });
  });
});
