# shared/config

Runtime config consumed by both the scraper and the ML pipeline.

- `default.json` — paths, rate limits, worker counts, browser settings, image storage tunables.
- `detail-fetch.json` — triggers and tunables for the listing detail-page fetcher. Tunable without redeploying the scraper.

Per-machine settings (which machine claims work, where data lives) go in the repo-root `.env` file. This directory holds only *shared* values that every machine uses identically.
