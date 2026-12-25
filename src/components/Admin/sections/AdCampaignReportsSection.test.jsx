import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { supabase } from "../../../services/config/supabase";
import AdCampaignReportsSection from "./AdCampaignReportsSection";

jest.mock("../../../services/config/supabase", () => ({
  supabase: { rpc: jest.fn() },
}));

beforeEach(() => jest.clearAllMocks());

test("only authorized admin roles load the ad report queue", () => {
  render(<AdCampaignReportsSection adminData={{ role: "admin" }} />);
  expect(supabase.rpc).not.toHaveBeenCalled();
});

test("a CEO can review and resolve a pending report", async () => {
  supabase.rpc
    .mockResolvedValueOnce({
      data: [{
        report_id: "report-1",
        campaign_id: "campaign-1",
        campaign_name: "Spring launch",
        advertiser_name: "Brand",
        reason: "Misleading",
        created_at: "2026-01-01T00:00:00.000Z",
      }],
      error: null,
    })
    .mockResolvedValueOnce({ data: null, error: null })
    .mockResolvedValueOnce({ data: [], error: null });

  render(<AdCampaignReportsSection adminData={{ role: "ceo_owner" }} />);

  expect(await screen.findByText("Spring launch")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Resolve" }));

  await waitFor(() => expect(supabase.rpc).toHaveBeenNthCalledWith(2, "resolve_ad_campaign_report", {
    p_report_id: "report-1",
    p_status: "resolved",
    p_review_note: null,
  }));
  expect(await screen.findByText("No pending ad reports.")).toBeTruthy();
});
