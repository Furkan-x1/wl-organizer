// Background image preloader for instant 0ms card transitions

const preloadedUrls = new Set();
const MAX_CACHE = 400;

export function preloadImage(url) {
  if (!url || preloadedUrls.has(url)) return;
  if (preloadedUrls.size > MAX_CACHE) {
    const first = preloadedUrls.values().next().value;
    preloadedUrls.delete(first);
  }
  preloadedUrls.add(url);
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
}

/**
 * Preload header and first screenshots of the current and upcoming games
 */
export function preloadUpcomingGames(items, currentIndex, lookahead = 6) {
  if (!items || items.length === 0) return;

  for (let offset = 0; offset <= lookahead; offset++) {
    const idx = currentIndex + offset;
    if (idx < 0 || idx >= items.length) continue;
    const details = items[idx]?.details;
    if (!details) continue;

    preloadImage(details.headerImage);
    const screens = details.screenshots || [];
    // Preload more screenshots for current & next game, fewer for further games
    const count = offset <= 1 ? 5 : 2;
    for (let s = 0; s < Math.min(count, screens.length); s++) {
      preloadImage(screens[s]);
    }
  }
}
