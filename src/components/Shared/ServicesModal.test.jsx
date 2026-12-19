import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { supabase } from "../../services/config/supabase";
import ServicesModal from "./ServicesModal";

jest.mock("../../services/config/supabase", () => ({
  supabase: { rpc: jest.fn() },
}));

describe("ServicesModal merchandise entry", () => {
  beforeEach(() => {
    supabase.rpc.mockResolvedValue({ data: { ambassador_enabled: true }, error: null });
  });

  it("opens the storefront from Services and returns to the service list", async () => {
    render(
      <ServicesModal
        onClose={jest.fn()}
        setActiveTab={jest.fn()}
      />,
    );

    await waitFor(() => expect(screen.getByTestId("services-panel")).toHaveAttribute("aria-busy", "false"));
    fireEvent.click(screen.getByRole("button", { name: "Merchandise" }));
    expect(screen.getByRole("heading", { name: /Made for what’s next/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Services" }));
    expect(screen.getByRole("button", { name: "Merchandise" })).toBeInTheDocument();
  });

  it("shows Referral and Ambassador separately when Ambassador is enabled", async () => {
    const setActiveTab = jest.fn();
    render(
      <ServicesModal
        onClose={jest.fn()}
        setActiveTab={setActiveTab}
      />,
    );

    await waitFor(() => expect(screen.getByTestId("services-panel")).toHaveAttribute("aria-busy", "false"));
    fireEvent.click(await screen.findByRole("button", { name: "Ambassador Program" }));
    expect(setActiveTab).toHaveBeenCalledWith("ambassador");
    expect(screen.getByRole("button", { name: "Referral" })).toBeInTheDocument();
  });

  it("hides only Ambassador when disabled and retains Referral", async () => {
    supabase.rpc.mockResolvedValueOnce({ data: { ambassador_enabled: false }, error: null });
    render(<ServicesModal onClose={jest.fn()} setActiveTab={jest.fn()} />);

    await waitFor(() => expect(screen.getByTestId("services-panel")).toHaveAttribute("aria-busy", "false"));
    expect(await screen.findByRole("button", { name: "Referral" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ambassador Program" })).not.toBeInTheDocument();
  });

  it("fails closed and reports missing Ambassador availability", async () => {
    supabase.rpc.mockResolvedValueOnce({ data: {}, error: null });
    render(<ServicesModal onClose={jest.fn()} setActiveTab={jest.fn()} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(/availability is unavailable/i);
    expect(screen.queryByRole("button", { name: "Ambassador Program" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Referral" })).toBeInTheDocument();
  });

  it("keeps Navigation first and alphabetizes tiles within each section", async () => {
    render(<ServicesModal onClose={jest.fn()} setActiveTab={jest.fn()} />);

    await waitFor(() => expect(screen.getByTestId("services-panel")).toHaveAttribute("aria-busy", "false"));
    const groups = screen.getAllByRole("group");
    expect(groups.map((group) => group.getAttribute("aria-label"))).toEqual([
      "Navigate services",
      "Discover services",
      "Account services",
      "More services",
    ]);

    const discoverLabels = within(groups[1]).getAllByRole("button").map((button) => button.getAttribute("aria-label"));
    expect(discoverLabels).toEqual([...discoverLabels].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })));
    const accountLabels = within(groups[2]).getAllByRole("button").map((button) => button.getAttribute("aria-label"));
    expect(accountLabels).toEqual([...accountLabels].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })));
    const moreLabels = within(groups[3]).getAllByRole("button").map((button) => button.getAttribute("aria-label"));
    expect(moreLabels).toEqual([...moreLabels].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })));
  });
});
