import { renderHook } from "@testing-library/react";
import { PIPELINE, useFeedInjections } from "./FeedPipelines";

jest.mock("../../services/config/supabase", () => ({ supabase: { from: jest.fn() } }));
jest.mock("../../services/shared/mediaUrlService", () => ({ __esModule: true, default: {} }));
jest.mock("../../services/home/reelService", () => ({ __esModule: true, default: {} }));
jest.mock("../../services/social/followService", () => ({ __esModule: true, default: {} }));
jest.mock("../../services/community/communityService", () => ({ __esModule: true, default: {} }));
jest.mock("../../services/marketplace/marketplaceService", () => ({ __esModule: true, default: {} }));
jest.mock("../Modals/UserProfileModal", () => () => null);

describe("feed suggestion placement", () => {
  it("uses early marketplace cards and keeps community suggestions about half as frequent as follow rows", () => {
    const { result } = renderHook(() => useFeedInjections(420));
    const entries = [...result.current.entries()].sort(([a], [b]) => a - b);
    const marketplacePosition = entries.find(([position, type]) =>
      type === PIPELINE.MARKETPLACE && position < 10,
    )?.[0];
    const followPositions = entries.filter(([, type]) => type === PIPELINE.FOLLOWS).map(([position]) => position);
    const communityPositions = entries.filter(([, type]) => type === PIPELINE.COMMUNITIES).map(([position]) => position);

    expect(marketplacePosition).toBeGreaterThanOrEqual(2);
    expect(marketplacePosition).toBeLessThanOrEqual(5);
    expect(communityPositions.length).toBeGreaterThan(0);
    expect(communityPositions[0]).toBeGreaterThanOrEqual(140);
    expect(communityPositions[0]).toBeLessThanOrEqual(190);
    expect(communityPositions.length * 2).toBeLessThanOrEqual(followPositions.length + 1);
    for (let index = 1; index < communityPositions.length; index += 1) {
      expect(communityPositions[index] - communityPositions[index - 1]).toBeGreaterThanOrEqual(130);
    }
  });
});
