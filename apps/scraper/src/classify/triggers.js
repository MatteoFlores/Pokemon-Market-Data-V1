// Decide whether a listing warrants a detail-page visit. Thresholds come
// from shared/config/detail-fetch.json (loaded by the caller).
export function makeDetailTrigger(cfg) {
  const flagSet = new Set(cfg.triggers.qualityFlags);
  const priceThresholdCents = cfg.triggers.priceThresholdCents;
  const minWords = cfg.triggers.minTitleWords;

  return function needsDetailFetch(listing) {
    if (listing.priceCents > priceThresholdCents && listing.grader) return true;
    const words = String(listing.title || '').trim().split(/\s+/).length;
    if (words < minWords) return true;
    if (Array.isArray(listing.mismatchFlags)) {
      for (const flag of listing.mismatchFlags) {
        if (flagSet.has(String(flag).split(':')[0])) return true;
      }
    }
    return false;
  };
}
