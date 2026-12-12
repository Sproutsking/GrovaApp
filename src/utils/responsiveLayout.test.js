import { shouldShowTrendingSidebar } from "./responsiveLayout";

describe("shouldShowTrendingSidebar", () => {
  it("keeps Trending visible at and above 800px", () => {
    expect(shouldShowTrendingSidebar(800)).toBe(true);
    expect(shouldShowTrendingSidebar(1024)).toBe(true);
  });

  it("hides Trending only below 800px", () => {
    expect(shouldShowTrendingSidebar(799)).toBe(false);
  });
});
