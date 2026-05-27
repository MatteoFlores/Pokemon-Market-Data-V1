# Pokemon Market Data V1

Pipeline for collecting and analyzing Pokemon card market data. Three apps plus a small coordinator service, organized as a pnpm monorepo with a separate Python project for ML.

## Three goals

1. **Scraper** ([apps/scraper](apps/scraper)) — JS + Playwright. Scrapes eBay sold listings and active PSA listings, downloads images, dedupes on eBay listing ID, supports incremental runs via `_sop=10` (Sold: Most Recent) cutoff-date short-circuit. Writes to SQLite.
2. **ML Pipeline** ([apps/ml-pipeline](apps/ml-pipeline)) — Python. Two custom YOLO models (label-region detector + grader classifier) followed by TrOCR for PSA cert/grade extraction. Reads from the scraper's SQLite output. **Currently scaffolded** — inference and training are stubbed with `TODO`s.
3. **Shared** ([shared](shared)) — Reference data (`cards.json`, `sets.json`, sourced from TCG Player API) and shared config used by both apps.

A fourth piece — [apps/coordinator](apps/coordinator) — is a small self-hosted HTTP service (Fastify + SQLite) that lets multiple machines split scraping work. The scraper runs fine without it; coordinator mode is opt-in via the `COORDINATOR_URL` env var.

## How the pieces connect

See [diagrams.md](diagrams.md) for full Mermaid diagrams (system architecture, per-card scraper flow, DB schema, coordinator state machine, ML pipeline, detail-fetch triggers).

Quick version: scraper reads `shared/data/cards.json`, writes listings + image paths to `data/scraper.db` and image bytes to `data/images/{shard}/{itemId}/`. ML pipeline reads from those, writes back to a new `extractions` table in `scraper.db`. Coordinator (optional) hands out set-grained scrape claims to multiple workers via HTTP.

## Prerequisites

