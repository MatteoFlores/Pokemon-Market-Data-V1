# scraper

JS + Playwright. Scrapes eBay sold listings and active PSA listings, downloads
images, writes everything to `data/scraper.db`. Dedupes on eBay listing ID.
Incremental runs via `card_progress.last_sold_date_seen`.

## Run

```powershell
# From repo root
pnpm --filter scraper scrape -- --card base1-4 --max-pages 1
pnpm --filter scraper scrape -- --set base1
pnpm --filter scraper scrape                    # all cards
pnpm --filter scraper scrape -- --psa-active --set base1
```

See `--help` for all flags.

## Architecture

```
src/
  ebay/           Playwright + cheerio: queries, search parsing, detail extraction
  classify/       Pure functions: grading, edition, condition, mismatch, outliers, triggers
  images/         Raw HTTPS image download, sharded path layout
  storage/        better-sqlite3: migrations + per-table repos
  coordinator-client/   Dual-mode (remote HTTP / local SQLite progress)
  runner/         Browser launch, orchestration loop, detached-frame recovery, CLI
  util/           pino logger, retry
  index.js        Entry — wires CLI → orchestration
```

## Modes

- **Standalone**: `COORDINATOR_URL` unset. `card_progress` table is authoritative.
- **Coordinator**: `COORDINATOR_URL` + `WORKER_ID` set in `.env`. Set-grained claims via the coordinator service. `card_progress` becomes a cache.

Mode is logged at startup.

## Key idioms

- One Playwright `BrowserContext` per worker (cookie isolation).
- `context.route()` blocks trackers/fonts on browsing pages (image downloads still go via raw HTTPS).
- `playwright-extra` + the same `puppeteer-extra-plugin-stealth` the old repo used.
- Hard kill-fallback on browser close (Chromium hangs more often than it should).
- Detached-frame recovery: close + recreate the page in the same context, track consecutive failures.
- Incremental: eBay returns sold listings newest-first (`_sop=10`), so once a whole page predates the cutoff we stop paginating.
