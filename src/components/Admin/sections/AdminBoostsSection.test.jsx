import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import AdminBoostsSection from "./AdminBoostsSection";
import { supabase } from "../../../services/config/supabase";

jest.mock("../../../services/config/supabase", () => ({
  supabase: {
    from: jest.fn(),
    rpc: jest.fn(),
  },
}));

describe("AdminBoostsSection", () => {
  const user = {
    id: "profile-1",
    full_name: "Riley User",
    username: "riley",
    email: "riley@example.test",
  };

  beforeEach(() => {
    jest.clearAllMocks();
    const query = {
      select: jest.fn().mockReturnThis(),
      is: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      or: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
      limit: jest.fn().mockResolvedValue({ data: [user], error: null }),
    };
    supabase.from.mockReturnValue(query);
    supabase.rpc.mockImplementation(async (_name, args) => ({
      data: args.p_confirm
        ? {
          success: true,
          tier: args.p_tier,
          ep_cost: 900,
          price_usd: 9,
          expires_at: "2027-01-01T00:00:00.000Z",
        }
        : {
          success: true,
          quote: true,
          tier: args.p_tier,
          days: args.p_days,
          ep_cost: args.p_tier === "diamond" ? 900 : 100,
          price_usd: args.p_tier === "diamond" ? 9 : 1,
        },
      error: null,
    }));
  });

  it("searches for a user and grants the selected tier for a custom duration", async () => {
    render(<AdminBoostsSection adminData={{ role: "ceo_owner" }} />);

    fireEvent.change(screen.getByLabelText("Find a user"), { target: { value: "riley" } });
    fireEvent.click(await screen.findByRole("button", { name: /Riley User/ }));
    fireEvent.change(screen.getByLabelText("Boost tier"), { target: { value: "diamond" } });
    fireEvent.change(screen.getByLabelText("Duration (days)"), { target: { value: "90" } });
    fireEvent.change(screen.getByPlaceholderText("e.g. Creator partnership reward"), {
      target: { value: "Creator reward" },
    });
    fireEvent.click(await screen.findByRole("button", { name: "Charge 900 EP & Gift Boost" }));

    await waitFor(() => {
      expect(supabase.rpc).toHaveBeenCalledWith("admin_grant_profile_boost", {
        p_user_id: user.id,
        p_tier: "diamond",
        p_days: 90,
        p_reason: "Creator reward",
        p_confirm: true,
        p_expected_ep_cost: 900,
      });
    });
    expect(await screen.findByText(/Diamond boost granted/)).toHaveTextContent(/900 CEO EP \(\$9.00 USD-equivalent\)/);
  });

  it("shows a clear error if the CEO balance cannot cover the grant", async () => {
    supabase.rpc.mockImplementation(async (_name, args) => args.p_confirm
      ? { data: null, error: { message: "Insufficient CEO EP balance" } }
      : {
        data: { success: true, quote: true, tier: args.p_tier, days: args.p_days, ep_cost: 100, price_usd: 1 },
        error: null,
      });
    render(<AdminBoostsSection adminData={{ role: "ceo_owner" }} />);

    fireEvent.change(screen.getByLabelText("Find a user"), { target: { value: "riley" } });
    fireEvent.click(await screen.findByRole("button", { name: /Riley User/ }));
    fireEvent.change(screen.getByPlaceholderText("e.g. Creator partnership reward"), {
      target: { value: "Creator reward" },
    });
    fireEvent.click(await screen.findByRole("button", { name: "Charge 100 EP & Gift Boost" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Insufficient CEO EP balance");
  });
});
