export const HOME_TAB_ORDERS = {
  everyday: ["feed", "stories", "news", "culture"],
  gaming: ["feed", "clips", "news", "live"],
  web3: ["feed", "news", "alpha", "tokens", "signals"],
  streaming: ["feed", "live", "events", "network"],
};

export const getHomeTabOrder = (lens) => HOME_TAB_ORDERS[lens] || HOME_TAB_ORDERS.everyday;

export function getHomeTabSwipeTarget(tabOrder, currentTab, deltaX, threshold = 56) {
  const currentIndex = tabOrder.indexOf(currentTab);
  if (currentIndex < 0 || Math.abs(deltaX) < threshold) return null;

  const direction = deltaX < 0 ? 1 : -1;
  const nextIndex = Math.max(0, Math.min(tabOrder.length - 1, currentIndex + direction));
  return {
    tab: tabOrder[nextIndex],
    direction,
    atBoundary: nextIndex === currentIndex,
  };
}

export function isHomeTabSwipeAtBoundary(tabOrder, currentTab, deltaX) {
  const currentIndex = tabOrder.indexOf(currentTab);
  if (currentIndex < 0 || deltaX === 0) return false;
  return deltaX > 0
    ? currentIndex === 0
    : currentIndex === tabOrder.length - 1;
}
