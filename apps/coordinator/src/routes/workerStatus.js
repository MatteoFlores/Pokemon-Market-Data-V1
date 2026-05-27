export default async function workerStatusRoutes(fastify, opts) {
  const { db } = opts;

  const upsert = db.prepare(`
    INSERT INTO workers (worker_id, nickname, last_heartbeat_at, last_status_json, created_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(worker_id) DO UPDATE SET
      last_heartbeat_at = excluded.last_heartbeat_at,
      last_status_json = excluded.last_status_json
  `);

  fastify.post('/worker-status', async (req, reply) => {
    const { worker_id, nickname, status } = req.body ?? {};
    if (!worker_id) return reply.code(400).send({ error: 'worker_id required' });
    const now = new Date().toISOString();
    upsert.run(worker_id, nickname ?? worker_id, now, status ? JSON.stringify(status) : null, now);
    return { ok: true };
  });
}
