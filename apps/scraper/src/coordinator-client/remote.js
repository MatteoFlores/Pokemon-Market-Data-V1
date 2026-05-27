// HTTP client for apps/coordinator. Uses global fetch (Node 20+).
export function makeRemoteClient({ baseUrl, workerId, logger }) {
  const post = async (path, body) => {
    const res = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.status === 204) return null;
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`coordinator ${path} ${res.status}: ${text}`);
    }
    return res.json();
  };

  return {
    async claim({ workType, preferredKey = null }) {
      const result = await post('/claim', {
        worker_id: workerId,
        work_type: workType,
        preferred_key: preferredKey,
      });
      if (!result) {
        logger.info({ workType }, 'coordinator: nothing to claim');
        return null;
      }
      logger.info(result, 'coordinator: claimed');
      return result;
    },
    async heartbeat(claimId) {
      try {
        return await post('/heartbeat', { claim_id: claimId });
      } catch (err) {
        logger.warn({ err: err.message, claimId }, 'heartbeat failed');
        return null;
      }
    },
    async done(claimId, stats) {
      return post('/done', { claim_id: claimId, stats });
    },
    async release(claimId, error) {
      return post('/release', { claim_id: claimId, error });
    },
    async workerStatus(status) {
      try {
        await post('/worker-status', { worker_id: workerId, status });
      } catch (err) {
        logger.warn({ err: err.message }, 'worker-status failed');
      }
    },
  };
}
