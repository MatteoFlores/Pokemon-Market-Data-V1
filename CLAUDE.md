# CLAUDE.md

Guidance for Claude Code sessions in this repo. Load-bearing — read this before changing scraper internals, schema, or coordinator protocol.

## Project shape

Monorepo with three runtime apps + shared data:

- **`apps/scraper`** — JS, Playwright, **fully implemented**. Scrapes eBay sold listings + active PSA listings, downloads images, writes to SQLite.
- **`apps/coordinator`** — JS, Fastify + better-sqlite3, **fully implemented**. Optional HTTP service for multi-machine claim coordination.
- **`apps/ml-pipeline`** — Python, uv-managed, **stubs only**. YOLO label detector + YOLO grader classifier + TrOCR for PSA. All inference paths raise `NotImplementedError` with a `TODO:` describing the contract.
- **`shared/data`** — `cards.json` (~7800 cards), `sets.json` (172 sets), copied verbatim from the old repo. Don't regenerate without reason.
- **`shared/config`** — `default.json` (rate limits, paths, browser settings), `detail-fetch.json` (trigger thresholds). Tunable without redeploying the scraper.

For diagrams see [diagrams.md](diagrams.md). For user-facing docs see [README.md](README.md).

## Reference: the old repo

`F:\Programs\Pokemon Market Data` is the **previous version** of this project. V1 deliberately rebuilds the framework while keeping the proven domain logic. When working on classifiers (grading, edition, condition, mismatch), eBay selectors, or the detail-page `page.evaluate` block — **check the old repo first**. The logic in V1's [apps/scraper/src/classify/](apps/scraper/src/classify/) and [apps/scraper/src/ebay/](apps/scraper/src/ebay/) is ported from there.

Key old-repo files worth knowing about:
- `scrape_sold_with_images.js` — primary source for query builder, parsers, classifiers, rate limits, recovery
- `scrape_psa_active.js` — PSA active-listing flow
- `coordinator.js` — old Google Sheets coordinator (not the implementation we use)
- `detailFetchConfig.js` — thresholds (now in `shared/config/detail-fetch.json`)
- `compute_outliers.js` — MAD outlier formula

## Stack quirks (fresh-session traps)

- **pnpm with `node-linker=hoisted`** (see `.npmrc`). All deps live in the **repo-root** `node_modules/`, not in `apps/*/node_modules/`. If something fails with "Cannot find module 'better-sqlite3'", it almost always means a script tried to require from the wrong working directory — not a missing install.
- **ESM throughout** (`"type": "module"` in both JS package.jsons). Use `import` / `export`, not `require()`. The few exceptions are quick one-liner `node -e` debug scripts.
- **Node ≥ 20.6 required** — both `npm start` scripts use `node --env-file=../../.env`, which needs 20.6+.
- **uv for Python** (`uv sync` in `apps/ml-pipeline/`). Don't suggest pip/poetry/conda — `uv sync` is the canonical setup command. The user explicitly chose uv over pip.
- **Python venv lives at `apps/ml-pipeline/.venv`** (gitignored). Always invoke ML code via `uv run python -m pokemon_ml.cli ...` so the right interpreter is picked.

## Don't-undo-these decisions

These are deliberate V1 choices the user signed off on. Don't reverse them without asking:

| Decision | Why |
|---|---|
| Playwright (not Puppeteer) | User pref + per-context isolation + declarative request blocking |
| `playwright-extra` + stealth plugin | eBay's "Pardon the interruption" detection is real and load-bearing |
| `better-sqlite3` (not per-card JSON.zst) | Old repo's per-card files hit ~18GB of small files; SQLite scales better |
| Fastify HTTP coordinator (not Google Sheets) | User explicitly dropped Sheets — self-hosted only |
| Two YOLO models (not one multi-class) | User wants label-region detection + grader classification trained independently |
| YOLO + TrOCR only (no pyzbar/EasyOCR/Paddle ensemble) | Deliberate simplification — V1 starts simple, can add fallbacks later |
| Prices stored as integer cents (not floats) | Old repo's float prices caused constant downstream coercion |
| Image dir sharded by first 2 chars of itemId | Windows is slow with 100k+ subfolders; old repo didn't shard and it hurt |
| `_sop=10` (Sold: Most Recent) in eBay query params | Enables `cutoffDate` short-circuit during incremental runs |
| `card_progress` semantics: cache in coordinator mode, authoritative in standalone | Logged at startup; do not let coordinator-mode code write as if it owns this table |
| Detail-fetch thresholds in `shared/config/detail-fetch.json` (not in JS) | Tunable without redeploying |
| Schema-version PRAGMA + numbered `.sql` migrations | Bump `user_version` PRAGMA when adding migration files |

