// Tiny argv parser. We avoid a deps dep just for this.
export function parseArgs(argv) {
  const args = {
    card: null,
    set: null,
    stopAfterSeries: null,
    maxPages: null,
    workers: null,
    psaActive: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const take = () => argv[++i];
    switch (a) {
      case '--': break; // pnpm passthrough separator
      case '--card': args.card = take(); break;
      case '--set': args.set = take(); break;
      case '--stop-after-series': args.stopAfterSeries = take(); break;
      case '--max-pages': args.maxPages = Number(take()); break;
      case '--workers': args.workers = Number(take()); break;
      case '--psa-active': args.psaActive = true; break;
      case '-h':
      case '--help': args.help = true; break;
      default:
        if (a.startsWith('--')) throw new Error(`unknown flag: ${a}`);
    }
  }
  return args;
}

export const HELP = `
Usage: pnpm --filter scraper scrape -- [options]

Mode:
  (default)              Scrape eBay sold listings (cards.json driven).
  --psa-active           Scrape active PSA-graded listings instead.

Filters:
  --card <cardId>        Scrape only this card (e.g. base1-4).
  --set <setId>          Scrape only this set (e.g. base1).
  --stop-after-series <name>
                         Stop after this series completes (disk-checkpoint pattern).

Tuning:
  --max-pages <n>        Cap pagination per query (default from config).
  --workers <n>          Concurrent search workers (default from config).

Other:
  -h, --help             Show this help.

Coordinator mode: set COORDINATOR_URL and WORKER_ID in .env to coordinate work
across multiple machines. Unset → standalone mode (local card_progress is authoritative).
`.trim();
