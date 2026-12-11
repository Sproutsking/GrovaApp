import React from "react";
import { render, screen } from "@testing-library/react";
import adCampaignService from "../../services/ads/adCampaignService";
import AdRecordDashboard from "./AdRecordDashboard";

jest.mock("../../services/ads/adCampaignService", () => ({
  __esModule: true,
  default: { getCampaignDossier: jest.fn() },
}));

beforeEach(() => {
  jest.clearAllMocks();
});

test("shows separate viewer event shares and XRC capture coverage", async () => {
  adCampaignService.getCampaignDossier.mockResolvedValue({
    campaign: { name: "Spring launch", objective: "awareness", status: "active" },
    access: { is_viewer_participant: true },
    events: {
      totals: { impression: 10, click: 2, follow: 1, community_join: 0 },
      mine: { impression: 2, click: 1, follow: 0, community_join: 0 },
      my_shares_pct: { impression: 20, click: 50, follow: 0, community_join: 0 },
      my_recent_events: [],
    },
    settlement: { rule_version: "creator-market-v1", settled: false },
    xrc: { event_records_captured: 13, event_records_expected: 13, settlement_records_captured: 0 },
    creator_attribution: [],
  });

  render(<AdRecordDashboard campaignId="campaign-1" onClose={jest.fn()} />);

  expect(await screen.findByRole("heading", { name: "Spring launch" })).toBeTruthy();
  expect(screen.getByText(/20%/)).toBeTruthy();
  expect(screen.getByText(/50%/)).toBeTruthy();
  expect(screen.getByText(/\/ 13/)).toBeTruthy();
  expect(screen.getByText(/does not .*prove human attention/)).toBeTruthy();
});

test("shows access errors without rendering campaign details", async () => {
  adCampaignService.getCampaignDossier.mockRejectedValue(new Error("Campaign record is not available"));

  render(<AdRecordDashboard campaignId="campaign-private" onClose={jest.fn()} />);

  expect((await screen.findByRole("alert")).textContent).toContain("Campaign record is not available");
  expect(screen.queryByRole("heading", { name: "Spring launch" })).toBeNull();
});
