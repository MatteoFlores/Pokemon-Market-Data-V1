import { buildQueries, buildSoldSearchUrl } from '../ebay/queries.js';
import { parseSearchResults } from '../ebay/parsers.js';
import { sleep } from '../ebay/rateLimits.js';
import { detectGrading } from '../classify/grading.js';
import { detectEdition } from '../classify/edition.js';
import { detectCondition } from '../classify/condition.js';
import { detectMismatchFlags } from '../classify/mismatch.js';

// Scrape one card across all 9 query variants. Honors cutoffDate (eBay sorts
// newest-first via _sop=10, so we can short-circuit pagination once a whole
// page predates the cutoff).
export async function scrapeCard({
  page,
  card,
  set,
  cutoffDate,
  cfg,
  rateLimits,
  recovery,
  logger,
  maxPagesOverride = null,
}) {
  const queries = buildQueries(card, set.name);
  const seen = new Set();
  const raw = [];
  const maxPages = maxPagesOverride ?? cfg.ebay.maxPagesPerQuery;

  for (let qi = 0; qi < queries.length; qi++) {
    const query = queries[qi];
    for (let pn = 1; pn <= maxPages; pn++) {
      await rateLimits.searchPage();
      const url = buildSoldSearchUrl({
        query,
        page: pn,
        params: cfg.ebay.soldSearchParams,
      });
      let html;
      try {
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await sleep(1500);
        const title = await page.title();
        if (title.includes('Pardon') || title.includes('Checking')) {
          await rateLimits.pardonBackoff();
        }
        html = await page.content();
        recovery.recordSuccess();
      } catch (err) {
        logger.warn({ card: card.id, query, page: pn, err: err.message }, 'search page error');
        break;
      }

      const { listings, hasNext } = parseSearchResults(html);
      let hitCutoff = false;
      for (const item of listings) {
        if (seen.has(item.itemId)) continue;
        seen.add(item.itemId);
        raw.push(item);
      }
      if (cutoffDate && listings.length > 0 && listings.every((l) => l.soldDate && l.soldDate <= cutoffDate)) {
        hitCutoff = true;
      }
      if (!hasNext || hitCutoff) break;
    }
  }

  // Classify each listing
  return raw.map((item) => {
    const grading = detectGrading(item.title);
    const edition = detectEdition(item.title);
    const cond_label = grading.graded ? 'Graded' : detectCondition(item.title, item.condLabel);
    const partial = {
      item_id: item.itemId,
      set_id: set.id,
      card_id: card.id,
      set_total: Number(card.setTotal) || null,
      title: item.title,
      raw_price_text: item.rawPriceText,
      price_cents: item.priceCents,
      currency: item.currency,
      ebay_cond_label_raw: item.condLabel,
      cond_label,
      edition,
      grader: grading.grader,
      grade: grading.grade,
      sold_date: item.soldDate,
      url: item.url,
    };
    const mismatchFlags = detectMismatchFlags(
      { ...partial, graded: grading.graded, priceCents: item.priceCents },
      card,
      set,
    );
    return {
      ...partial,
      potential_outlier: 0,
      outlier_direction: null,
      potential_mismatch: mismatchFlags.length > 0 ? 1 : 0,
      mismatch_flags_json: mismatchFlags.length > 0 ? JSON.stringify(mismatchFlags) : null,
      // for trigger evaluation later (not persisted as-is):
      _mismatchFlags: mismatchFlags,
      _graded: grading.graded,
    };
  });
}

export function newestSoldDate(listings) {
  let best = null;
  for (const l of listings) {
    if (l.sold_date && (!best || l.sold_date > best)) best = l.sold_date;
  }
  return best;
}
