import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { supabase } from "../../services/config/supabase";
import AmbassadorProgramRouter from "./AmbassadorProgramRouter";

jest.mock("../../services/config/supabase", () => ({
  supabase: { rpc: jest.fn() },
}));

jest.mock("../Auth/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "user-1" },
    profile: { id: "user-1" },
    loading: false,
  }),
}));

jest.mock("./AmbassadorView", () => () => <div>Legacy commission dashboard</div>);
jest.mock("./PremiumReferralView", () => () => <div>Premium referral dashboard</div>);

describe("AmbassadorProgramRouter", () => {
  beforeEach(() => jest.clearAllMocks());

  it("keeps Ambassador as a separate experience regardless of referral settings", async () => {
    supabase.rpc.mockResolvedValueOnce({
      data: { ambassador_enabled: true, active_model: "premium_referral" },
      error: null,
    });

    render(<AmbassadorProgramRouter />);

    expect(await screen.findByText("Legacy commission dashboard")).toBeTruthy();
    expect(screen.queryByText("Premium referral dashboard")).toBeNull();
  });

  it("hides the user-facing Ambassador experience when disabled", async () => {
    supabase.rpc.mockResolvedValueOnce({ data: { ambassador_enabled: false }, error: null });

    render(<AmbassadorProgramRouter />);

    await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith("get_ambassador_program_config"));
    expect(screen.queryByText("Legacy commission dashboard")).toBeNull();
    expect(screen.queryByText("Premium referral dashboard")).toBeNull();
  });

  it("keeps the Referral experience available independently", async () => {
    render(<AmbassadorProgramRouter program="referral" />);

    expect(await screen.findByText("Premium referral dashboard")).toBeTruthy();
    expect(supabase.rpc).not.toHaveBeenCalled();
  });
});
