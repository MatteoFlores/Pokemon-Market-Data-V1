export default async function statusRoutes(fastify, opts) {
  const { db } = opts;

  const listWorkers = db.prepare(`
    SELECT worker_id, nickname, last_heartbeat_at, last_status_json, created_at FROM workers
    ORDER BY last_heartbeat_at DESC
  `);
  const listActive = db.prepare(`
    SELECT id, work_type, work_key, worker_id, claimed_at, heartbeat_at, lease_expires_at, failed_attempts
    FROM claims WHERE status = 'active' ORDER BY claimed_at DESC
  `);
  const recentDone = db.prepare(`
    SELECT id, work_type, work_key, worker_id, claimed_at, completed_at, notes
    FROM claims WHERE status = 'done' ORDER BY completed_at DESC LIMIT 50
  `);
  const dead = db.prepare(`
    SELECT id, work_type, work_key, failed_attempts, notes
    FROM claims WHERE status = 'dead' ORDER BY id DESC LIMIT 50
  `);

  fastify.get('/status', async () => ({
    workers: listWorkers.all().map((w) => ({
      ...w,
      last_status: w.last_status_json ? JSON.parse(w.last_status_json) : null,
      last_status_json: undefined,
    })),
    active_claims: listActive.all(),
    recent_done: recentDone.all(),
    dead: dead.all(),
  }));
}
