import { shouldShowTrendingSidebar } from "./responsiveLayout";

describe("shouldShowTrendingSidebar", () => {
  const layout = {
    sidebarWidth: 88,
    trendingWidth: 286,
    layoutGutter: 16,
    minContentWidth: 420,
  };

  it("keeps Trending visible at 1024px with compact navigation", () => {
    expect(shouldShowTrendingSidebar({ ...layout, layoutWidth: 1024 })).toBe(true);
  });

  it("hides Trending at the tablet breakpoint", () => {
    expect(shouldShowTrendingSidebar({ ...layout, layoutWidth: 900 })).toBe(false);
  });

  it("hides Trending when the remaining content area is too narrow", () => {
    expect(shouldShowTrendingSidebar({
      ...layout,
      sidebarWidth: 260,
      trendingWidth: 286,
      layoutGutter: 0,
      layoutWidth: 950,
    })).toBe(false);
  });
});
