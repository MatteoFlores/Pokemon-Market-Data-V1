// MAD-based outlier post-pass. Run after a card's listings are written to
// flag suspiciously high/low prices within an edition×condition×grader bucket.
// Mirrors old repo compute_outliers.js (MAD * 3.5 threshold).
const MAD_THRESHOLD = 3.5;
const MIN_SAMPLE = 5;

function median(sorted) {
  const n = sorted.length;
  if (n === 0) return null;
  const mid = Math.floor(n / 2);
  return n % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function bucketKey(l) {
  return `${l.edition || 'NA'}|${l.cond_label || 'NA'}|${l.grader || 'NA'}`;
}

export function flagOutliers(listings) {
  const buckets = new Map();
  for (const l of listings) {
    const k = bucketKey(l);
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(l);
  }

  const flagged = [];
  for (const [, rows] of buckets) {
    if (rows.length < MIN_SAMPLE) continue;
    const prices = rows.map((r) => r.price_cents).sort((a, b) => a - b);
    const med = median(prices);
    if (med == null) continue;
    const deviations = prices.map((p) => Math.abs(p - med)).sort((a, b) => a - b);
    const mad = median(deviations) || 1;
    for (const r of rows) {
      const score = Math.abs(r.price_cents - med) / mad;
      if (score >= MAD_THRESHOLD) {
        flagged.push({
          itemId: r.item_id,
          isOutlier: true,
          direction: r.price_cents > med ? 'high' : 'low',
        });
      }
    }
  }
  return flagged;
}
