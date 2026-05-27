import Fastify from 'fastify';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.js';
import { startReclaimJob } from './jobs/reclaimExpired.js';
import claimRoutes from './routes/claim.js';
import statusRoutes from './routes/status.js';
import workerStatusRoutes from './routes/workerStatus.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../../..');

const HOST = process.env.COORDINATOR_HOST ?? '0.0.0.0';
const PORT = Number(process.env.COORDINATOR_PORT ?? 8787);
const LEASE_SECONDS = Number(process.env.COORDINATOR_LEASE_SECONDS ?? 7200);
const RECLAIM_INTERVAL = Number(process.env.COORDINATOR_RECLAIM_INTERVAL_SECONDS ?? 30);
const DEAD_AFTER = Number(process.env.COORDINATOR_DEAD_AFTER_FAILED_ATTEMPTS ?? 3);

const dataDir = process.env.DATA_DIR ?? join(repoRoot, 'data');
const dbPath = join(dataDir, 'coordinator.db');

const fastify = Fastify({
  logger: { level: process.env.LOG_LEVEL ?? 'info' },
});

const db = openDb(dbPath);

await fastify.register(claimRoutes, { db, leaseSeconds: LEASE_SECONDS });
await fastify.register(statusRoutes, { db });
await fastify.register(workerStatusRoutes, { db });

fastify.get('/health', async () => ({ ok: true, db: dbPath, lease_seconds: LEASE_SECONDS }));

const stopReclaim = startReclaimJob({
  db,
  intervalSeconds: RECLAIM_INTERVAL,
  deadAfterAttempts: DEAD_AFTER,
  logger: fastify.log,
});

const shutdown = async (signal) => {
  fastify.log.info({ signal }, 'shutting down');
  stopReclaim();
  await fastify.close();
  db.close();
  process.exit(0);
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

try {
  await fastify.listen({ host: HOST, port: PORT });
  fastify.log.info({ db: dbPath, lease_seconds: LEASE_SECONDS }, 'coordinator ready');
} catch (err) {
  fastify.log.error({ err }, 'failed to start');
  process.exit(1);
}
