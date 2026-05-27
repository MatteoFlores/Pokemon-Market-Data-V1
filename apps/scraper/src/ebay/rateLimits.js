export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function makeRateLimits(cfg) {
  const rand = ([min, max]) => sleep(min + Math.random() * (max - min));
  return {
    searchPage: () => rand(cfg.searchPage),
    detailPage: () => rand(cfg.detailPage),
    imageDownload: () => rand(cfg.imageDownload),
    pardonBackoff: () => sleep(cfg.pardonBackoffMs),
  };
}
