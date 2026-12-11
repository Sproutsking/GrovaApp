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
