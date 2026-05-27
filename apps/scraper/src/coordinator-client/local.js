// Standalone fallback: no coordinator, just hand out sets to the worker
// based on local card_progress. Iterates `sets` in order, skipping sets
// whose cards are all `done` according to the local DB.
export function makeLocalClient({ db, sets, logger }) {
  const cardsInSet = db.prepare(`SELECT card_id, status FROM card_progress WHERE set_id = ?`);

  function nextOpenSet() {
    for (const set of sets) {
      const rows = cardsInSet.all(set.id);
      if (rows.length === 0) return set;
      if (rows.some((r) => r.status !== 'done' && r.status !== 'dead')) return set;
    }
    return null;
  }

  let claimCount = 0;
  return {
    async claim({ workType, preferredKey = null }) {
      if (preferredKey) {
        const set = sets.find((s) => s.id === preferredKey);
        if (!set) {
          logger.warn({ preferredKey }, 'local: preferred set not in catalog');
          return null;
        }
        return { claim_id: ++claimCount, work_key: set.id, lease_expires_at: null };
      }
      const set = nextOpenSet();
      if (!set) {
        logger.info('local: nothing left to scrape');
        return null;
      }
      return { claim_id: ++claimCount, work_key: set.id, lease_expires_at: null };
    },
    async heartbeat() {
      return null;
    },
    async done() {},
    async release() {},
    async workerStatus() {},
  };
}
