export function startReclaimJob({ db, intervalSeconds, deadAfterAttempts, logger }) {
  const reclaimStmt = db.prepare(`
    UPDATE claims SET status = 'released', failed_attempts = failed_attempts + 1
    WHERE status = 'active' AND lease_expires_at < ?
    RETURNING id, work_type, work_key, failed_attempts
  `);
  const markDeadStmt = db.prepare(`
    UPDATE claims SET status = 'dead'
    WHERE status = 'released' AND failed_attempts >= ?
    RETURNING id, work_type, work_key, failed_attempts
  `);

  const tick = () => {
    try {
      const now = new Date().toISOString();
      const released = reclaimStmt.all(now);
      if (released.length > 0) {
        logger.warn({ released }, `Reclaimed ${released.length} expired claim(s)`);
      }
      const dead = markDeadStmt.all(deadAfterAttempts);
      if (dead.length > 0) {
        logger.error({ dead }, `Marked ${dead.length} claim(s) dead after ${deadAfterAttempts} failed attempts`);
      }
    } catch (err) {
      logger.error({ err }, 'reclaim job error');
    }
  };

  const handle = setInterval(tick, intervalSeconds * 1000);
  handle.unref?.();
  return () => clearInterval(handle);
}
