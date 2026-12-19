import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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

  it("shows both Referral and Ambassador entries when Ambassador is enabled", async () => {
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
    expect(screen.getByRole("button", { name: "Referral Program" })).toBeInTheDocument();
  });

  it("hides only Ambassador when disabled and retains Referral", async () => {
    supabase.rpc.mockResolvedValueOnce({ data: { ambassador_enabled: false }, error: null });
    render(<ServicesModal onClose={jest.fn()} setActiveTab={jest.fn()} />);

    await waitFor(() => expect(screen.getByTestId("services-panel")).toHaveAttribute("aria-busy", "false"));
    expect(await screen.findByRole("button", { name: "Referral Program" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ambassador Program" })).not.toBeInTheDocument();
  });

  it("fails closed and reports missing Ambassador availability", async () => {
    supabase.rpc.mockResolvedValueOnce({ data: {}, error: null });
    render(<ServicesModal onClose={jest.fn()} setActiveTab={jest.fn()} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(/availability is unavailable/i);
    expect(screen.queryByRole("button", { name: "Ambassador Program" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Referral Program" })).toBeInTheDocument();
  });
});
