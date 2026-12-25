import {
  createAppRouteState,
  ensureHistoryIndex,
  getHistoryIndex,
  normalizeRoute,
  pushHistoryState,
  replaceHistoryState,
  resolveRouteFromHistoryState,
  shouldSkipRoutePush,
} from './navigationHistory';

describe('navigationHistory', () => {
  it('normalizes a route payload and preserves the previous route context', () => {
    const current = normalizeRoute({ tab: 'home', homeSection: 'reels', accountSection: 'profile' });
    const previous = normalizeRoute({ tab: 'account', homeSection: 'newsfeed', accountSection: 'settings' });
    const entry = createAppRouteState(current, '/#home/reels', previous);

    expect(entry.type).toBe('app-route');
    expect(entry.route).toEqual(current);
    expect(entry.previousRoute).toEqual(previous);
    expect(entry.path).toBe('/#home/reels');
  });

  it('resolves the active route from the history payload before falling back to the hash-derived route', () => {
    const fallback = normalizeRoute({ tab: 'home', homeSection: 'newsfeed', accountSection: 'profile' });
    const previous = normalizeRoute({ tab: 'account', homeSection: 'newsfeed', accountSection: 'settings' });
    const entry = createAppRouteState(fallback, '/#home/newsfeed', previous);

    const resolved = resolveRouteFromHistoryState(entry, fallback);

    expect(resolved.route).toEqual(fallback);
    expect(resolved.previousRoute).toEqual(previous);
    expect(resolved.path).toBe('/#home/newsfeed');
  });

  it('skips pushing a new history entry when the route has not changed', () => {
    const current = normalizeRoute({ tab: 'home', homeSection: 'newsfeed', accountSection: 'profile' });
    const next = normalizeRoute({ tab: 'home', homeSection: 'newsfeed', accountSection: 'profile' });

    expect(shouldSkipRoutePush(current, next)).toBe(true);
  });

  it('treats Home subsections as distinct history routes', () => {
    const feed = normalizeRoute({ tab: 'home', homeTab: 'feed' });
    const stories = normalizeRoute({ tab: 'home', homeTab: 'stories' });

    expect(shouldSkipRoutePush(feed, stories)).toBe(false);
    expect(normalizeRoute({ tab: 'home', homeSection: 'reels' }).homeTab).toBe('reels');
  });

  it('keeps history indexes sequential when pushing and replacing navigation state', () => {
    window.history.replaceState({}, '', window.location.href);
    ensureHistoryIndex();

    pushHistoryState({ type: 'nested-route' });
    expect(getHistoryIndex(window.history.state)).toBe(1);

    replaceHistoryState({ type: 'updated-route' });
    expect(getHistoryIndex(window.history.state)).toBe(1);
  });
});
