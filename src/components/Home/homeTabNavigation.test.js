import {
  getHomeTabOrder,
  getHomeTabSwipeTarget,
  isHomeTabSwipeAtBoundary,
} from "./homeTabNavigation";

describe("home tab swipe navigation", () => {
  it("uses the ordered tabs for each Home mode", () => {
    expect(getHomeTabOrder("everyday")).toEqual(["feed", "stories", "news", "culture"]);
    expect(getHomeTabOrder("gaming")).toEqual(["feed", "clips", "news", "live"]);
  });

  it("moves one tab in the swipe direction after the threshold", () => {
    const tabs = getHomeTabOrder("everyday");

    expect(getHomeTabSwipeTarget(tabs, "stories", -60)).toEqual({
      tab: "news",
      direction: 1,
      atBoundary: false,
    });
    expect(getHomeTabSwipeTarget(tabs, "news", 60)).toEqual({
      tab: "stories",
      direction: -1,
      atBoundary: false,
    });
    expect(getHomeTabSwipeTarget(tabs, "stories", -55)).toBeNull();
  });

  it("keeps the first and last tabs bounded and reports their resisted edges", () => {
    const tabs = getHomeTabOrder("everyday");

    expect(getHomeTabSwipeTarget(tabs, "feed", 60)).toEqual({
      tab: "feed",
      direction: -1,
      atBoundary: true,
    });
    expect(getHomeTabSwipeTarget(tabs, "culture", -60)).toEqual({
      tab: "culture",
      direction: 1,
      atBoundary: true,
    });
    expect(isHomeTabSwipeAtBoundary(tabs, "feed", 20)).toBe(true);
    expect(isHomeTabSwipeAtBoundary(tabs, "culture", -20)).toBe(true);
    expect(isHomeTabSwipeAtBoundary(tabs, "stories", -20)).toBe(false);
  });
});
