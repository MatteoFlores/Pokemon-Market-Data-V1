import { chromium as chromiumExtra } from 'playwright-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import { sleep } from '../ebay/rateLimits.js';

chromiumExtra.use(StealthPlugin());

// Launch a Chromium browser with stealth. Per-worker `BrowserContext` (created
// via newWorkerContext below) gives cookie isolation between workers — Playwright
// idiom: one browser, many contexts, one page per context.
export async function launchBrowser({ headless, logger }) {
  const browser = await chromiumExtra.launch({
    headless,
    args: ['--no-sandbox', '--disable-blink-features=AutomationControlled'],
  });
  logger.info('browser launched');
  return browser;
}

export async function newWorkerContext(browser, { blockResourcePatterns, logger }) {
  const context = await browser.newContext({
    viewport: { width: 1366, height: 900 },
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  });
  // Block trackers, fonts, media on browsing pages. Image downloads happen via
  // raw HTTPS (images/download.js), so blocking image requests in-browser is OK.
  if (blockResourcePatterns?.length) {
    for (const pattern of blockResourcePatterns) {
      await context.route(pattern, (route) => route.abort());
    }
    logger.debug({ patterns: blockResourcePatterns.length }, 'request blocking installed');
  }
  return context;
}

// Hard kill-fallback on close — Chromium hangs more often than it should.
export async function closeBrowser(browser, { timeoutMs, logger }) {
  const proc = browser.process?.();
  const pid = proc?.pid;
  await Promise.race([browser.close(), sleep(timeoutMs)]);
  if (pid) {
    try {
      process.kill(pid, 'SIGKILL');
      logger.warn({ pid }, 'browser process killed (graceful close timed out)');
    } catch {}
  }
}
