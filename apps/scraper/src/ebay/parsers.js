import { load } from 'cheerio';

// Parse the sold-search results page. Selectors verbatim from the old repo
// (scrape_sold_with_images.js:320). Returns raw fields only — classification
// happens in the classify/ modules.
export function parseSearchResults(html) {
  const $ = load(html);
  const out = [];

  $('li.s-card').each((_, el) => {
    const item = $(el);
    const title = item.find('span.su-styled-text.primary').first().text().trim();
    if (!title) return;

    const priceTags = item.find('span.s-card__price');
    if (priceTags.length > 1) return; // price ranges → skip (auctions with bid spread)
    const rawPriceText = priceTags.first().text().trim();
    const priceNum = parseFloat(rawPriceText.replace(/[^0-9.]/g, ''));
    if (!priceNum || priceNum <= 0) return;
    const priceCents = Math.round(priceNum * 100);
    const currency = inferCurrency(rawPriceText);

    const soldDate = parseSoldDate(
      item.find('span.su-styled-text.positive.default').first().text().trim(),
    );
    if (!soldDate) return;

    const condLabel = item.find('span.su-styled-text.secondary.default').first().text().trim();
    const href = item.find('a.s-card__link').first().attr('href') || '';
    const idMatch = /\/itm\/(\d+)/.exec(href);
    if (!idMatch) return;

    out.push({
      itemId: idMatch[1],
      title,
      rawPriceText,
      priceCents,
      currency,
      soldDate,
      condLabel: condLabel || null,
      url: href.split('?')[0],
    });
  });

  return { listings: out, hasNext: html.includes('pagination__next') };
}

// Parse active-listing search results (no soldDate). Same selectors.
export function parseActiveSearchResults(html) {
  const $ = load(html);
  const out = [];
  $('li.s-card').each((_, el) => {
    const item = $(el);
    const title = item.find('span.su-styled-text.primary').first().text().trim();
    if (!title) return;
    const priceTags = item.find('span.s-card__price');
    if (priceTags.length > 1) return;
    const rawPriceText = priceTags.first().text().trim();
    const priceNum = parseFloat(rawPriceText.replace(/[^0-9.]/g, ''));
    if (!priceNum || priceNum <= 0) return;
    const priceCents = Math.round(priceNum * 100);
    const currency = inferCurrency(rawPriceText);
    const condLabel = item.find('span.su-styled-text.secondary.default').first().text().trim();
    const href = item.find('a.s-card__link').first().attr('href') || '';
    const idMatch = /\/itm\/(\d+)/.exec(href);
    if (!idMatch) return;
    out.push({
      itemId: idMatch[1],
      title,
      rawPriceText,
      priceCents,
      currency,
      condLabel: condLabel || null,
      url: href.split('?')[0],
    });
  });
  return { listings: out, hasNext: html.includes('pagination__next') };
}

function inferCurrency(text) {
  if (text.includes('$')) return 'USD';
  if (text.includes('£')) return 'GBP';
  if (text.includes('€')) return 'EUR';
  if (/C\s?\$/.test(text)) return 'CAD';
  if (/AU\s?\$/.test(text)) return 'AUD';
  return null;
}

function parseSoldDate(text) {
  if (!text) return null;
  const d = new Date(text.replace(/sold\s*/i, '').trim());
  return isNaN(d) ? null : d.toISOString().slice(0, 10);
}