## Mode rule (important)

The scraper has two modes selected at startup from `COORDINATOR_URL`:

- **Coordinator mode** (env set): the coordinator service owns work assignment. `card_progress` table is a *cache* — don't trust it for "what to scrape next" decisions, hit the coordinator.
- **Standalone mode** (env unset): no coordinator. `card_progress` is authoritative.

[apps/scraper/src/coordinator-client/mode.js](apps/scraper/src/coordinator-client/mode.js) logs the mode prominently at startup. If you're adding code that consults `card_progress` for work-claim decisions, gate it on the mode.

## What's NOT in V1 (don't try to add without asking)

- Reference price computation (was `compute_reference_prices.js` in old repo) — out of scope
- Distributed merge utility (`merge_data.py`) — coordinator obsoletes this
- eBay Browse API HTTP path — V1 is Playwright-only per spec
- OCR ensemble — V1 is YOLO + TrOCR only
- Description full-text fetch — columns reserved (`description`, `description_fetched_at`), but `FETCH_DESCRIPTION=false` for now

## Running and verifying

Smoke test: `pnpm --filter scraper scrape -- --card base1-4 --max-pages 1`. This hits **live eBay** and takes ~3 minutes for one popular card (~1000 listings + ~900 images). Don't run it as a verification step on every change — it's a real network call and can trip eBay's bot detection if abused.

To inspect the DB without `sqlite3` CLI:
```powershell
node -e "console.table(require('better-sqlite3')('data/scraper.db', {readonly:true}).prepare('SELECT * FROM listings_sold LIMIT 5').all())"
```

Coordinator test (no network needed):
```powershell
pnpm --filter coordinator start                       # terminal A
curl http://localhost:8787/status                     # terminal B
curl -X POST http://localhost:8787/claim -H "content-type: application/json" -d '{"worker_id":"test","work_type":"set","preferred_key":"base1"}'
```

## House style

- **No emojis** in code or docs unless the user explicitly asks.
- **No file-level doc comments**. Module-level `//` notes are OK for non-obvious whys (e.g. the `_sop=10` rationale in [queries.js](apps/scraper/src/ebay/queries.js)).
- **Comments explain WHY, not WHAT**. Named identifiers cover the WHAT.
- When porting from the old repo, leave a one-line breadcrumb (`// Ported from scrape_sold_with_images.js:XYZ`) so future-you can find the source.
- For new SQL columns, update both [the migration](apps/scraper/src/storage/migrations/001_initial.sql) (or add a new numbered one) and the corresponding repo module in [apps/scraper/src/storage/](apps/scraper/src/storage/).
- For new shared config knobs, add to [shared/config/default.json](shared/config/default.json) with an `_comment` field next to non-obvious ones.

## Coordinator protocol stability

The coordinator's HTTP shape (`/claim`, `/heartbeat`, `/done`, `/release`, `/extend-lease`, `/worker-status`, `/status`, `/health`) is a contract between the worker scrapers and the coordinator service. If you change request/response shapes, update both sides — [apps/coordinator/src/routes/](apps/coordinator/src/routes/) and [apps/scraper/src/coordinator-client/remote.js](apps/scraper/src/coordinator-client/remote.js) — in the same commit.

## Where the plan lives

The implementation plan that produced this codebase is at
`C:\Users\matta\.claude\plans\i-m-building-a-pokemon-polymorphic-balloon.md`. It's the original design doc — useful context if a "why is it like this?" question can't be answered from the code.
