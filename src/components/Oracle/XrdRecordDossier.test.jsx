import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import XrdRecordDossier from "./XrdRecordDossier";

test("keeps platform content matches distinct from stored XRC records", () => {
  render(
    <XrdRecordDossier
      record={{
        record_id: "post:post-1",
        stream_type: "XCRC",
        payload: { event: "post_match", text: "Public post content" },
        _matchType: "post",
      }}
      xrcService={{ verifyRecord: jest.fn() }}
      onClose={jest.fn()}
    />,
  );

  expect(screen.getByText("Public post content")).toBeTruthy();
  expect(screen.getByText("This is a source search result, not a stored XRC-chain event.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /check xrc integrity/i })).toBeNull();
});

test("checks stored-record hash integrity on request and presents the returned status", async () => {
  const verifyRecord = jest.fn().mockResolvedValue({ status: "valid" });
  render(
    <XrdRecordDossier
      record={{
        record_id: "record-1",
        record_hash: "hash-value",
        previous_hash: "previous-hash",
        actor_id: "actor-1",
        stream_type: "XCRC",
        timestamp: "2025-01-01T00:00:00.000Z",
        payload: { event: "post_created" },
      }}
      xrcService={{ verifyRecord }}
      onClose={jest.fn()}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: "Check XRC integrity" }));

  await waitFor(() => expect(verifyRecord).toHaveBeenCalledWith("record-1"));
  expect(await screen.findByText("valid")).toBeTruthy();
});
