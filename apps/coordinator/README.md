# coordinator

Self-hosted HTTP service that lets multiple scraper workers split work without re-scraping the same eBay sets. Set-grained claims only (work_type = `set` or `set_psa_active`). Single Fastify process + SQLite DB at `data/coordinator.db`.

## Run

```powershell
# From repo root
pnpm --filter coordinator start
# Listens on http://0.0.0.0:8787 (COORDINATOR_PORT env to change)
```

## Endpoints

| Method | Path | Body | Purpose |
|---|---|---|---|
| POST | `/claim` | `{ worker_id, work_type, preferred_key?, dead_after_attempts? }` | Get a `work_key` to scrape. Returns `{ claim_id, work_key, lease_expires_at }` or `204` if nothing available. |
| POST | `/heartbeat` | `{ claim_id }` | Extend lease by `COORDINATOR_LEASE_SECONDS` (default 7200). |
| POST | `/extend-lease` | `{ claim_id, extend_seconds }` | Manual lease extension for unusually long sets. |
| POST | `/done` | `{ claim_id, stats? }` | Mark claim complete. |
| POST | `/release` | `{ claim_id, error? }` | Voluntary abandon (counts as a failed attempt). |
| POST | `/worker-status` | `{ worker_id, nickname?, status }` | Push per-worker status JSON for the dashboard. |
| GET | `/status` | — | Snapshot: workers, active claims, recent done, dead claims. |
| GET | `/health` | — | Liveness. |

## Lifecycle

- A worker calls `/claim`, scrapes the set, heartbeats every few minutes, then calls `/done`.
- A background job (every `COORDINATOR_RECLAIM_INTERVAL_SECONDS`, default 30s) finds active claims past their lease and releases them.
- Released claims become available to other workers. After `COORDINATOR_DEAD_AFTER_FAILED_ATTEMPTS` releases, the claim is marked `dead` for human review.

## Env

See `.env.example` at the repo root.
