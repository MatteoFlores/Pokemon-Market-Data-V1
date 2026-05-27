import { launchBrowser, newWorkerContext, closeBrowser } from './browser.js';
import { makeRecovery } from './recovery.js';
import { buildActivePsaSearchUrl } from '../ebay/queries.js';
import { parseActiveSearchResults } from '../ebay/parsers.js';
import { detectGrading } from '../classify/grading.js';
import { detectEdition } from '../classify/edition.js';
import { sleep, makeRateLimits } from '../ebay/rateLimits.js';

export async function runPsaActiveScrape({
  db,
  sets,
  cfg,
  logger,
  coordinator,
  runId,
  psaActiveRepo,
  filters,
}) {
  const browser = await launchBrowser({ headless: cfg.browser.headless, logger });
  const context = await newWorkerContext(browser, {
    blockResourcePatterns: cfg.browser.blockResourcePatterns,
    logger,
  });
  let page = await context.newPage();
  const rateLimits = makeRateLimits(cfg.rateLimits);
  const recovery = makeRecovery({ maxConsecutiveFailures: cfg.recovery.maxConsecutiveFailures, logger });

  try {
    while (true) {
      const claim = await coordinator.client.claim({
        workType: 'set_psa_active',
        preferredKey: filters.set ?? null,
      });
      if (!claim) {
        logger.info('no more PSA-active work — exiting');
        break;
      }
      const setId = claim.work_key;
      const set = sets.find((s) => s.id === setId);
      if (!set) {
        await coordinator.client.release(claim.claim_id, 'set not in catalog');
        continue;
      }
      logger.info({ setId }, 'scraping PSA-active');

      const seen = new Set();
      let total = 0;
      try {
        for (let pn = 1; pn <= cfg.ebay.maxPagesPerSetPsaActive; pn++) {
          await rateLimits.searchPage();
          const url = buildActivePsaSearchUrl({ setName: set.name, page: pn });
          try {
            await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
            await sleep(1500);
            const title = await page.title();
            if (title.includes('Pardon') || title.includes('Checking')) {
              await rateLimits.pardonBackoff();
            }
            const html = await page.content();
            const { listings, hasNext } = parseActiveSearchResults(html);
            recovery.recordSuccess();

            const now = new Date().toISOString();
            const rows = [];
            for (const item of listings) {
              if (seen.has(item.itemId)) continue;
              seen.add(item.itemId);
              const grading = detectGrading(item.title);
              if (grading.grader !== 'PSA') continue;
              const edition = detectEdition(item.title);
              rows.push({
                item_id: item.itemId,
                set_id: set.id,
                card_id: null,
                title: item.title,
                raw_price_text: item.rawPriceText,
                price_cents: item.priceCents,
                currency: item.currency,
                ebay_cond_label_raw: item.condLabel,
                psa_grade: grading.grade,
                edition,
                url: item.url,
                scraped_at: now,
                last_seen_at: now,
                run_id: runId,
              });
            }
            if (rows.length > 0) {
              psaActiveRepo.upsertMany(rows);
              total += rows.length;
            }
            if (!hasNext) break;
          } catch (err) {
            logger.warn({ setId, pn, err: err.message }, 'psa-active page error');
            if (recovery.isDetachedError(err)) {
              page = await recovery.recover(context, page);
              if (recovery.shouldGiveUp()) throw new Error('too many consecutive failures');
            }
            break;
          }
        }
        await coordinator.client.done(claim.claim_id, { listings: total });
        logger.info({ setId, total }, 'psa-active set complete');
      } catch (err) {
        await coordinator.client.release(claim.claim_id, err.message);
        throw err;
      }
      if (filters.set) break;
    }
  } finally {
    try {
      await context.close();
    } catch {}
    await closeBrowser(browser, { timeoutMs: cfg.browser.closeTimeoutMs, logger });
  }
}
