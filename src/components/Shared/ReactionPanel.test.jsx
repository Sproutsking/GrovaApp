import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import ReactionPanel from "./ReactionPanel";
import LikeModel from "../../models/LikeModel";
import { canAffordEngagement, processEngagement } from "../../services/economy/epEconomyService";

jest.mock("../../models/LikeModel", () => ({
  __esModule: true,
  default: {
    checkIfLiked: jest.fn(),
    toggleLike: jest.fn(),
  },
}));

jest.mock("../../services/config/supabase", () => {
  const query = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    maybeSingle: jest.fn().mockResolvedValue({ data: null }),
  };
  return {
    supabase: {
      from: jest.fn(() => query),
    },
  };
});

jest.mock("../../services/home/viewsService", () => ({
  __esModule: true,
  default: { startTracking: jest.fn(() => jest.fn()) },
}));

jest.mock("../../services/economy/epEconomyService", () => ({
  __esModule: true,
  canAffordEngagement: jest.fn(),
  processEngagement: jest.fn(),
  invalidateEPCache: jest.fn(),
  EP_COSTS: { like: 2, comment: 4, share: 1, save: 1 },
  getDistributionBreakdown: () => ({ lines: [] }),
}));

jest.mock("../Modals/CommentModal", () => () => null);
jest.mock("../Modals/ShareModal", () => () => null);
jest.mock("../Modals/SaveFolderModal", () => () => null);
jest.mock("./LikeBurst", () => () => null);

function deferred() {
  let resolve;
  const promise = new Promise((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

describe("ReactionPanel optimistic likes", () => {
  beforeEach(() => {
    LikeModel.checkIfLiked.mockResolvedValue(false);
    LikeModel.toggleLike.mockResolvedValue({ liked: true, newCount: 1 });
    canAffordEngagement.mockResolvedValue(true);
    processEngagement.mockResolvedValue({ success: true });
  });

  it("updates the heart and count while the EP check is still pending", async () => {
    const affordability = deferred();
    canAffordEngagement.mockReturnValue(affordability.promise);

    render(
      <ReactionPanel
        content={{ id: "post-1", type: "post", user_id: "author-1", likes: 0 }}
        currentUser={{ id: "viewer-1" }}
      />,
    );

    const likeButton = await screen.findByRole("button", { name: "Like · costs 2 EP" });
    fireEvent.click(likeButton);

    expect(screen.getByRole("button", { name: "Unlike" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Unlike" })).toHaveTextContent("1");
    expect(LikeModel.toggleLike).not.toHaveBeenCalled();

    affordability.resolve(true);
    await waitFor(() => expect(processEngagement).toHaveBeenCalled());
  });

  it("reverts the optimistic like when the user cannot afford it", async () => {
    const affordability = deferred();
    canAffordEngagement.mockReturnValue(affordability.promise);

    render(
      <ReactionPanel
        content={{ id: "post-1", type: "post", user_id: "author-1", likes: 0 }}
        currentUser={{ id: "viewer-1" }}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Like · costs 2 EP" }));

    expect(screen.getByRole("button", { name: "Unlike" })).toHaveTextContent("1");
    affordability.resolve(false);

    expect(await screen.findByRole("button", { name: "Like · costs 2 EP" })).toHaveTextContent("0");
    expect(await screen.findByRole("alert")).toHaveTextContent("Need 2 EP to like.");
    expect(LikeModel.toggleLike).not.toHaveBeenCalled();
  });
});