| Tool | Version | Purpose | Install |
|---|---|---|---|
| Node | ≥ 20.6 | runs scraper + coordinator; `--env-file` flag requires 20.6+ | [nodejs.org](https://nodejs.org) |
| pnpm | ≥ 9 | JS workspace manager | `npm i -g pnpm` |
| Python | ≥ 3.11 | runs ML pipeline | [python.org](https://python.org) |
| uv | latest | manages the Python venv + lockfile | `winget install --id=astral-sh.uv -e` or `pip install uv` |

## Setup

```powershell
# 1. Copy env template (per-machine knobs — no secrets)
copy .env.example .env

# 2. Install JS deps + Playwright browser binaries
pnpm install
pnpm --filter scraper exec playwright install chromium

# 3. Set up the Python venv for ML (only needed when working on ml-pipeline)
cd apps/ml-pipeline
uv sync                  # writes .venv + uv.lock, installs ultralytics/torch/transformers/etc.
cd ../..
```

## Running the scraper

```powershell
# Smoke-test: one card, one page per query variant (~1 min)
pnpm --filter scraper scrape -- --card base1-4 --max-pages 1

# A whole set
pnpm --filter scraper scrape -- --set base1

# Everything in cards.json (default — long-running)
pnpm --filter scraper scrape

# Active PSA listings (instead of sold)
pnpm --filter scraper scrape -- --psa-active --set base1
```

CLI flags (`pnpm --filter scraper scrape -- --help` for the full list):

| Flag | Purpose |
|---|---|
| `--card <cardId>` | Scrape one card only (e.g. `base1-4`) |
| `--set <setId>` | Scrape one set only (e.g. `base1`) |
| `--stop-after-series <name>` | Stop after this series completes (disk-checkpoint pattern) |
| `--max-pages <n>` | Cap pagination per query (default from `shared/config/default.json`) |
| `--workers <n>` | Concurrent search workers (default 2) |
| `--psa-active` | Scrape active PSA listings instead of sold |

Output goes to `data/scraper.db` and `data/images/{shard}/{itemId}/{n}.jpg`. Both are gitignored.

## Running the coordinator (optional, for multi-machine scraping)

```powershell
# Terminal A — coordinator on the designated machine (or your LAN server)
pnpm --filter coordinator start
# Listens on http://0.0.0.0:8787 — change with COORDINATOR_PORT in .env

# Terminal B (any machine) — scraper in coordinator mode
# Add to .env:
#   COORDINATOR_URL=http://<coordinator-host>:8787
#   WORKER_ID=desktop-1
pnpm --filter scraper scrape
```

Endpoints:

| Method | Path | Purpose |
|---|---|---|
| POST | `/claim` | Worker requests a set to scrape; returns `{ claim_id, work_key, lease_expires_at }` |
| POST | `/heartbeat` | Extend lease by `COORDINATOR_LEASE_SECONDS` (default 2h) |
| POST | `/extend-lease` | Manual lease extension for unusually long sets |
| POST | `/done` | Mark claim complete |
| POST | `/release` | Voluntary abandon (counts as a failed attempt) |
| POST | `/worker-status` | Push per-worker status JSON for the dashboard |
| GET | `/status` | Snapshot: workers, active claims, recent done, dead claims |
| GET | `/health` | Liveness |

Background job runs every 30s, releases claims whose lease has expired. After 3 failed attempts a claim is marked `dead` for human review.

**Mode rule** — in coordinator mode, `card_progress` in `scraper.db` is a *cache* (not authoritative); the coordinator owns the work assignment. In standalone mode (`COORDINATOR_URL` unset), `card_progress` is authoritative. Mode is logged prominently at startup.

## Running the ML pipeline

```powershell
cd apps/ml-pipeline
uv run python -m pokemon_ml.cli --help            # see subcommands
uv run python -m pokemon_ml.cli extract --dry-run # prints the pipeline plan, exits
```

Subcommands:

| Command | Purpose |
|---|---|
| `extract` | Run inference: label detect → grader classify → (PSA only) TrOCR |
| `train-label` | Train YOLO model 1 (label-region detector) |
| `train-grader` | Train YOLO model 2 (grader classifier) |
| `train-trocr` | Fine-tune TrOCR on PSA labels |
| `eval` | Evaluate a trained model on a held-out split |

All inference + training is `TODO` — see [apps/ml-pipeline/README.md](apps/ml-pipeline/README.md) for the contract each module needs to satisfy. The pipeline reads graded listings + image paths from `scraper.db` and writes results back to a new `extractions` table in the same DB.

## Environment configuration

No secrets in V1 (Google Sheets and eBay API are both dropped — Playwright scraping only). `.env` holds only runtime knobs. Loaded via Node's built-in `--env-file=.env` (Node ≥ 20.6).

```ini
# Coordinator mode (omit both to run scraper standalone)
# COORDINATOR_URL=http://192.168.1.50:8787
# WORKER_ID=desktop-1

# Coordinator service (used by apps/coordinator)
COORDINATOR_PORT=8787
COORDINATOR_HOST=0.0.0.0
COORDINATOR_LEASE_SECONDS=7200
COORDINATOR_RECLAIM_INTERVAL_SECONDS=30
COORDINATOR_DEAD_AFTER_FAILED_ATTEMPTS=3

# Logging
LOG_LEVEL=info

# Optional: override default data dir (images get large; put on a big drive)
# DATA_DIR=D:/pokemon-data
```

Shared (committed) config — paths, rate limits, image counts, browser settings — lives in [shared/config/default.json](shared/config/default.json). Detail-fetch trigger thresholds live in [shared/config/detail-fetch.json](shared/config/detail-fetch.json) so they're tunable without redeploying the scraper.

## Repository layout

```
Pokemon-Market-Data-V1/
├── apps/
│   ├── scraper/         # JS / Playwright + better-sqlite3 (fully implemented)
│   ├── ml-pipeline/     # Python / YOLO + TrOCR (stubs with TODOs)
│   └── coordinator/     # JS / Fastify HTTP service (fully implemented)
├── shared/
│   ├── data/            # cards.json (~7800 cards), sets.json (172 sets)
│   └── config/          # default.json, detail-fetch.json
├── data/                # gitignored runtime: scraper.db, coordinator.db, images/
├── .env / .env.example  # per-machine knobs (no secrets)
├── pnpm-workspace.yaml  # JS workspaces (scraper + coordinator only)
└── package.json
```

## Schema (scraper.db, simplified)

| Table | Purpose |
|---|---|
| `listings_sold` | One row per deduped eBay sold listing. Columns include parsed fields (`grader`, `grade`, `edition`, `cond_label`, `potential_mismatch`, `mismatch_flags_json`) and raw fields (`raw_price_text`, `ebay_cond_label_raw`). Prices are integer cents. |
| `listings_active_psa` | Same shape as `listings_sold` but for currently-active PSA listings (no `sold_date`). Has `psa_cert_number` / `psa_cert_verified` columns the ML pipeline will populate. |
| `images` | One row per downloaded image. `file_path` points at `data/images/{shard}/{itemId}/{n}.jpg`. |
| `card_progress` | Per-card scrape state. `last_sold_date_seen` drives incremental short-circuit. |
| `detail_fetch_log` | Daily counters — how often the detail-page fetcher fired vs skipped. |
| `scrape_runs` | One row per scraper invocation. |
| `schema_version` | Migration version. |
| `extractions` (ML) | Created by the ML pipeline; holds YOLO bbox + grader prediction + OCR cert/grade. |

## Smoke-test results (one card, ~3 min)

Running `pnpm --filter scraper scrape -- --card base1-4 --max-pages 1` against live eBay produced:

- **997 deduped sold listings** for Charizard base1-4
- **906 images** downloaded into `data/images/{shard}/{itemId}/`
- Grader breakdown: 215 PSA, 218 CGC, 67 BGS, 16 Other, 481 ungraded
- Sample correctly-parsed grades: `BGS 7.5`, `BGS 8.5`, `BGS 1.5`, `PSA 10`
- 31 listings flagged as `potential_mismatch=1` — e.g. `4/130` cards correctly flagged as Base Set 2 (`base_set_2_confusion` + `wrong_set_total:title=130,expected=102`)

## Why these tech choices

| Choice | Reason |
|---|---|
| Playwright (not Puppeteer) | Wanted Playwright's per-context isolation and declarative `route()` request blocking. `playwright-extra` lets us keep the same stealth plugin. |
| better-sqlite3 (not per-card JSON.zst) | Single-file DB, ACID, fast queries, no compression layer to debug. The old per-card JSON files were ~18GB of small files; SQLite scales better. |
| Fastify coordinator (not Google Sheets) | Self-hosted, no Google credentials/service accounts/sheet schema. One small Node process, accessed over LAN. |
| Two YOLO models (not one multi-class) | Label-region detection and grader classification are different problems with different ideal training data. Splitting them lets each model be retrained independently. |
| YOLO + TrOCR only (no ensemble) | The old pipeline accumulated four OCR backends (pyzbar + EasyOCR + Paddle + TrOCR). V1 starts simple. Can add fallbacks later if accuracy is insufficient. |
| pnpm workspaces (not npm) | Faster, stricter, better monorepo support. Hoisted layout (`node-linker=hoisted` in `.npmrc`) avoids native-module resolution headaches on Windows. |
| uv (not pip/poetry) | Fast, single tool covers venv + install + lockfile. `uv sync` is one command for fresh-clone setup. |

## Troubleshooting

- **`Cannot find module 'better-sqlite3'`** — run `pnpm install` from the repo root. The hoisted layout puts deps in `<repo>/node_modules`, not inside `apps/*/node_modules`.
- **Playwright says "browser not found"** — run `pnpm --filter scraper exec playwright install chromium`.
- **"Pardon the interruption" pages** — eBay bot detection. The scraper auto-backs-off 6s. If it persists, slow down via `shared/config/default.json` → `rateLimits` or reduce `workers`.
- **Coordinator says `204 No Content` on `/claim`** — there is no available work (all sets done, dead, or already claimed). Check `GET /status`.
- **`scraper.db-wal` file growing huge** — normal during a long run; SQLite WAL checkpoints automatically. If you want to force a checkpoint: `node -e "require('better-sqlite3')('data/scraper.db').pragma('wal_checkpoint(TRUNCATE)')"`.
- **Want to inspect the DB without sqlite3 CLI** — use Node: `node -e "console.table(require('better-sqlite3')('data/scraper.db', {readonly:true}).prepare('SELECT * FROM listings_sold LIMIT 5').all())"`.
