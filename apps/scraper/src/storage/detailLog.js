export function makeDetailLog(db) {
  const upsert = db.prepare(`
    INSERT INTO detail_fetch_log (day, scraped, detail_fetched, detail_skipped, detail_failed)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(day) DO UPDATE SET
      scraped = scraped + excluded.scraped,
      detail_fetched = detail_fetched + excluded.detail_fetched,
      detail_skipped = detail_skipped + excluded.detail_skipped,
      detail_failed = detail_failed + excluded.detail_failed
  `);

  let buffer = { scraped: 0, detail_fetched: 0, detail_skipped: 0, detail_failed: 0 };

  const flush = () => {
    if (
      buffer.scraped === 0 &&
      buffer.detail_fetched === 0 &&
      buffer.detail_skipped === 0 &&
      buffer.detail_failed === 0
    )
      return;
    const day = new Date().toISOString().slice(0, 10);
    upsert.run(day, buffer.scraped, buffer.detail_fetched, buffer.detail_skipped, buffer.detail_failed);
    buffer = { scraped: 0, detail_fetched: 0, detail_skipped: 0, detail_failed: 0 };
  };

  return {
    bumpScraped: (n = 1) => {
      buffer.scraped += n;
    },
    bumpDetailFetched: (n = 1) => {
      buffer.detail_fetched += n;
    },
    bumpDetailSkipped: (n = 1) => {
      buffer.detail_skipped += n;
    },
    bumpDetailFailed: (n = 1) => {
      buffer.detail_failed += n;
    },
    flush,
  };
}
