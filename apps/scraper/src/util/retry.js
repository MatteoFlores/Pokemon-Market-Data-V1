import { sleep } from '../ebay/rateLimits.js';

export async function retry(fn, { attempts, baseDelayMs }, onAttempt = null) {
  let lastErr;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastErr = err;
      if (onAttempt) onAttempt(attempt, err);
      if (attempt < attempts) {
        await sleep(baseDelayMs * Math.pow(2, attempt - 1));
      }
    }
  }
  throw lastErr;
}
