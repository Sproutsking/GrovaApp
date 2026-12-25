import { supabase } from "../config/supabase";
import adCampaignService from "./adCampaignService";

jest.mock("../config/supabase", () => ({
  supabase: { rpc: jest.fn() },
}));

beforeEach(() => {
  jest.clearAllMocks();
});

test("campaign dossier uses the permission-checked server RPC", async () => {
  const dossier = { campaign: { id: "campaign-1" } };
  supabase.rpc.mockResolvedValue({ data: dossier, error: null });

  await expect(adCampaignService.getCampaignDossier("campaign-1")).resolves.toBe(dossier);
  expect(supabase.rpc).toHaveBeenCalledWith("get_ad_campaign_dossier", {
    p_campaign_id: "campaign-1",
  });
});

test("campaign dossier surfaces authorization and load errors", async () => {
  const error = new Error("Campaign record is not available");
  supabase.rpc.mockResolvedValue({ data: null, error });

  await expect(adCampaignService.getCampaignDossier("campaign-1")).rejects.toBe(error);
});

test("viewer history is loaded through the private campaign-record RPC", async () => {
  const records = [{ campaign_id: "campaign-1", event_count: 2 }];
  supabase.rpc.mockResolvedValue({ data: records, error: null });

  await expect(adCampaignService.listMyCampaignRecords()).resolves.toBe(records);
  expect(supabase.rpc).toHaveBeenCalledWith("get_my_ad_campaign_records");
});

test("creator withdrawal and campaign controls use their guarded RPCs", async () => {
  supabase.rpc
    .mockResolvedValueOnce({ data: null, error: null })
    .mockResolvedValueOnce({ data: "paused", error: null })
    .mockResolvedValueOnce({ data: 120, error: null });

  await expect(adCampaignService.withdrawOffer("offer-1")).resolves.toBeUndefined();
  await expect(adCampaignService.setCampaignDeliveryStatus("campaign-1", "pause")).resolves.toBe("paused");
  await expect(adCampaignService.cancelFundedCampaign("campaign-1")).resolves.toBe(120);

  expect(supabase.rpc).toHaveBeenNthCalledWith(1, "withdraw_ad_offer", {
    p_offer_id: "offer-1",
  });
  expect(supabase.rpc).toHaveBeenNthCalledWith(2, "set_ad_campaign_delivery_status", {
    p_campaign_id: "campaign-1",
    p_action: "pause",
  });
  expect(supabase.rpc).toHaveBeenNthCalledWith(3, "cancel_funded_ad_campaign", {
    p_campaign_id: "campaign-1",
  });
});

test("campaign control RPC errors are surfaced", async () => {
  const error = new Error("Campaign cannot perform this action");
  supabase.rpc.mockResolvedValue({ data: null, error });

  await expect(adCampaignService.setCampaignDeliveryStatus("campaign-1", "resume")).rejects.toBe(error);
});
