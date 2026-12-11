import * as xrcGuard from "./xrcGuard.js";
import { createXRCService } from "./xrcService";

const ACTOR_ID = "00000000-0000-4000-8000-000000000001";

beforeEach(() => {
  jest.spyOn(xrcGuard, "shouldRecord").mockReturnValue(true);
});

test.each([
  ["XCRC", "post_created"],
  ["XERC", "post_liked"],
  ["XERC", "follow_added"],
  ["XERC", "comment_added"],
  ["XERC", "content_shared"],
  ["XTRC", "ad_impression_recorded"],
  ["XTRC", "ad_campaign_refund_recorded"],
])("%s %s events do not append duplicate client records", async (streamType, event) => {
  const rpc = jest.fn();
  const service = createXRCService({ rpc });

  await expect(
    service.writeRecord(streamType, { event }, ACTOR_ID),
  ).resolves.toMatchObject({
    success: false,
    skipped: true,
    reason: "database-trigger-captured",
  });
  expect(rpc).not.toHaveBeenCalled();
});

test("non-triggered events use the server-computed v4 append RPC", async () => {
  const rpc = jest.fn().mockResolvedValue({
    data: [{ record_id: "record-1", record_hash: "server-hash", version: 4 }],
    error: null,
  });
  const service = createXRCService({ rpc });

  await expect(
    service.writeRecord(
      "XARC",
      { event: "identity_details_updated" },
      ACTOR_ID,
    ),
  ).resolves.toMatchObject({
    success: true,
    recordId: "record-1",
    hash: "server-hash",
    version: 4,
  });
  expect(rpc).toHaveBeenCalledWith(
    "append_xrc_record_v4",
    expect.objectContaining({
      p_stream_type: "XARC",
      p_actor_id: ACTOR_ID,
      p_source_operation: "client.identity_details_updated",
    }),
  );
});

test("authorized engagement reads are constrained to the current profile and XERC", async () => {
  const query = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    or: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    limit: jest.fn().mockResolvedValue({ data: [], error: null }),
  };
  const supabase = { from: jest.fn(() => query) };
  const service = createXRCService(supabase);

  await expect(service.listAuthorizedEngagementRecords(ACTOR_ID, 250)).resolves.toEqual([]);

  expect(supabase.from).toHaveBeenCalledWith("xrc_records");
  expect(query.select).toHaveBeenCalledWith(
    "record_id,stream_type,actor_id,timestamp,created_at,stream_sequence,event:payload->>event,subject_id:payload->>subject_id,subject_ids:payload->subject_ids",
  );
  expect(query.eq).toHaveBeenCalledWith("stream_type", "XERC");
  expect(query.or).toHaveBeenCalledWith(
    `actor_id.eq.${ACTOR_ID},payload->>subject_id.eq.${ACTOR_ID},payload->subject_ids.cs.["${ACTOR_ID}"]`,
  );
  expect(query.limit).toHaveBeenCalledWith(250);
});

test.each([
  ["invalid-profile", 20],
  [ACTOR_ID, 501],
  [ACTOR_ID, 0],
])("authorized engagement reads reject invalid input (%s, %s)", async (profileId, limit) => {
  const supabase = { from: jest.fn() };
  const service = createXRCService(supabase);

  await expect(service.listAuthorizedEngagementRecords(profileId, limit)).rejects.toThrow();
  expect(supabase.from).not.toHaveBeenCalled();
});
