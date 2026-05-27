export function makeProgressRepo(db) {
  const get = db.prepare('SELECT * FROM card_progress WHERE card_id = ?');

  const upsertAttempt = db.prepare(`
    INSERT INTO card_progress (card_id, set_id, last_attempt_at, status)
    VALUES (?, ?, ?, 'pending')
    ON CONFLICT(card_id) DO UPDATE SET last_attempt_at = excluded.last_attempt_at
  `);

  const markDone = db.prepare(`
    UPDATE card_progress SET
      last_scraped_at = ?,
      last_sold_date_seen = COALESCE(?, last_sold_date_seen),
      listings_count = ?,
      status = 'done',
      consecutive_failures = 0,
      error = NULL
    WHERE card_id = ?
  `);

  const markFailed = db.prepare(`
    UPDATE card_progress SET
      status = 'failed',
      consecutive_failures = COALESCE(consecutive_failures, 0) + 1,
      error = ?
    WHERE card_id = ?
  `);

  const markDead = db.prepare(`UPDATE card_progress SET status = 'dead' WHERE card_id = ?`);

  const cardsToScrape = db.prepare(`
    SELECT card_id, set_id, last_sold_date_seen, status, consecutive_failures
    FROM card_progress
    WHERE status IN ('pending', 'failed') OR status IS NULL
    ORDER BY consecutive_failures ASC, card_id ASC
  `);

  return {
    get: (cardId) => get.get(cardId),
    startAttempt: (cardId, setId) => upsertAttempt.run(cardId, setId, new Date().toISOString()),
    markDone: (cardId, listingsCount, newestSoldDate) =>
      markDone.run(new Date().toISOString(), newestSoldDate ?? null, listingsCount, cardId),
    markFailed: (cardId, errorMessage) => markFailed.run(errorMessage, cardId),
    markDead: (cardId) => markDead.run(cardId),
    cardsToScrape: () => cardsToScrape.all(),
  };
}
