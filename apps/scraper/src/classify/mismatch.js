// Flag listings that are probably NOT the card being searched. Flagged items
// are kept (downstream analysis), not filtered out. Ported from old repo
// scrape_sold_with_images.js:247.
export function detectMismatchFlags(listing, card, set) {
  const flags = [];
  const title = listing.title || '';

  if (/\b(lot|bundle|collection|pick\s+any|choose\s+any|set\s+of\s+\d|\dx\d|\d\s*x\s*psa)\b/i.test(title)) {
    flags.push('bundle_or_lot');
  }

  if (/\b(proxy|reprint|custom\s+card|fake|replica|non[- ]?holo)\b/i.test(title)) {
    flags.push('proxy_or_reprint');
  }

  if (/\b(japanese|japan)\b/i.test(title) || /\bjp\s+(psa|bgs|cgc|holo|pack)\b/i.test(title)) {
    flags.push('japanese_card');
  }

  const numMatch = /\b(\d{1,3})\/(\d{2,3})\b/.exec(title);
  if (numMatch) {
    const titleNum = parseInt(numMatch[1], 10);
    const titleTotal = parseInt(numMatch[2], 10);
    const cardNum = parseInt(card.number, 10);
    const cardTotal = parseInt(card.setTotal, 10);

    if (!isNaN(cardNum) && titleNum !== cardNum) {
      flags.push(`wrong_card_number:title=${titleNum},expected=${cardNum}`);
    }
    if (!isNaN(cardTotal) && titleTotal !== cardTotal) {
      flags.push(`wrong_set_total:title=${titleTotal},expected=${cardTotal}`);
    }
  }

  // base1 (102 cards) vs base2 (130 cards) confusion
  if (set.id === 'base1') {
    if (/base\s*set\s*2|\bbase\s*2\b|\bbs2\b/i.test(title)) {
      flags.push('base_set_2_confusion');
    }
  }

  if (listing.graded && listing.priceCents != null && listing.priceCents < 400) {
    flags.push('suspiciously_low_graded_price');
  }

  return flags;
}
