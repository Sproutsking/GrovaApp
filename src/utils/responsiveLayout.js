export const TRENDING_MIN_LAYOUT_WIDTH = 800;

export function shouldShowTrendingSidebar(layoutWidth) {
  return layoutWidth >= TRENDING_MIN_LAYOUT_WIDTH;
}
