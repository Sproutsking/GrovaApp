import React from "react";
import { cleanup, render, waitFor } from "@testing-library/react";
import MediaUploader from "./MediaUploader";

describe("MediaUploader incoming shared files", () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    URL.createObjectURL = jest.fn(() => "blob:shared-image");
    URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    cleanup();
    if (originalCreateObjectURL) URL.createObjectURL = originalCreateObjectURL;
    else delete URL.createObjectURL;
    if (originalRevokeObjectURL) URL.revokeObjectURL = originalRevokeObjectURL;
    else delete URL.revokeObjectURL;
  });

  it("adds a shared screenshot to the selected media", async () => {
    const screenshot = new File(["image data"], "screenshot.png", { type: "image/png" });
    const onMediaReady = jest.fn();

    render(
      <MediaUploader
        onMediaReady={onMediaReady}
        incomingFiles={[screenshot]}
        allowMixed
      />,
    );

    await waitFor(() => {
      expect(onMediaReady).toHaveBeenLastCalledWith(
        expect.objectContaining({
          items: expect.arrayContaining([
            expect.objectContaining({ file: screenshot, type: "image" }),
          ]),
        }),
      );
    });
  });
});
