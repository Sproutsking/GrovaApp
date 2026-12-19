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

  it("shows the premium referral experience when that model is active", async () => {
    supabase.rpc.mockResolvedValueOnce({ data: { active_model: "premium_referral" }, error: null });

    render(<AmbassadorProgramRouter />);

    expect(await screen.findByText("Premium referral dashboard")).toBeTruthy();
    expect(screen.queryByText("Legacy commission dashboard")).toBeNull();
  });

  it("preserves the legacy dashboard when commission mode is active", async () => {
    supabase.rpc.mockResolvedValueOnce({ data: { active_model: "commission" }, error: null });

    render(<AmbassadorProgramRouter />);

    expect(await screen.findByText("Legacy commission dashboard")).toBeTruthy();
    await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith("get_ambassador_program_config"));
  });
});
