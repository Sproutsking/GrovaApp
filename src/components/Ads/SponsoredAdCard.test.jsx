import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import adCampaignService from "../../services/ads/adCampaignService";
import GlobalVideoState from "../../services/video/GlobalVideoState";
import SponsoredAdCard from "./SponsoredAdCard";

jest.mock("../../services/ads/adCampaignService", () => ({
  __esModule: true,
  default: {
    recordEvent: jest.fn(),
    setViewerControl: jest.fn(),
    getCampaignDossier: jest.fn(),
  },
}));

jest.mock("../../services/video/GlobalVideoState", () => ({
  __esModule: true,
  default: {
    getGlobalMuteState: jest.fn(() => false),
    setGlobalPlayState: jest.fn(),
    claimPlayback: jest.fn(),
    register: jest.fn(() => jest.fn()),
    subscribe: jest.fn(() => jest.fn()),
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

test("playing the sponsored video pauses other feed videos", () => {
  render(<SponsoredAdCard ad={ad} onHidden={jest.fn()} />);

  fireEvent.play(screen.getByLabelText("Spring launch sponsored video"));

  expect(GlobalVideoState.claimPlayback).toHaveBeenCalledWith("ad:campaign-1");
});

test("a creator video starting pauses the sponsored video", () => {
  const pause = jest.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  let onPlaybackState;
  GlobalVideoState.subscribe.mockImplementation((callback) => {
    onPlaybackState = callback;
    return jest.fn();
  });

  render(<SponsoredAdCard ad={ad} onHidden={jest.fn()} />);
  const video = screen.getByLabelText("Spring launch sponsored video");
  Object.defineProperty(video, "paused", { configurable: true, value: false });
  onPlaybackState({ play: true, mute: false, volume: 1, activeVideoId: "post:creator-1:video-1" });

  expect(pause).toHaveBeenCalled();
});

test("submits a separate viewer report with its selected reason", async () => {
  adCampaignService.setViewerControl.mockResolvedValue(undefined);

  render(<SponsoredAdCard ad={ad} onHidden={jest.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Campaign options" }));
  fireEvent.click(screen.getByRole("button", { name: "Report campaign" }));
  fireEvent.change(screen.getByLabelText("Why are you reporting this campaign?"), {
    target: { value: "Unsafe destination" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Send report" }));

  await waitFor(() => expect(adCampaignService.setViewerControl).toHaveBeenCalledWith(
    "campaign-1",
    "reported",
    "Unsafe destination",
  ));
  expect(await screen.findByText("Report sent. Thank you for helping keep campaigns accountable.")).toBeTruthy();
});
