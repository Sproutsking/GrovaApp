import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import adCampaignService from "../../services/ads/adCampaignService";
import SponsoredAdCard from "./SponsoredAdCard";

jest.mock("../../services/ads/adCampaignService", () => ({
  __esModule: true,
  default: {
    recordEvent: jest.fn(),
    setViewerControl: jest.fn(),
    getCampaignDossier: jest.fn(),
  },
}));

const ad = {
  campaign_id: "campaign-1",
  creator_id: "creator-1",
  campaign_name: "Spring launch",
  destination_url: "https://example.com",
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(window, "open").mockImplementation(() => null);
});

afterEach(() => jest.restoreAllMocks());

test("unlocks the ad record after a click event is recorded", async () => {
  adCampaignService.recordEvent.mockResolvedValue(false);

  render(<SponsoredAdCard ad={ad} onHidden={jest.fn()} />);

  expect(screen.queryByRole("button", { name: "Open ad record" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Learn more/ }));

  expect(await screen.findByRole("button", { name: "Open ad record" })).toBeTruthy();
  expect(adCampaignService.recordEvent).toHaveBeenCalledWith("campaign-1", "creator-1", "click");
});

test("does not unlock the ad record when event recording fails", async () => {
  const error = new Error("Campaign is not eligible for this viewer");
  adCampaignService.recordEvent.mockRejectedValue(error);
  const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});

  render(<SponsoredAdCard ad={ad} onHidden={jest.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: /Learn more/ }));

  await waitFor(() => expect(consoleError).toHaveBeenCalledWith("[Ads] Could not record campaign click:", error));
  expect(screen.queryByRole("button", { name: "Open ad record" })).toBeNull();
});
