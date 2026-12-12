export const TABLET_LAYOUT_MAX_WIDTH = 900;

export function shouldShowTrendingSidebar({
  layoutWidth,
  sidebarWidth,
  trendingWidth,
  layoutGutter,
  minContentWidth,
}) {
  if (layoutWidth <= TABLET_LAYOUT_MAX_WIDTH || trendingWidth <= 0) return false;

  const availableContentWidth =
    layoutWidth - sidebarWidth - trendingWidth - layoutGutter * 2;
  return availableContentWidth >= minContentWidth;
}
