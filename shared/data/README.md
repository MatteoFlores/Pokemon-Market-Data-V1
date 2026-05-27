# shared/data

Static reference data, sourced from the TCG Player API.

- `cards.json` — array of card objects (`id`, `setId`, `name`, `number`, `supertype`, `subtypes`, `rarity`, `types`, etc.). ~7800 entries across 172 sets.
- `sets.json` — array of set objects (`id`, `name`, `series`, `releaseDate`, `ptcgoCode`, `printedTotal`, `total`). 172 entries.

These files are committed (not regenerated at runtime). To refresh, re-run the original `extract_cards.js` from the old repo against the TCG Player API.

Both files are loaded by the scraper to drive query iteration and by the ML pipeline for card/set metadata enrichment.
