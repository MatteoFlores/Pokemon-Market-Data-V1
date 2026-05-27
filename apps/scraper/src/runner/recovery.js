// Detached-frame recovery: when a page navigation throws because the frame
// was detached (Cloudflare redirect, eBay interstitial), close and re-create
// the page in the same context. Track consecutive failures so the caller can
// give up after N in a row. Mirrors old repo recoverTab logic.
export function makeRecovery({ maxConsecutiveFailures, logger }) {
  let consecutive = 0;

  return {
    isDetachedError(err) {
      const msg = String(err?.message || '');
      return (
        msg.includes('detached') ||
        msg.includes('Target closed') ||
        msg.includes('Execution context was destroyed') ||
        msg.includes('Page closed')
      );
    },
    async recover(context, page) {
      consecutive++;
      logger.warn({ consecutive }, 'recovering from page error');
      try {
        await page.close();
      } catch {}
      const next = await context.newPage();
      try {
        await next.goto('https://www.ebay.com', { waitUntil: 'domcontentloaded', timeout: 30000 });
      } catch {}
      return next;
    },
    recordSuccess() {
      consecutive = 0;
    },
    shouldGiveUp() {
      return consecutive >= maxConsecutiveFailures;
    },
    consecutive: () => consecutive,
  };
}
