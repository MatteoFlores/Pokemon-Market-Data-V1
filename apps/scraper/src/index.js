import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openDb, repoRoot } from './storage/db.js';
import { makeListingsRepo } from './storage/listings.js';
import { makePsaActiveRepo } from './storage/psaActive.js';
import { makeImagesRepo } from './storage/images.js';
import { makeProgressRepo } from './storage/progress.js';
import { makeDetailLog } from './storage/detailLog.js';
import { makeRunsRepo } from './storage/runs.js';
import { makeCoordinatorClient } from './coordinator-client/mode.js';
import { initPokemonPattern } from './classify/pokemonFilter.js';
import { runSoldScrape } from './runner/orchestrate.js';
import { runPsaActiveScrape } from './runner/orchestratePsaActive.js';
import { parseArgs, HELP } from './runner/cli.js';
import { makeLogger } from './util/logger.js';

const logger = makeLogger();

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(HELP);
    return;
  }

  const root = process.env.DATA_DIR ? null : repoRoot();
  const cfg = JSON.parse(readFileSync(join(root ?? repoRoot(), 'shared/config/default.json'), 'utf8'));
  const detailFetchCfg = JSON.parse(
    readFileSync(join(root ?? repoRoot(), 'shared/config/detail-fetch.json'), 'utf8'),
  );

  const dataDir = process.env.DATA_DIR ?? join(repoRoot(), cfg.paths.dataDir);
  const dbPath = process.env.DATA_DIR
    ? join(dataDir, 'scraper.db')
    : join(repoRoot(), cfg.paths.scraperDb);
  const imagesRoot = process.env.DATA_DIR
    ? join(dataDir, 'images')
    : join(repoRoot(), cfg.paths.imagesDir);

  const cards = JSON.parse(readFileSync(join(repoRoot(), cfg.paths.cardsJson), 'utf8'));
  const sets = JSON.parse(readFileSync(join(repoRoot(), cfg.paths.setsJson), 'utf8'));
  initPokemonPattern(cards, sets);

  // Decorate cards with setTotal from sets.json (old repo's classifiers expect it)
  const setTotals = new Map(sets.map((s) => [s.id, s.total ?? s.printedTotal ?? null]));
  for (const c of cards) {
    if (c.setTotal == null) c.setTotal = setTotals.get(c.setId);
  }

  const db = openDb(dbPath);
  logger.info({ dbPath, imagesRoot, cards: cards.length, sets: sets.length }, 'scraper ready');

  const coordinator = makeCoordinatorClient({ db, sets, logger });
  const runs = makeRunsRepo(db);
  const runId = runs.start({ mode: coordinator.mode, workerId: coordinator.workerId });

  const filters = {
    card: args.card,
    set: args.set,
    stopAfterSeries: args.stopAfterSeries,
    maxPages: args.maxPages,
  };

  try {
    if (args.psaActive) {
      await runPsaActiveScrape({
        db,
        sets,
        cfg,
        logger,
        coordinator,
        runId,
        psaActiveRepo: makePsaActiveRepo(db),
        filters,
      });
    } else {
      await runSoldScrape({
        db,
        sets,
        cards,
        cfg,
        detailFetchCfg,
        imagesRoot,
        logger,
        coordinator,
        runId,
        listingsRepo: makeListingsRepo(db),
        imagesRepo: makeImagesRepo(db),
        progressRepo: makeProgressRepo(db),
        detailLog: makeDetailLog(db),
        filters,
      });
    }
  } finally {
    runs.finish(runId);
    db.close();
  }
}

main().catch((err) => {
  logger.error({ err: err.message, stack: err.stack }, 'scraper failed');
  process.exit(1);
});
