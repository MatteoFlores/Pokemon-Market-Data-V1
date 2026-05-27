const VALID_WORK_TYPES = new Set(['set', 'set_psa_active']);

export default async function claimRoutes(fastify, opts) {
  const { db, leaseSeconds } = opts;

  const upsertWorker = db.prepare(`
    INSERT INTO workers (worker_id, nickname, last_heartbeat_at, created_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(worker_id) DO UPDATE SET last_heartbeat_at = excluded.last_heartbeat_at
  `);

  const findExistingActive = db.prepare(`
    SELECT id, work_key, lease_expires_at FROM claims
    WHERE work_type = ? AND worker_id = ? AND status = 'active'
    LIMIT 1
  `);

  const findOpenWork = db.prepare(`
    SELECT work_key FROM claims
    WHERE work_type = ?
      AND status IN ('released', 'dead')
      AND failed_attempts < ?
    ORDER BY failed_attempts ASC, claimed_at ASC
    LIMIT 1
  `);

  const insertClaim = db.prepare(`
    INSERT INTO claims (work_type, work_key, worker_id, claimed_at, heartbeat_at, lease_expires_at, status, failed_attempts)
    VALUES (?, ?, ?, ?, ?, ?, 'active', 0)
  `);

  const reclaimRow = db.prepare(`
    UPDATE claims
    SET worker_id = ?, claimed_at = ?, heartbeat_at = ?, lease_expires_at = ?, status = 'active'
    WHERE work_type = ? AND work_key = ? AND status IN ('released', 'dead')
  `);

  const claim = db.transaction((workerId, workType, preferredKey, deadThreshold) => {
    const now = new Date();
    const expires = new Date(now.getTime() + leaseSeconds * 1000);
    upsertWorker.run(workerId, workerId, now.toISOString(), now.toISOString());

    const existing = findExistingActive.get(workType, workerId);
    if (existing) {
      return { claim_id: existing.id, work_key: existing.work_key, lease_expires_at: existing.lease_expires_at, reused: true };
    }

    if (preferredKey) {
      try {
        const info = insertClaim.run(workType, preferredKey, workerId, now.toISOString(), now.toISOString(), expires.toISOString());
        return { claim_id: Number(info.lastInsertRowid), work_key: preferredKey, lease_expires_at: expires.toISOString() };
      } catch (err) {
        const reclaim = reclaimRow.run(workerId, now.toISOString(), now.toISOString(), expires.toISOString(), workType, preferredKey);
        if (reclaim.changes > 0) {
          const row = db.prepare('SELECT id FROM claims WHERE work_type = ? AND work_key = ? AND status = ?').get(workType, preferredKey, 'active');
          return { claim_id: row.id, work_key: preferredKey, lease_expires_at: expires.toISOString() };
        }
        return null;
      }
    }

    const open = findOpenWork.get(workType, deadThreshold);
    if (open) {
      const reclaim = reclaimRow.run(workerId, now.toISOString(), now.toISOString(), expires.toISOString(), workType, open.work_key);
      if (reclaim.changes > 0) {
        const row = db.prepare('SELECT id FROM claims WHERE work_type = ? AND work_key = ? AND status = ?').get(workType, open.work_key, 'active');
        return { claim_id: row.id, work_key: open.work_key, lease_expires_at: expires.toISOString() };
      }
    }
    return null;
  });

  fastify.post('/claim', async (req, reply) => {
    const { worker_id, work_type, preferred_key, dead_after_attempts = 3 } = req.body ?? {};
    if (!worker_id || !work_type) return reply.code(400).send({ error: 'worker_id and work_type required' });
    if (!VALID_WORK_TYPES.has(work_type)) return reply.code(400).send({ error: `work_type must be one of ${[...VALID_WORK_TYPES].join(', ')}` });
    const result = claim(worker_id, work_type, preferred_key ?? null, dead_after_attempts);
    if (!result) return reply.code(204).send();
    return result;
  });

  const heartbeatStmt = db.prepare(`
    UPDATE claims SET heartbeat_at = ?, lease_expires_at = ?
    WHERE id = ? AND status = 'active'
  `);
  fastify.post('/heartbeat', async (req, reply) => {
    const { claim_id } = req.body ?? {};
    if (!claim_id) return reply.code(400).send({ error: 'claim_id required' });
    const now = new Date();
    const expires = new Date(now.getTime() + leaseSeconds * 1000);
    const info = heartbeatStmt.run(now.toISOString(), expires.toISOString(), claim_id);
    if (info.changes === 0) return reply.code(404).send({ error: 'claim not active or not found' });
    return { lease_expires_at: expires.toISOString() };
  });

  const extendStmt = db.prepare(`
    UPDATE claims SET lease_expires_at = ?
    WHERE id = ? AND status = 'active'
  `);
  fastify.post('/extend-lease', async (req, reply) => {
    const { claim_id, extend_seconds } = req.body ?? {};
    if (!claim_id || !extend_seconds) return reply.code(400).send({ error: 'claim_id and extend_seconds required' });
    const expires = new Date(Date.now() + Number(extend_seconds) * 1000);
    const info = extendStmt.run(expires.toISOString(), claim_id);
    if (info.changes === 0) return reply.code(404).send({ error: 'claim not active or not found' });
    return { lease_expires_at: expires.toISOString() };
  });

  const doneStmt = db.prepare(`
    UPDATE claims SET status = 'done', completed_at = ?, notes = ?
    WHERE id = ? AND status = 'active'
  `);
  fastify.post('/done', async (req, reply) => {
    const { claim_id, stats } = req.body ?? {};
    if (!claim_id) return reply.code(400).send({ error: 'claim_id required' });
    const info = doneStmt.run(new Date().toISOString(), stats ? JSON.stringify(stats) : null, claim_id);
    if (info.changes === 0) return reply.code(404).send({ error: 'claim not active or not found' });
    return { ok: true };
  });

  const releaseStmt = db.prepare(`
    UPDATE claims SET status = 'released', completed_at = ?, notes = ?, failed_attempts = failed_attempts + 1
    WHERE id = ? AND status = 'active'
  `);
  fastify.post('/release', async (req, reply) => {
    const { claim_id, error } = req.body ?? {};
    if (!claim_id) return reply.code(400).send({ error: 'claim_id required' });
    const info = releaseStmt.run(new Date().toISOString(), error ?? null, claim_id);
    if (info.changes === 0) return reply.code(404).send({ error: 'claim not active or not found' });
    return { ok: true };
  });
}
