import { makeRemoteClient } from './remote.js';
import { makeLocalClient } from './local.js';

export function makeCoordinatorClient({ db, sets, logger }) {
  const url = process.env.COORDINATOR_URL;
  const workerId = process.env.WORKER_ID || `local-${process.pid}`;

  if (url) {
    logger.info({ url, workerId }, 'mode: COORDINATOR (card_progress is a cache, not authoritative)');
    return {
      mode: 'coordinator',
      workerId,
      client: makeRemoteClient({ baseUrl: url.replace(/\/$/, ''), workerId, logger }),
    };
  }
  logger.info({ workerId }, 'mode: STANDALONE (card_progress is authoritative)');
  return {
    mode: 'standalone',
    workerId,
    client: makeLocalClient({ db, sets, logger }),
  };
}
