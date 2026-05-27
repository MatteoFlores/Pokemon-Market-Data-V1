import { launchBrowser, newWorkerContext, closeBrowser } from './browser.js';
import { makeRecovery } from './recovery.js';
import { scrapeCard, newestSoldDate } from './scrapeCard.js';
import { enrichListing } from './enrich.js';
import { makeRateLimits } from '../ebay/rateLimits.js';
import { makeDetailTrigger } from '../classify/triggers.js';

// Order cards within a set so smaller indexes scrape first (consistent
// resumption order across runs).
function cardSortKey(a, b) {
  const na = Number(a.number);
  const nb = Number(b.number);
  if (!isNaN(na) && !isNaN(nb)) return na - nb;
  return String(a.number).localeCompare(String(b.number));
}

export async function runSoldScrape({
  db,
  sets,
  cards,
  cfg,
  detailFetchCfg,
  imagesRoot,
  logger,
  coordinator,
  runId,
  listingsRepo,
  imagesRepo,
  progressRepo,
  detailLog,
  filters,
}) {
  const browser = await launchBrowser({ headless: cfg.browser.headless, logger });
  const context = await newWorkerContext(browser, {
    blockResourcePatterns: cfg.browser.blockResourcePatterns,
    logger,
  });
  let page = await context.newPage();

  const rateLimits = makeRateLimits(cfg.rateLimits);
  const recovery = makeRecovery({
    maxConsecutiveFailures: cfg.recovery.maxConsecutiveFailures,
    logger,
  });
  const needsDetailFetch = makeDetailTrigger(detailFetchCfg);

  let lastHeartbeat = 0;
  const heartbeat = async (claimId) => {
    const now = Date.now();
    if (now - lastHeartbeat > 60_000 && claimId != null) {
      lastHeartbeat = now;
      await coordinator.client.heartbeat(claimId);
    }
  };

  try {
    while (true) {
      const claim = await coordinator.client.claim({
        workType: 'set',
        preferredKey: filters.set ?? null,
      });
      if (!claim) {
        logger.info('no more work — exiting');
        break;
      }

      const setId = claim.work_key;
      const set = sets.find((s) => s.id === setId);
      if (!set) {
        logger.warn({ setId }, 'claimed set not in catalog — releasing');
        await coordinator.client.release(claim.claim_id, 'set not in cards.json');
        continue;
      }

      const setCards = cards.filter((c) => c.setId === setId).sort(cardSortKey);
      const cardsToProcess = filters.card
        ? setCards.filter((c) => c.id === filters.card)
        : setCards;

      logger.info({ setId, n: cardsToProcess.length }, 'claim accepted, scraping set');

      let stats = { cards: 0, listings: 0, enriched: 0 };
      try {
        for (const card of cardsToProcess) {
          progressRepo.startAttempt(card.id, setId);
          await heartbeat(claim.claim_id);

          const existing = progressRepo.get(card.id);
          const cutoffDate = existing?.last_sold_date_seen ?? null;

          let listings;
          try {
            listings = await scrapeCard({
              page,
              card,
              set,
              cutoffDate,
              cfg,
              rateLimits,
              recovery,
              logger,
              maxPagesOverride: filters.maxPages,
            });
          } catch (err) {
            logger.error({ card: card.id, err: err.message }, 'scrapeCard error');
            if (recovery.isDetachedError(err)) {
              page = await recovery.recover(context, page);
              if (recovery.shouldGiveUp()) throw new Error('too many consecutive failures');
            }
            progressRepo.markFailed(card.id, err.message);
            continue;
          }

          // Persist raw listings
          if (listings.length > 0) {
            const rows = listings.map((l) => {
              const { _mismatchFlags, _graded, ...persist } = l;
              return { ...persist, scraped_at: new Date().toISOString(), run_id: runId };
            });
            listingsRepo.upsertSoldMany(rows);
            detailLog.bumpScraped(rows.length);
            stats.listings += rows.length;
          }

          // Enrich: graded listings → image download; trigger matches → detail fetch.
          for (const l of listings) {
            const needImages = !!l._graded;
            const trigger = needsDetailFetch({
              priceCents: l.price_cents,
              title: l.title,
              grader: l.grader,
              mismatchFlags: l._mismatchFlags,
            });
            const needDetail = trigger;
            if (!needImages && !needDetail) {
              if (trigger === false) detailLog.bumpDetailSkipped(1);
              continue;
            }
            try {
              await enrichListing({
                page,
                listing: l,
                imagesRoot,
                cfg,
                detailFetchCfg,
                needDetail,
                needImages,
                rateLimits,
                detailLog,
                listingsRepo,
                imagesRepo,
                logger,
              });
              stats.enriched++;
              recovery.recordSuccess();
            } catch (err) {
              logger.warn({ itemId: l.item_id, err: err.message }, 'enrich error');
              if (recovery.isDetachedError(err)) {
                page = await recovery.recover(context, page);
                if (recovery.shouldGiveUp()) throw new Error('too many consecutive failures');
              }
            }
            await heartbeat(claim.claim_id);
          }

          progressRepo.markDone(card.id, listings.length, newestSoldDate(listings));
          stats.cards++;
          detailLog.flush();
        }

        await coordinator.client.done(claim.claim_id, stats);
        logger.info({ setId, stats }, 'set complete');
      } catch (err) {
        logger.error({ setId, err: err.message }, 'set failed, releasing claim');
        await coordinator.client.release(claim.claim_id, err.message);
        throw err;
      }

      // Single-card / single-set filters → one claim and done.
      if (filters.card || filters.set) break;
    }
  } finally {
    detailLog.flush();
    try {
      await context.close();
    } catch {}
    await closeBrowser(browser, { timeoutMs: cfg.browser.closeTimeoutMs, logger });
  }
}
